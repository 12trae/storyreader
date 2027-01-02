"""Build a static, offline-friendly reader from the story folders. Python 3.10+, no dependencies."""
from pathlib import Path
import hashlib, html, json, re, shutil, struct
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

def image_size(path):
    """Pixel size of a WebP, PNG or JPEG, so pages can reserve the space before the file loads."""
    data = path.read_bytes()
    if data[:4] == b'RIFF' and data[8:12] == b'WEBP':
        kind = data[12:16]
        if kind == b'VP8X':
            return 1 + int.from_bytes(data[24:27],'little'), 1 + int.from_bytes(data[27:30],'little')
        if kind == b'VP8L':
            bits = int.from_bytes(data[21:25],'little')
            return 1 + (bits & 0x3fff), 1 + (bits >> 14 & 0x3fff)
        width, height = struct.unpack('<HH', data[26:30])
        return width & 0x3fff, height & 0x3fff
    if data[:8] == b'\x89PNG\r\n\x1a\n':
        return struct.unpack('>II', data[16:24])
    at = 2
    while data[:2] == b'\xff\xd8' and at + 9 < len(data):
        marker, length = data[at+1], int.from_bytes(data[at+2:at+4],'big')
        if 0xC0 <= marker <= 0xCF and marker not in (0xC4,0xC8,0xCC):
            height, width = struct.unpack('>HH', data[at+5:at+9])
            return width, height
        at += 2 + length
    return None

def version(data):
    return hashlib.sha256(data).hexdigest()[:10]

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
            size = image_size(SITE / src)
            dims = f' width="{size[0]}" height="{size[1]}"' if size else ''
            result.append(f'<figure class="story-photo"><button type="button" class="story-photo-trigger" data-photo-full="{full}" aria-label="Enlarge photograph: {safe_caption}"><img src="{src}" alt="{safe_caption}"{dims} loading="lazy" decoding="async"></button><figcaption>{safe_caption}</figcaption></figure>')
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
            # Optional companions beside the poster; the full poster is used when they are absent.
            for key in ('thumb','light'):
                companion = Path(poster).with_name(f'{Path(poster).stem}-{key}.webp').as_posix()
                if (SITE / companion).is_file(): meta[key] = companion
        chapters=load_legacy(ROOT,meta.get('legacy',[]))
        chapters += [chapter(p) for p in sorted(path.glob('*.md')) if not p.name.startswith('_')]
        if len({c['id'] for c in chapters}) != len(chapters): raise ValueError(f'{path}: duplicate chapter IDs')
        chapters.sort(key=lambda c:c['id'])
        meta.pop('legacy',None)
        # "numbering": "file" shows each chapter's own file number (166.md is Chapter 166), for a story with gaps.
        numbering = meta.pop('numbering',None)
        if numbering not in (None,'file'): raise ValueError(f'{path}: invalid numbering: {numbering}')
        if numbering:
            for c in chapters:
                if not c['id'].isdigit(): raise ValueError(f'{path}: {c["id"]} is not a chapter number')
                c['number'] = int(c['id'])
        if not chapters: raise ValueError(f'{path}: no published chapters')
        cast = load_cast(path, chapters, SITE)
        if cast: meta['cast'] = cast
        apply_journal(path, chapters, SITE, inline, cast)
        stories.append({**meta,'id':path.name,'chapters':chapters})
    if OUT.exists(): shutil.rmtree(OUT)
    shutil.copytree(SITE,OUT)
    preview = {'id':'__presentation-preview','title':'Narrative presentation preview','genre':'Interface demonstration','status':'Demo','description':'Sample content only; not a published chapter or established plot.','symbol':'✧','presentation':{'profile':'star-stream'},'chapters':[chapter(ROOT/'narrative_preview.md')]}
    # catalog.js holds only what the library and contents need. The text of each story is its own
    # file, loaded when that story is opened. Script files (not fetch) keep file:// reading working.
    index = []
    (OUT/'content').mkdir()
    for story in stories:
        content = {'chapters': {c['id']: {k: c[k] for k in ('html','narrative') if k in c} for c in story['chapters']}}
        if story.get('cast'): content['cast'] = story['cast']
        data = ('(window.STORY_CONTENT = window.STORY_CONTENT || {})[' + json.dumps(story['id']) + '] = '
                + json.dumps(content, ensure_ascii=False).replace('\u2028','\\u2028').replace('\u2029','\\u2029') + ';\n').encode('utf-8')
        (OUT/'content'/f"{story['id']}.js").write_bytes(data)
        entry = {k: v for k, v in story.items() if k not in ('chapters','cast')}
        entry['hasCast'] = bool(story.get('cast'))
        entry['content'] = f"content/{story['id']}.js?v={version(data)}"
        entry['chapters'] = [{k: c[k] for k in ('id','number','title','group','words') if k in c} for c in story['chapters']]
        index.append(entry)
    (OUT/'catalog.js').write_text('window.STORIES = '+json.dumps(index,ensure_ascii=True)+';\nwindow.NARRATIVE_PREVIEW = '+json.dumps(preview,ensure_ascii=True)+';\n',encoding='utf-8')
    # Stamp scripts and styles so a returning reader never mixes an old file with a new one.
    page = (OUT/'index.html').read_text(encoding='utf-8')
    page = re.sub(r'(src|href)="([\w./-]+\.(?:js|css))"', lambda m: f'{m[1]}="{m[2]}?v={version((OUT/m[2]).read_bytes())}"', page)
    (OUT/'index.html').write_text(page, encoding='utf-8')
    (OUT/'.nojekyll').touch()
    print(f'Built {len(stories)} stories, {sum(len(s["chapters"]) for s in stories)} chapters -> {OUT}')
if __name__=='__main__': build()

