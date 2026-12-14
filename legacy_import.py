"""Import verified legacy manuscript sources without executing their scripts.

The original source is retained under imports/. Only selected prose markup
is rendered. New chapters may be written as ordinary Markdown in stories/.
"""
from html.parser import HTMLParser
import html
import json
import re

VOID = set('area base br col embed hr img input link meta param source track wbr'.split())
ALLOWED = set('p div span em strong b i u s blockquote hr br h2 h3 h4 ul ol li cite small sup sub'.split())
DROP = {'script', 'style', 'svg', 'iframe', 'object', 'template', 'noscript'}
class Node:
    def __init__(self, tag, attrs=()):
        self.tag = tag
        self.attrs = dict(attrs)
        self.children = []
    def has(self, name):
        return name in (self.attrs.get('class') or '').split()
    def walk(self):
        yield self
        for child in self.children:
            if isinstance(child, Node):
                yield from child.walk()
    def find(self, cls):
        return next((n for n in self.walk() if n.has(cls)), None)
    def plain(self):
        if self.tag in DROP: return ''
        if self.tag in {'br', 'hr'}: return ' '
        return ''.join(x.plain() if isinstance(x, Node) else x for x in self.children)
    def label(self):
        return ' '.join(self.plain().split())

class Parser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node('root')
        self.stack = [self.root]
    def handle_starttag(self, tag, attrs):
        node = Node(tag, attrs)
        self.stack[-1].children.append(node)
        if tag not in VOID: self.stack.append(node)
    def handle_startendtag(self, tag, attrs):
        self.stack[-1].children.append(Node(tag, attrs))
    def handle_endtag(self, tag):
        for i in range(len(self.stack)-1, 0, -1):
            if self.stack[i].tag == tag:
                del self.stack[i:]
                return
    def handle_data(self, data):
        self.stack[-1].children.append(data)

def parse(text):
    p = Parser()
    p.feed(text)
    p.close()
    return p.root

def render_children(node):
    return ''.join(render(x) for x in node.children)

def render(node):
    if isinstance(node, str): return html.escape(node, quote=False)
    if node.tag in DROP: return ''
    tag = {'note':'span', 'stamp':'span'}.get(node.tag, node.tag)
    if tag not in ALLOWED: return render_children(node)
    cls = ' '.join(c for c in (node.attrs.get('class') or '').split()
                   if re.fullmatch(r'[A-Za-z0-9_-]+', c))
    attr = ' class="' + cls + '"' if cls else ''
    if tag in VOID: return '<'+tag+attr+'>'
    return '<'+tag+attr+'>'+render_children(node)+'</'+tag+'>'

def context(text):
    return '<p class="chapter-context">'+html.escape(text, quote=False)+'</p>' if text else ''

def record(title, group, body):
    if not title or not body.strip(): raise ValueError('Empty imported chapter')
    plain = parse(body).plain()
    return {'title':title, 'group':group, 'html':body,
            'words':len(re.findall(r"\b[\w’'-]+\b", plain))}

def articles(text, spec):
    root = parse(text)
    group = spec.get('group','')
    result = []
    for node in root.walk():
        if node.has('season-banner'):
            name, number = node.find('sb-title'), node.find('sb-tag')
            group = ' — '.join(x.label() for x in (number,name) if x)
        if node.tag != 'article' or not (node.has('ch') or node.has('chapter')):
            continue
        title = node.find('ch-title')
        prose = node.find('prose') or node.find('ch-body')
        if not title or not prose: raise ValueError('Missing source chapter heading or prose')
        label = prose.label()
        if label == 'Coming soon.' or re.fullmatch(r'Season \d+ chapters will be added as the story progresses\.?', label, re.I):
            continue
        header = []
        for cls in ('ch-date','ch-loc','alt-stamp','wx'):
            part = node.find(cls)
            if part: header.append(context(part.label()))
        body = ''.join(header) + render_children(prose)
        for child in node.children:
            if isinstance(child, Node) and (child.has('cliff') or child.has('cliffhanger')):
                body += render(child)
        result.append(record(title.label(), group, body))
    if len(result) != spec['expected']:
        raise ValueError(f"{spec['file']}: expected {spec['expected']} chapters, got {len(result)}")
    if spec.get('finale'):
        finale = next((n for n in root.walk() if n.attrs.get('id')=='finale'),None)
        if not finale: raise ValueError('Missing finale')
        result.append(record('What Became of Them', 'Epilogue', render_children(finale)))
    return result

Q = r'"(?:[^"\\]|\\.)*"'
DIARY = re.compile(r'\{\s*n:\s*('+Q+r')\s*,\s*title:\s*('+Q+r')\s*,\s*place:\s*('+Q+r')\s*,\s*body:\s*\[(.*?)\]\s*\}', re.S)
DAWN = re.compile(r'\{\s*n:\s*(\d+)\s*,\s*month:\s*('+Q+r')\s*,\s*title:\s*('+Q+r')\s*,\s*available:\s*true\s*,\s*html:\s*\x60(.*?)\x60\s*\}', re.S)

def diary(text, spec):
    result=[]
    for m in DIARY.finditer(text):
        entry,title,place = (json.loads(m[i]) for i in (1,2,3))
        paragraphs = json.loads('['+re.sub(r',\s*$','',m[4])+']')
        body = context(entry+' · '+place)
        body += ''.join('<p>'+html.escape(p,quote=False)+'</p>' for p in paragraphs)
        result.append(record(title,spec['group'],body))
    return result

def dawn(text, spec):
    result=[]
    for m in DAWN.finditer(text):
        number=int(m[1])
        if number!=len(result)+1: raise ValueError('Nonsequential Dawn Chorus chapter')
        month,title=json.loads(m[2]),json.loads(m[3])
        body=render_children(parse(m[4]))
        result.append(record(title,month,body))
    return result

def load(root, specs):
    chapters=[]
    for spec in specs:
        path=root/'imports'/spec['file']
        if path.parent != root/'imports': raise ValueError('Invalid import path')
        text=path.read_text(encoding='utf-8')
        kind=spec['format']
        items={'articles':articles,'diary':diary,'dawn':dawn}[kind](text,spec)
        expected=spec['expected']+int(bool(spec.get('finale')))
        if len(items)!=expected:
            raise ValueError(f'{path}: expected {expected} entries, got {len(items)}')
        for item in items:
            item['id']=f'{len(chapters)+1:03d}'
            if item['words'] < 10: raise ValueError(f'{path}: suspiciously short chapter')
            chapters.append(item)
        print(f'Imported {len(items)} reading entries from {path.name}')
    return chapters
