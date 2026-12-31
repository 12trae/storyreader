"""Build a static, offline-friendly reader from the story folders. Python 3.10+, no dependencies."""
from pathlib import Path
import html, json, re, shutil
from legacy_import import load as load_legacy
from cast import load_cast
from journal import apply_journal
from narrative import blocks as narrative_blocks, render as narrative_render, has_blocks
ROOT = Path(__file__).resolve().parent
SITE = ROOT / 'site'
OUT = ROOT / 'docs'

def inline(text):
    text = html.escape(text, quote=False)
    text = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', text)
    text = re.sub(r'(?<!\*)\*([^*]+)\*', r'<em>\1</em>', text)
    return text

PHOTO = re.compile(r'!\[([^\]\n]+)\]\((images/(?:[a-zA-Z0-9_-]+/)*[a-zA-Z0-9_-]+\.(?:png|jpe?g|webp))\)')

def markdown(text):
    result=[]
    for kind, block in narrative_blocks(text):
        if kind:
            result.append(narrative_render(kind, block, SITE, inline))
            continue
        block=block.strip()
        if not block: continue
        photo = PHOTO.fullmatch(block)
        if photo:
            caption, src = photo.groups()
            if not (SITE / src).is_file():
                raise ValueError(f'Missing chapter illustration: {src}')
            safe_caption = html.escape(caption, quote=True)
            thumb = Path(src)
            detail = thumb.with_name(thumb.stem + '-detail' + thumb.suffix).as_posix()
            full = detail if (SITE / detail).is_file() else src
            result.append(f'<figure class="story-photo"><button type="button" class="story-photo-trigger" data-photo-full="{full}" aria-label="Enlarge photograph: {safe_caption}"><img src="{src}" alt="{safe_caption}" loading="lazy" decoding="async"></button><figcaption>{safe_caption}</figcaption></figure>')
        elif block.startswith('!['):
            raise ValueError(f'Invalid chapter illustration: {block}')
        elif re.fullmatch(r'(?:\*\s*){3,}|-{3,}',block): result.append('<hr>')
        elif block.startswith('> '): result.append('<blockquote><p>'+inline(' '.join(x.removeprefix('> ') for x in block.splitlines()))+'</p></blockquote>')
        elif block.startswith('### '): result.append('<h3>'+inline(block[4:])+'</h3>')
        elif block.startswith('## '): result.append('<h2>'+inline(block[3:])+'</h2>')
        else: result.append('<p>'+inline(' '.join(block.splitlines()))+'</p>')
    return '\n'.join(result)

def chapter(path):
    text=path.read_text(encoding='utf-8-sig').replace('\r\n','\n')
    if not text.startswith('---\n'): raise ValueError(f'{path}: front matter required')
    front, sep, body=text[4:].partition('\n---\n')
    if not sep or not body.strip(): raise ValueError(f'{path}: chapter body required')
    meta={}
    for line in front.splitlines():
        key, sep, value=line.partition(':')
        if not sep: raise ValueError(f'{path}: invalid metadata line {line!r}')
        meta[key.strip()]=value.strip()
    if not meta.get('title'): raise ValueError(f'{path}: title required')
    prose_text = '\n'.join(line for line in body.splitlines() if not PHOTO.fullmatch(line.strip()))
    data = {'id':path.stem,'title':meta['title'],'group':meta.get('group',''),'words':len(re.findall(r"\b[\w’'-]+\b",prose_text)), 'html':markdown(body)}
    if has_blocks(body): data['narrative'] = True
    return data

def build():
    stories=[]
    for path in sorted((ROOT/'stories').iterdir()):
        if not path.is_dir() or not (path/'story.json').is_file(): continue
        if not re.fullmatch('[a-z0-9-]+',path.name): raise ValueError(f'Invalid story folder: {path.name}')
        meta=json.loads((path/'story.json').read_text(encoding='utf-8'))
        if meta.get('draft',False): continue
        for key in ('title','genre','status','description'):
            if not isinstance(meta.get(key),str) or not meta[key].strip(): raise ValueError(f'{path}: missing {key}')
        if 'poster' in meta:
            poster=meta['poster']
            if not isinstance(poster,str) or not re.fullmatch(r'images/(?:[a-zA-Z0-9_-]+/)*[a-zA-Z0-9_-]+\.(?:png|jpe?g|webp)',poster) or not (SITE / poster).is_file():
                raise ValueError(f'{path}: invalid or missing poster: {poster}')
        chapters=load_legacy(ROOT,meta.get('legacy',[]))
        chapters += [chapter(p) for p in sorted(path.glob('*.md')) if not p.name.startswith('_')]
        if len({c['id'] for c in chapters}) != len(chapters): raise ValueError(f'{path}: duplicate chapter IDs')
        chapters.sort(key=lambda c:c['id'])
        meta.pop('legacy',None)
        if not chapters: raise ValueError(f'{path}: no published chapters')
        cast = load_cast(path, chapters, SITE)
        if cast: meta['cast'] = cast
        apply_journal(path, chapters, SITE, inline, cast)
        stories.append({**meta,'id':path.name,'chapters':chapters})
    if OUT.exists(): shutil.rmtree(OUT)
    shutil.copytree(SITE,OUT)
    preview = {'id':'__presentation-preview','title':'Narrative presentation preview','genre':'Interface demonstration','status':'Demo','description':'Sample content only; not a published chapter or established plot.','symbol':'✧','presentation':{'profile':'star-stream'},'chapters':[chapter(ROOT/'narrative_preview.md')]}
    (OUT/'catalog.js').write_text('window.STORIES = '+json.dumps(stories,ensure_ascii=True)+';\nwindow.NARRATIVE_PREVIEW = '+json.dumps(preview,ensure_ascii=True)+';\n',encoding='utf-8')
    (OUT/'.nojekyll').touch()
    print(f'Built {len(stories)} stories, {sum(len(s["chapters"]) for s in stories)} chapters -> {OUT}')
if __name__=='__main__': build()

