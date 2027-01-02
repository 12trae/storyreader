"""Validate public character-reference files and compile chapter-local reveal points.

No unpublished continuity or secret future lore belongs in these files. Every
public update must be tied to a passage already present in the manuscript.
"""
from html.parser import HTMLParser
from pathlib import Path
import json
import re

FIELDS = {'role', 'summary', 'category', 'status', 'relationship', 'sponsor',
          'abilities', 'location', 'affiliation'}
CATEGORIES = {'People', 'Incarnations', 'Constellations', 'Dokkaebis', 'Other', 'Greyrat family', 'Companions', 'Boreas household', 'Adventurers', 'Academy', 'Otherworldly', 'Local contacts'}
IMAGE = re.compile(r'images/(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+\.(?:png|jpe?g|webp)$')
IDENT = re.compile(r'[a-z0-9]+(?:-[a-z0-9]+)*$')
VOID = {'area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr'}

def normalize(value):
    return ' '.join(value.split())

class Blocks(HTMLParser):
    """Match the direct element children rendered into #prose."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []
        self.blocks = []
    def handle_starttag(self, tag, attrs):
        if not self.stack:
            self.blocks.append('')
        if tag not in VOID:
            self.stack.append(tag)
    def handle_endtag(self, tag):
        if tag in self.stack:
            while self.stack:
                if self.stack.pop() == tag:
                    break
    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.handle_endtag(tag)
    def handle_data(self, data):
        if self.stack:
            self.blocks[-1] += data

def prose_blocks(chapter):
    parser = Blocks()
    parser.feed(chapter['html'])
    parser.close()
    return [normalize(x) for x in parser.blocks]

def require(ok, message):
    if not ok:
        raise ValueError(message)

def compile_cast(raw, chapters, site):
    require(isinstance(raw, dict), 'characters.json must be an object')
    require(set(raw) <= {'atlas', 'additionalAtlases', 'characters'}, 'Unknown cast file fields')
    people = raw.get('characters')
    require(isinstance(people, list) and people, 'characters must be a nonempty array')
    chapter_map = {c['id']: (i, prose_blocks(c)) for i, c in enumerate(chapters)}
    atlas = raw.get('atlas')
    additional = raw.get('additionalAtlases', [])
    require(isinstance(additional, list) and (not additional or atlas is not None),
            'Additional cast atlases require a primary atlas')
    sheets = ([atlas] if atlas is not None else []) + additional
    capacity, sheet_sources = 0, set()
    for sheet in sheets:
        require(isinstance(sheet, dict) and set(sheet) == {'src','columns','rows'}, 'Invalid cast atlas')
        require(isinstance(sheet['src'], str) and IMAGE.fullmatch(sheet['src']) and
                (site / sheet['src']).is_file() and sheet['src'] not in sheet_sources,
                'Invalid, missing or duplicate cast atlas file')
        require(all(type(sheet[k]) is int and 1 <= sheet[k] <= 12 for k in ('columns','rows')),
                'Cast atlas rows and columns must be integers 1–12')
        sheet_sources.add(sheet['src'])
        capacity += sheet['columns'] * sheet['rows']
    ids, alias_owner, portraits, output = set(), {}, set(), []
    for person in people:
        require(isinstance(person, dict) and set(person) <= {'id','name','aliases','portrait','events'},
                'Invalid character record fields')
        ident = person.get('id')
        name = person.get('name')
        require(isinstance(ident, str) and IDENT.fullmatch(ident) and ident not in ids, 'Invalid or duplicate character id')
        require(isinstance(name, str) and 1 <= len(name.strip()) <= 100, f'{ident}: invalid name')
        ids.add(ident)
        aliases = person.get('aliases', [])
        require(isinstance(aliases, list) and all(isinstance(a, str) and (2 <= len(a.strip()) <= 100 or re.fullmatch(r'[A-Z]', a)) for a in aliases),
                f'{ident}: invalid aliases')
        aliases = list(dict.fromkeys([name, *aliases]))
        for alias in aliases:
            key = alias.casefold()
            require(key not in alias_owner or alias_owner[key] == ident, f'Ambiguous character alias: {alias}')
            alias_owner[key] = ident
        portrait = person.get('portrait')
        if portrait is not None:
            require(atlas is not None and type(portrait) is int and
                    0 <= portrait < capacity and portrait not in portraits,
                    f'{ident}: invalid or duplicate atlas portrait')
            portraits.add(portrait)
        events = person.get('events')
        require(isinstance(events, list) and events, f'{ident}: character needs reveal events')
        compiled = []
        position = (-1, -1)
        for event in events:
            require(isinstance(event, dict) and set(event) <= FIELDS | {'chapter','at','occurrence','aliases'},
                    f'{ident}: unknown event fields')
            cid, at = event.get('chapter'), event.get('at')
            require(cid in chapter_map and isinstance(at, str) and normalize(at),
                    f'{ident}: missing or unpublished reveal chapter/anchor')
            index, blocks = chapter_map[cid]
            matches = [i for i, block in enumerate(blocks) if normalize(at) in block]
            occurrence = event.get('occurrence')
            if occurrence is None:
                require(len(matches) == 1, f'{ident}/{cid}: reveal anchor matched {len(matches)} blocks: {at}')
                block = matches[0]
            else:
                require(type(occurrence) is int and 1 <= occurrence <= len(matches),
                        f'{ident}/{cid}: invalid anchor occurrence: {at}')
                block = matches[occurrence - 1]
            require((index, block) >= position, f'{ident}: events must be in reading order')
            position = (index, block)
            fields = {k: v for k,v in event.items() if k in FIELDS}
            new_aliases = event.get('aliases', [])
            require(isinstance(new_aliases, list) and all(isinstance(a, str) and 2 <= len(a.strip()) <= 100 for a in new_aliases), f'{ident}: invalid revealed aliases')
            for alias in new_aliases:
                key = alias.casefold()
                require(key not in alias_owner or alias_owner[key] == ident, f'Ambiguous character alias: {alias}')
                alias_owner[key] = ident
            require((fields or new_aliases) and all(isinstance(v, str) and 0 < len(v.strip()) <= 500 for v in fields.values()),
                    f'{ident}: invalid profile fields')
            if 'category' in fields:
                require(fields['category'] in CATEGORIES, f'{ident}: unsupported category')
            if not compiled:
                require({'category','role','summary'} <= set(fields), f'{ident}: first event needs category, role, summary')
            compiled.append({'chapter': cid, 'index': index, 'block': block, **fields, **({'aliases': new_aliases} if new_aliases else {})})
        entry = {'id': ident, 'name': name, 'aliases': aliases, 'events': compiled}
        if portrait is not None:
            entry['portrait'] = portrait
        output.append(entry)
    result = {'characters': output}
    if atlas is not None:
        result['atlas'] = atlas
    if additional:
        result['additionalAtlases'] = additional
    return result

def load_cast(path, chapters, site):
    file = path / 'characters.json'
    if not file.is_file():
        return None
    try:
        return compile_cast(json.loads(file.read_text(encoding='utf-8-sig')), chapters, site)
    except (ValueError, TypeError, KeyError) as e:
        raise ValueError(f'{file}: {e}') from e

