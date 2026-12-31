"""Optional spoiler-aware editorial journal; manuscript Markdown stays untouched."""
import json
from cast import prose_blocks, normalize, require
from narrative import SCHEMAS, REQUIRED, REPEAT, render

ALLOWED = {'status', 'scene', 'skill', 'item', 'document', 'story', 'clear', 'memory', 'pov', 'effect'}

def apply_journal(path, chapters, site, inline, cast=None):
    source = path / 'journal.json'
    if not source.is_file():
        return
    raw = json.loads(source.read_text(encoding='utf-8-sig'))
    require(isinstance(raw, dict) and set(raw) == {'entries'}, 'Invalid journal file')
    require(isinstance(raw['entries'], list), 'Journal entries must be an array')
    chapter_map = {c['id']: (i, prose_blocks(c)) for i, c in enumerate(chapters)}
    planned = {}
    last = (-1,-1)
    for entry in raw['entries']:
        require(isinstance(entry, dict) and set(entry) <= {'chapter','at','kind','fields','occurrence'}, 'Invalid journal entry')
        cid, anchor, kind, values = (entry.get(k) for k in ('chapter','at','kind','fields'))
        require(cid in chapter_map and isinstance(anchor,str) and normalize(anchor), 'Journal anchor must refer to a published passage')
        require(kind in ALLOWED and isinstance(values,dict) and set(values) <= SCHEMAS[kind] and REQUIRED[kind] <= set(values), 'Invalid journal card fields')
        index, originals = chapter_map[cid]
        matches = [i for i, block in enumerate(originals) if normalize(anchor) in block]
        occ = entry.get('occurrence')
        if occ is None:
            require(len(matches)==1, f'{cid} journal anchor matched {len(matches)} blocks: {anchor}')
            block=matches[0]
        else:
            require(type(occ) is int and 1<=occ<=len(matches), f'{cid}: invalid journal occurrence')
            block=matches[occ-1]
        require((index,block)>=last, 'Journal entries must be in reading order')
        last=(index,block)
        fields={}
        for key,value in values.items():
            items=value if isinstance(value,list) else [value]
            require(items and all(isinstance(x,str) and 0<len(x.strip())<=500 for x in items), 'Invalid journal value')
            require(len(items)==1 or key in REPEAT.get(kind,set()), 'Unexpected repeated field')
            fields[key]=items
        require(kind!='effect' or fields['type']==['fade'], 'Only restrained fade effects belong in an editorial journal')
        card=render(kind,fields,site,inline,profile='greyrat-journal')
        planned.setdefault(index,{}).setdefault(block,[]).append(card.replace('<section ', '<section data-editorial="true" ',1))
    for index, inserts in planned.items():
        chapter=chapters[index]
        # build.markdown outputs exactly one direct child per line. Reject unexpected
        # HTML rather than risk inserting information before its anchor.
        lines=chapter['html'].split('\n')
        require(len(lines)==len(chapter_map[chapter['id']][1]), 'Journal expects line-aligned Markdown blocks')
        chapter['html']='\n'.join(piece for i,line in enumerate(lines) for piece in [line,*inserts.get(i,[])])
        chapter['narrative']=True
        if cast:
            for person in cast['characters']:
                for event in person['events']:
                    if event['index']==index:
                        event['block']+=sum(len(cards) for pos,cards in inserts.items() if pos<event['block'])
