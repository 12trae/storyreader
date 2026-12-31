"""Strict, opt-in narrative Markdown extensions for the static reader.

All author content is escaped. No arbitrary HTML, scripts or external URLs.
Ordinary Markdown remains the responsibility of build.markdown.
"""
import html
import re
from pathlib import Path

LABELS = {
    'system': 'Star Stream', 'constellation': 'Constellation message',
    'coins': 'Coin donation', 'warning': 'System warning', 'scenario': 'Scenario',
    'clear': 'Scenario cleared', 'story': 'Story acquired', 'skill': 'Skill acquired',
    'item': 'Item acquired', 'status': 'Incarnation status', 'scene': 'Scene',
    'pov': 'Point of view', 'document': 'Document', 'memory': 'Memory',
    'portrait': 'Character', 'effect': 'Narrative event',
}
SCHEMAS = {
    'system': {'title', 'message'}, 'constellation': {'name', 'message'},
    'coins': {'amount', 'name'}, 'warning': {'title', 'message'},
    'scenario': {'title', 'difficulty', 'time', 'reward', 'failure', 'condition', 'message'},
    'clear': {'title', 'message', 'reward'}, 'story': {'title', 'message'},
    'skill': {'title', 'message'}, 'item': {'title', 'message'},
    'status': {'name', 'sponsor', 'strength', 'physique', 'agility', 'magic', 'coins', 'attribute', 'skill', 'story', 'item', 'note', 'age', 'rank', 'affiliation', 'location'},
    'scene': {'title', 'location', 'time', 'atmosphere', 'image'},
    'pov': {'name', 'title'}, 'document': {'title', 'from', 'to', 'text'},
    'memory': {'title', 'text'}, 'portrait': {'name', 'image', 'caption'},
    'effect': {'type', 'title', 'message'},
}
REPEAT = {'status': {'attribute', 'skill', 'story', 'item'}, 'document': {'text'}, 'memory': {'text'}}
REQUIRED = {
    'system': {'message'}, 'constellation': {'name', 'message'}, 'coins': {'amount'},
    'warning': {'message'}, 'scenario': {'title'}, 'clear': {'title'},
    'story': {'title'}, 'skill': {'title'}, 'item': {'title'}, 'status': {'name'},
    'scene': {'title'}, 'pov': {'name'}, 'document': {'title', 'text'},
    'memory': {'text'}, 'portrait': {'name', 'image'}, 'effect': {'type'},
}
OPEN = re.compile(r'^:::([a-z][a-z-]*)\s*$')
FIELD = re.compile(r'^([a-z][a-z-]*):\s*(.*?)\s*$')
IMAGE = re.compile(r'images/(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+\.(?:png|jpe?g|webp)')
ATMOSPHERES = {'neutral', 'city', 'night', 'demon', 'cosmic', 'warm', 'storm'}
EFFECTS = {'activate', 'jackpot', 'fade', 'reset'}

def blocks(text):
    """Yield (kind, body) while preserving the original paragraph splitting."""
    normal = []
    def flush():
        return [s.strip() for s in re.split(r'\n\s*\n', '\n'.join(normal).strip()) if s.strip()]
    lines = text.splitlines()
    i = 0
    while i < len(lines):
        line = lines[i]
        match = OPEN.fullmatch(line.strip())
        if not match:
            normal.append(line)
            i += 1
            continue
        kind = match.group(1)
        if kind not in SCHEMAS:
            raise ValueError(f'Unknown narrative block: {kind}')
        for paragraph in flush():
            yield None, paragraph
        normal.clear()
        fields = {}
        i += 1
        while i < len(lines) and lines[i].strip() != ':::':
            field = FIELD.fullmatch(lines[i].strip())
            if not field:
                raise ValueError(f'{kind}: expected key: value on line {i+1}')
            key, value = field.groups()
            if key not in SCHEMAS[kind] or not value:
                raise ValueError(f'{kind}: invalid or empty field {key}')
            if key in fields and key not in REPEAT.get(kind, set()):
                raise ValueError(f'{kind}: duplicate field {key}')
            fields.setdefault(key, []).append(value)
            i += 1
        if i >= len(lines):
            raise ValueError(f'Unclosed narrative block: {kind}')
        if missing := REQUIRED[kind] - fields.keys():
            raise ValueError(f'{kind}: missing {", ".join(sorted(missing))}')
        yield kind, fields
        i += 1
    for paragraph in flush():
        yield None, paragraph

def render(kind, fields, site, inline, profile=None):
    esc = lambda value: html.escape(str(value), quote=True)
    val = lambda key: fields.get(key, [''])[0]
    paragraph = lambda key: ''.join(f'<p>{inline(v)}</p>' for v in fields.get(key, []))
    attrs = [f'data-narrative="{kind}"']
    if kind == 'effect':
        if val('type') not in EFFECTS:
            raise ValueError('Unknown narrative effect')
        attrs.append(f'data-effect="{esc(val("type"))}"')
    if kind == 'scene':
        if val('atmosphere') and val('atmosphere') not in ATMOSPHERES:
            raise ValueError('Unknown scene atmosphere')
        attrs.append(f'data-atmosphere="{esc(val("atmosphere") or "neutral")}"')
    if val('image'):
        if not IMAGE.fullmatch(val('image')) or not (site / val('image')).is_file():
            raise ValueError(f'Invalid or missing narrative image: {val("image")}')
        attrs.append(f'data-scene-image="{esc(val("image"))}"')
    if kind == 'coins' and not re.fullmatch(r'[1-9][0-9]{0,11}', val('amount')):
        raise ValueError('Coin amount must be a positive whole number (max 12 digits)')
    attrs.append('data-augmented-ui="tl-clip br-clip border"')
    label = ({'status':'Adventurer record','scene':'Location','skill':'Technique demonstrated','story':'Milestone','clear':'Expedition record','document':'Recovered record','memory':'Recollection','item':'Equipment','pov':'Viewpoint','effect':'Transition'}.get(kind, LABELS[kind]) if profile=='greyrat-journal' else LABELS[kind])
    header = f'<div class="narrative-label"><span aria-hidden="true" class="narrative-symbol"></span>{esc(label)}</div>'
    title = val('title')
    body = ''
    if kind == 'constellation':
        body = f'<strong class="narrative-name">{esc(val("name"))}</strong>' + paragraph('message')
    elif kind == 'coins':
        amount = f'{int(val("amount")):,}'
        body = f'<strong class="narrative-coins">+{amount} C</strong>'
        if val('name'): body += f'<span class="narrative-muted">From {esc(val("name"))}</span>'
    elif kind == 'scenario':
        rows = [('difficulty', 'Difficulty'), ('time', 'Time limit'), ('reward', 'Reward'), ('failure', 'Failure')]
        body = '<dl class="narrative-grid">'+''.join(f'<div><dt>{label}</dt><dd>{esc(val(key))}</dd></div>' for key,label in rows if val(key))+'</dl>'
        body += (f'<p><strong>Condition:</strong> {inline(val("condition"))}</p>' if val('condition') else '') + paragraph('message')
    elif kind == 'status':
        title = val('name')
        if val('sponsor'): body += f'<div class="narrative-sponsor">Sponsor: {esc(val("sponsor"))}</div>'
        rows = [('age','Age'), ('rank','Adventurer rank'), ('affiliation','Affiliation'), ('location','Location'), ('strength','Strength'), ('physique','Physique'), ('agility','Agility'), ('magic','Magic Power'), ('coins','Coins')]
        body += '<dl class="narrative-grid">'+''.join(f'<div><dt>{label}</dt><dd>{esc(val(key))}</dd></div>' for key,label in rows if val(key))+'</dl>'
        for key,label in [('attribute','Attributes'), ('skill','Skills'), ('story','Milestones' if profile=='greyrat-journal' else 'Stories'), ('item','Equipment' if profile=='greyrat-journal' else 'Inventory')]:
            if key in fields:
                body += f'<div class="narrative-list"><strong>{label}</strong><ul>'+''.join(f'<li>{inline(v)}</li>' for v in fields[key])+'</ul></div>'
        body += paragraph('note')
    elif kind == 'scene':
        body = f'<span class="narrative-muted">{esc(" · ".join(v for v in [val("location"),val("time")] if v))}</span>'
    elif kind == 'pov':
        title = title or val('name')
        body = f'<span class="narrative-muted">{esc(val("name"))}</span>' if title != val('name') else ''
    elif kind == 'document':
        body = ''.join(f'<div class="narrative-muted">{label}: {esc(val(key))}</div>' for key,label in [('from','From'),('to','To')] if val(key)) + paragraph('text')
    elif kind == 'memory':
        body = paragraph('text')
    elif kind == 'portrait':
        title = val('name')
        caption = esc(val('caption') or title)
        image = val('image')
        detail = Path(image).with_name(Path(image).stem + '-detail' + Path(image).suffix).as_posix()
        full = detail if (site / detail).is_file() else image
        body = f'<figure class="narrative-portrait"><button type="button" class="story-photo-trigger" data-photo-full="{esc(full)}" aria-label="Enlarge portrait: {caption}"><img src="{esc(image)}" alt="{caption}" loading="lazy" decoding="async"></button><figcaption>{caption}</figcaption></figure>'
    elif kind == 'effect':
        title = title or {'activate':'The Star Stream awakens', 'jackpot':'JACKPOT', 'fade':'Scene transition', 'reset':'Atmosphere restored'}[val('type')]
        header = ''
        body = paragraph('message')
    else:
        body = paragraph('message') + (f'<p class="narrative-muted">Reward: {esc(val("reward"))}</p>' if val('reward') else '')
    heading = f'<div class="narrative-title">{inline(title)}</div>' if title else ''
    return f'<section class="narrative-block narrative-{kind}" {" ".join(attrs)} aria-label="{esc(label)}">{header}{heading}{body}</section>'

def has_blocks(text):
    return any(kind is not None for kind, _ in blocks(text))
