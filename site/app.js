'use strict';
const $=id=>document.getElementById(id), root=document.documentElement, catalog=window.STORIES||[];
const defaults={mode:'story',size:21,typeface:'serif',spacing:'1.85',motion:'on',measure:'normal',presentation:'enhanced'};
function load(key,fallback){try{return JSON.parse(localStorage.getItem('storyarchive:'+key))??fallback}catch{return fallback}}
function save(key,value){try{localStorage.setItem('storyarchive:'+key,JSON.stringify(value))}catch{}}
let prefs={...defaults,...load('prefs',{})}, records=load('progress',{}), active=null, current=null, restoring=false, generation=0, timer;
function validOpenOrder(value){return Array.isArray(value)?[...new Set(value.filter(id=>typeof id==='string'&&id!=='__presentation-preview'))]:[]}
let recentOpens=validOpenOrder(load('recent-opens',[]));
// Remember entering a story, even when the reader only opens its cover.
// This is separate from scroll/chapter progress, which is not an open history.
function rememberStoryOpen(story){
  if(!story||story.id==='__presentation-preview'||!catalog.some(s=>s.id===story.id))return;
  const previous=validOpenOrder(load('recent-opens',recentOpens));
  recentOpens=[story.id,...previous.filter(id=>id!==story.id)];
  save('recent-opens',recentOpens);
}
function sortedShelf(stories,order,progress){
  const rank=new Map(validOpenOrder(order).map((id,i)=>[id,i]));
  const updated=id=>Number.isFinite(progress?.[id]?.updated)?progress[id].updated:0;
  return stories.map((story,index)=>({story,index})).sort((a,b)=>{
    const x=rank.get(a.story.id)??Infinity,y=rank.get(b.story.id)??Infinity;
    if(x!==y)return x-y;
    return updated(b.story.id)-updated(a.story.id)||a.index-b.index;
  }).map(({story})=>story);
}

function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
function link(cls,text,href){const n=el('a',cls,text);n.href=href;return n}
function picture(src,cls,alt=''){const n=el('img',cls);n.src=src;n.alt=alt;n.decoding='async';return n}
const PREVIEW='__presentation-preview', PALETTE={bg:'#0d1219',panel:'#1a222d',ink:'#efe8db',dim:'#b5aea2',accent:'#d6aa73',glow:'#29444b',glow2:'#543b30',glass:'#1a222de6'};
for(const s of catalog)s.theme={...PALETTE,...s.theme};
function url(story,chapter){if(story.id===PREVIEW)return '#/preview';return '#/story/'+encodeURIComponent(story.id)+(chapter?'/'+encodeURIComponent(chapter.id):'')}
function theme(story){for(const [key,val] of Object.entries({...PALETTE,...story?.theme}))root.style.setProperty('--'+key,val);document.querySelector('meta[name="theme-color"]').content=story?.theme?.bg||PALETTE.bg}
const still=()=>prefs.motion==='off'||matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Reading preferences. The page colour choice applies to chapters; the library keeps its posters' light. */
const choices=['mode','typeface','spacing','measure','motion','presentation'];
function applyPrefs(){
  root.dataset.mode=current?prefs.mode:'story';
  root.dataset.motion=prefs.motion;root.dataset.measure=prefs.measure;
  root.style.setProperty('--size',prefs.size+'px');root.style.setProperty('--leading',prefs.spacing);
  root.style.setProperty('--bodyfont',prefs.typeface==='sans'?'var(--ui)':'var(--serif)');
  for(const id of choices)$(id).value=prefs[id];
  $('size-value').textContent=prefs.size;save('prefs',prefs);window.NarrativeReader?.preferences(prefs);
}
function closeSettings(){$('settings').hidden=true;$('settings-toggle').setAttribute('aria-expanded','false')}
function drawer(open){
  const was=$('contents').classList.contains('open');
  $('contents').classList.toggle('open',open);$('contents').inert=!open;$('backdrop').hidden=!open;
  $('contents-toggle').setAttribute('aria-expanded',String(open));
  if(open){const at=$('toc').querySelector('[aria-current]');if(at)$('toc').scrollTop=at.offsetTop-$('toc').clientHeight/2;$('contents-close').focus({preventScroll:true})}
  else if(was&&!$('contents-toggle').hidden)$('contents-toggle').focus({preventScroll:true});
}

/* Story facts */
// "Overlord — The Uninvited Guest" is billed as a series line over its own title.
function billed(s){const [a,...b]=s.title.split(' — ');return b.length?{series:a,title:b.join(' — ')}:{series:'',title:a}}
const wordsIn=s=>s.chapters.reduce((n,c)=>n+c.words,0), minutes=words=>Math.max(1,Math.ceil(words/220));
function duration(words){const m=minutes(words);return m<90?`${m} min`:`${Math.round(m/60)} hours`}
// A story with gaps carries its own chapter numbers; otherwise the position is the number.
const numberOf=(s,c)=>c.number??s.chapters.indexOf(c)+1;
const plural=(n,word)=>`${n.toLocaleString('en')} ${word}${n===1?'':'s'}`;
function seasonFor(story,number){return (story.seasons||[]).find(s=>number>=s.start&&(s.end==null||number<=s.end))||null}
function storyStatus(s){const season=seasonFor(s,s.chapters.length);return season?[s.status,season.title,s.chapters.at(-1)?.group].filter(Boolean).join(' · '):s.status}
function splitGroup(group){const m=/^((?:Arc|Season|Part|Book|Volume)\s+[\w]+)\s*[—·:-]\s*(.+)$/i.exec(group||'');return m?{label:m[1],name:m[2]}:{label:'',name:group||''}}
// Consecutive chapters that share an arc (and a season, where the story has them).
function arcs(s){const out=[];s.chapters.forEach((c,i)=>{const season=seasonFor(s,i+1),last=out.at(-1);if(last&&last.group===c.group&&last.season===season)last.chapters.push({c,i});else out.push({group:c.group,season,chapters:[{c,i}]})});return out}
const readIn=s=>{const ids=new Set(records[s.id]?.completed||[]);return s.chapters.filter(c=>ids.has(c.id)).length};
// Where "Continue" leads: the saved chapter, or the one after it once that chapter is finished.
function resumeAt(s){
  const r=records[s.id],i=s.chapters.findIndex(c=>c.id===r?.chapter);if(i<0)return null;
  const finished=(r.completed||[]).includes(r.chapter)&&(r.percent??0)>.97;
  return s.chapters[finished&&s.chapters[i+1]?i+1:i];
}
function callToAction(s){
  const at=resumeAt(s),i=at?s.chapters.indexOf(at):0;
  const n=link('primary','',url(s,at||s.chapters[0]));
  n.append(el('span','',at?`Continue chapter ${numberOf(s,at)}`:'Start reading'));
  return n;
}

/* Library */
function makeStop(s,i){
  const name=billed(s),t=s.theme;
  const poster=link('poster','',url(s));poster.setAttribute('aria-label','About '+s.title);poster.tabIndex=-1;
  if(s.poster){const img=picture(s.thumb||s.poster,'');if(s.thumb){img.srcset=`${s.thumb} 640w, ${s.poster} 1024w`;img.sizes='(max-width:850px) 60vw, 52vh'}img.fetchPriority=i<2?'high':'low';poster.append(img)}
  else{poster.classList.add('unillustrated');poster.style.setProperty('--own',t.accent);poster.append(el('span','',name.title))}
  const shade=el('i','shade');poster.append(shade);
  const copy=el('div','bill');
  if(name.series)copy.append(el('p','series',name.series));
  const h=el('h2','title',name.title);h.style.setProperty('--long',Math.max(...name.title.split(/\s+/).map(w=>w.length)));
  copy.append(h,el('p','blurb',s.description));
  const act=el('div','actions');act.append(callToAction(s),link('secondary','About the story',url(s)));
  const read=readIn(s);
  copy.append(act,el('p','facts',`${plural(s.chapters.length,'chapter')}, about ${duration(wordsIn(s))}`+(read?`. ${read} read.`:'')));
  const tick=el('button','tick');tick.type='button';tick.setAttribute('aria-label',s.title);tick.title=s.title;
  if(s.poster)tick.append(picture(s.thumb||s.poster,''));
  const light=el('div','light');light.style.backgroundImage=s.light||s.poster?`url("${s.light||s.poster}")`:`linear-gradient(140deg,${t.glow},${t.glow2})`;
  return {poster,shade,copy,tick,light};
}
function makeRow(s){
  const row=link('row','',url(s)),name=billed(s),read=readIn(s);row.style.setProperty('--own',s.theme.accent);
  const art=el('span','row-art');if(s.poster){const img=picture(s.thumb||s.poster,'');img.loading='lazy';art.append(img)}
  const head=el('span','row-head');if(name.series)head.append(el('span','row-series',name.series));head.append(el('strong','',name.title));
  const state=el('span','row-state',read?`${read} of ${s.chapters.length} read`:plural(s.chapters.length,'chapter'));
  const bar=el('span','row-bar');const fill=el('i');fill.style.width=read/s.chapters.length*100+'%';bar.append(fill);
  const end=el('span','row-end');end.append(state,el('span','row-time',`About ${duration(wordsIn(s))}`));if(read)end.append(bar);
  row.append(art,head,el('span','row-genre',s.genre.split(' · ').slice(0,3).join(', ')),end);return row;
}
function shelf(){
  const q=$('search').value.toLowerCase().trim(), order=sortedShelf(catalog,recentOpens,records);
  const found=order.filter(s=>[s.title,s.genre,s.description].join(' ').toLowerCase().includes(q));
  $('books').replaceChildren(...found.map(makeRow));
  const hits=q.length<2?[]:order.flatMap(s=>s.chapters.map((c,i)=>({s,c,i})).filter(({c})=>(c.title+' '+c.group).toLowerCase().includes(q)));
  $('chapter-hits').hidden=!hits.length;
  if(hits.length)$('chapter-hits').replaceChildren(el('h3','',plural(hits.length,'chapter')),...hits.slice(0,40).map(({s,c,i})=>{const a=link('hit','',url(s,c));a.append(el('strong','',c.title),el('span','',`${billed(s).title}, chapter ${numberOf(s,c)}`));return a}));
  $('empty').hidden=!!(found.length||hits.length);
}
function library(){
  const order=sortedShelf(catalog,recentOpens,records);
  window.Wall.show(order,makeStop);
  const words=catalog.reduce((n,s)=>n+wordsIn(s),0);
  $('shelf-total').textContent=`${catalog.length} stories, ${catalog.reduce((n,s)=>n+s.chapters.length,0)} chapters and ${(words/1e6).toFixed(2)} million words. About ${Math.round(words/220/60)} hours of reading.`;
  shelf();
}

/* Story page */
function shapeOf(s){
  const wrap=el('div','shape'),bars=el('div','bars'),note=el('p','shape-note'),most=Math.max(...s.chapters.map(c=>c.words));
  const rest='Each bar is a chapter. The taller the bar, the longer the read.';note.textContent=rest;bars.setAttribute('aria-hidden','true');
  const done=new Set(records[s.id]?.completed||[]),at=resumeAt(s);
  for(const arc of arcs(s)){const g=el('div','bar-arc');g.style.flexGrow=arc.chapters.length;
    for(const {c,i} of arc.chapters){const b=link('bar'+(done.has(c.id)?' read':'')+(c===at?' here':''),'',url(s,c));b.tabIndex=-1;const f=el('i');f.style.height=Math.max(6,c.words/most*100)+'%';b.append(f);
      b.addEventListener('pointerenter',()=>{note.textContent=`${numberOf(s,c)}. ${c.title}, ${minutes(c.words)} min`});g.append(b)}
    bars.append(g)}
  bars.addEventListener('pointerleave',()=>{note.textContent=rest});
  wrap.append(bars,note);return wrap;
}
function chapterList(s){
  const box=el('div','arcs'),done=new Set(records[s.id]?.completed||[]),at=resumeAt(s);let season=null;
  for(const arc of arcs(s)){
    if(arc.season&&arc.season!==season){season=arc.season;const n=s.chapters.length;box.append(el('h3','season',season.title));
      if(season.end==null||season.end>n)box.lastChild.append(el('small','','In progress'))}
    const sec=el('section','arc'),head=el('div','arc-head'),g=splitGroup(arc.group);
    if(g.label)head.append(el('p','kicker',g.label));
    head.append(el('h4','',g.name||'Chapters'),el('p','facts',`${plural(arc.chapters.length,'chapter')}, ${duration(arc.chapters.reduce((n,x)=>n+x.c.words,0))}`));
    const list=el('ol','arc-list');
    for(const {c,i} of arc.chapters){const li=el('li'),a=link('entry'+(done.has(c.id)?' read':'')+(c===at?' here':''),'',url(s,c));
      a.append(el('span','n',String(numberOf(s,c))),el('span','t',c.title),el('span','m',done.has(c.id)?'Read':`${minutes(c.words)} min`));
      if(seasonFor(s,i+1)?.end===i+1)a.children[1].append(el('small','','Season finale'));li.append(a);list.append(li)}
    sec.append(head,list);box.append(sec);
  }
  for(const next of s.seasons||[])if(next.start>s.chapters.length){const h=el('h3','season',next.title);h.append(el('small','','Upcoming'));box.append(h)}
  return box;
}
function renderCover(){
  const s=active,name=billed(s),cover=$('cover'),hero=el('div','cover-hero'),copy=el('div','cover-copy'),at=resumeAt(s);
  if(s.poster){const b=el('button','cover-poster story-photo-trigger');b.type='button';b.dataset.photoFull=s.poster;b.setAttribute('aria-label','View full poster for '+s.title);const img=picture(s.poster,'','Poster for '+s.title);if(s.thumb)img.style.backgroundImage=`url("${s.thumb}")`;b.append(img);hero.append(b)}
  if(name.series)copy.append(el('p','series',name.series));
  const h=el('h1','title',name.title);h.style.setProperty('--long',Math.max(...name.title.split(/\s+/).map(w=>w.length)));
  copy.append(h,el('p','blurb',s.description));
  const act=el('div','actions');act.append(callToAction(s));
  if(at&&at!==s.chapters[0])act.append(link('secondary',`Start from chapter ${numberOf(s,s.chapters[0])}`,url(s,s.chapters[0])));
  if(s.hasCast){const b=el('button','secondary','Meet the cast');b.type='button';b.addEventListener('click',async()=>{await loadStory(s).catch(()=>{});window.CharacterReader?.open(null,b)});act.append(b)}
  const dl=el('dl','credits');
  for(const [k,v] of [['Genre',s.genre.replaceAll(' · ',', ')],['Status',storyStatus(s).replaceAll(' · ',', ')],['Length',`${plural(s.chapters.length,'chapter')}, ${wordsIn(s).toLocaleString('en')} words`],['Reading time',`About ${duration(wordsIn(s))}`]]){const d=el('div');d.append(el('dt','',k),el('dd','',v));dl.append(d)}
  copy.append(act,dl);hero.append(copy);
  const list=el('section','cover-chapters');list.append(el('h2','','Chapters'));if(s.chapters.length>4)list.append(shapeOf(s));list.append(chapterList(s));
  cover.replaceChildren(hero,list);
}
function lightRoom(s){const n=el('div','light');const src=s.light||s.poster;n.style.backgroundImage=src?`url("${src}")`:`linear-gradient(140deg,var(--glow),var(--glow2))`;$('room').replaceChildren(n)}

/* Story text arrives in its own file the first time a story is opened. */
const loading=new Map();
function loadStory(s){
  if(s.ready||s.id===PREVIEW)return Promise.resolve(s);
  if(!loading.has(s.id))loading.set(s.id,new Promise((resolve,reject)=>{
    const tag=document.createElement('script');tag.src=s.content;
    tag.onload=()=>{const data=window.STORY_CONTENT?.[s.id];if(!data)return tag.onerror();for(const c of s.chapters)Object.assign(c,data.chapters[c.id]);if(data.cast)s.cast=data.cast;delete window.STORY_CONTENT[s.id];s.ready=true;resolve(s)};
    tag.onerror=()=>{loading.delete(s.id);tag.remove();reject(new Error('Story text did not load'))};
    document.head.append(tag);
  }));
  return loading.get(s.id);
}

/* Chapter */
function storyProgress(){const total=active?.chapters.length||1,done=active?readIn(active):0;$('story-progress').style.width=(done/total*100)+'%';$('story-progress-text').textContent=`${done} of ${total} chapters read`}
function renderToc(){
  const nodes=[];let season=null;const done=new Set(records[active.id]?.completed||[]);
  for(const arc of arcs(active)){
    if(arc.season&&arc.season!==season){season=arc.season;nodes.push(el('div','toc-season',season.title))}
    if(arc.group)nodes.push(el('div','toc-group',arc.group));
    for(const {c,i} of arc.chapters){const a=link('toc-link'+(done.has(c.id)?' read':''),'',url(active,c));a.append(el('span','',String(numberOf(active,c))),el('div','',c.title));if(c===current)a.setAttribute('aria-current','page');nodes.push(a)}
  }
  $('toc').replaceChildren(...nodes);
}
function chapterHeading(){
  const c=current,i=active.chapters.indexOf(c),season=seasonFor(active,i+1);
  $('chapter-kicker').textContent=active.id===PREVIEW?'Sample':[season?season.title+(season.end===i+1?' finale':''):null,c.group,`Chapter ${numberOf(active,c)}`].filter(Boolean).join(', ');
  $('chapter-title').textContent=c.title;
  $('chapter-title').style.setProperty('--long',Math.max(...c.title.split(/\s+/).map(w=>w.length)));
  $('chapter-meta').textContent=`${minutes(c.words)} min read`;
}
function renderChapter(){
  const c=current,i=active.chapters.indexOf(c),prev=active.chapters[i-1],next=active.chapters[i+1],nav=$('chapter-nav');
  $('prose').innerHTML=c.html;nav.replaceChildren();
  if(next){const a=link('next','',url(active,next));a.append(el('span','kicker',next.group!==c.group&&next.group?next.group:`Chapter ${numberOf(active,next)}`),el('strong','',next.title),el('span','facts',`Next chapter, ${minutes(next.words)} min`));a.addEventListener('click',markComplete);nav.append(a)}
  else if(active.id!==PREVIEW){const a=link('next','',url(active));a.append(el('span','kicker',billed(active).title),el('strong','',/^complete/i.test(active.status)?'The end':'You’re all caught up'),el('span','facts','Back to the story page'));a.addEventListener('click',markComplete);nav.append(a)}
  const row=el('div','nav-row');
  if(prev)row.append(link('secondary','Previous chapter',url(active,prev)));
  row.append(link('secondary',next?'Story page':'All stories',next?url(active):'#/'));nav.append(row);
  window.NarrativeReader?.attach(active,c,i);window.CharacterReader?.attach(active,c,i);
}
function markComplete(){if(!active||!current||active.id===PREVIEW)return;const old=records[active.id]||{completed:[]};records[active.id]={...old,chapter:current.id,percent:1,completed:[...new Set([...(old.completed||[]),current.id])],updated:Date.now()};save('progress',records)}

/* Position is kept as a paragraph and how far into it the reader is, so it survives a change of
   text size, window or device rotation. Records saved by earlier versions only have a percentage. */
const LINE=96;
function place(){
  const blocks=$('prose').children;let lo=0,hi=blocks.length-1,at=-1;
  if(!blocks.length||blocks[0].getBoundingClientRect().top>LINE)return {block:-1,into:0};
  while(lo<=hi){const mid=(lo+hi)>>1;if(blocks[mid].getBoundingClientRect().top<=LINE){at=mid;lo=mid+1}else hi=mid-1}
  const r=blocks[at].getBoundingClientRect();return {block:at,into:Math.min(1,(LINE-r.top)/Math.max(1,r.height))};
}
function placeTop(r){
  const node=$('prose').children[r?.block];
  if(node){const b=node.getBoundingClientRect();return Math.max(0,b.top+scrollY+b.height*(r.into||0)-LINE+1)}
  if(r&&r.block===undefined&&r.percent)return r.percent*Math.max(0,root.scrollHeight-innerHeight);
  return 0;
}
function readSoFar(){const b=$('prose').getBoundingClientRect();return Math.min(1,Math.max(0,(innerHeight-b.top)/Math.max(1,b.height)))}
function showProgress(percent){
  $('progress-line').style.transform=`scaleX(${percent})`;
  const left=Math.ceil(current.words*(1-percent)/220);$('readout').textContent=percent>.985?'Finished':`${Math.max(1,left)} min left`;
}
function updateProgress(){
  if(!active||!current||restoring)return;const percent=readSoFar();showProgress(percent);if(active.id===PREVIEW)return;
  const old=records[active.id]||{completed:[]},done=new Set(old.completed||[]);if(percent>.985&&scrollY>0)done.add(current.id);
  records[active.id]={chapter:current.id,...place(),scroll:scrollY,percent,completed:[...done],updated:Date.now()};save('progress',records);storyProgress();
}
let lastY=0,ticking=false;
function onScroll(){
  if(!current)return;
  if(!ticking){ticking=true;requestAnimationFrame(()=>{ticking=false;if(!current||restoring)return;const y=scrollY;
    if(Math.abs(y-lastY)>6){root.classList.toggle('reading',y>lastY&&y>160&&$('settings').hidden&&!$('top').contains(document.activeElement));lastY=y}
    showProgress(readSoFar())})}
  if(restoring)return;clearTimeout(timer);timer=setTimeout(updateProgress,100);
}

/* Routes */
function parse(){
  const parts=location.hash.slice(1).split('/').filter(Boolean);let s,c;
  try{if(parts[0]==='preview'){s=window.NARRATIVE_PREVIEW;c=s?.chapters[0]}else if(parts[0]==='story'){s=catalog.find(x=>x.id===decodeURIComponent(parts[1]||''));c=s?.chapters.find(x=>x.id===decodeURIComponent(parts[2]||''))}}catch{}
  return {s:s||null,c:c||null};
}
function route(){
  const {s,c}=parse(),from=active,wasCover=from&&!current;
  // The poster itself carries the reader between the wall and the story page.
  const opening=!from&&s&&!c&&!$('library').hidden?window.Wall.posterOf(s.id):null,closing=wasCover&&!s?$('cover').querySelector('.cover-poster'):null,carried=opening||closing;
  if(document.startViewTransition&&carried&&carried.style.visibility!=='hidden'&&!still()&&!document.hidden){
    const id=(s||from).id;carried.style.viewTransitionName='poster';let to=null;
    const move=document.startViewTransition(()=>{carried.style.viewTransitionName='';go(s,c);to=s?$('cover').querySelector('.cover-poster'):location.hash==='#shelf'?null:window.Wall.posterOf(id);if(to)to.style.viewTransitionName='poster'});
    move.ready.catch(()=>{});move.finished.catch(()=>{}).then(()=>{if(to)to.style.viewTransitionName=''});
  }else go(s,c);
}
function go(s,c){
  window.NarrativeReader?.reset();window.CharacterReader?.reset();
  if(photoViewer.open){photoOrigin=null;closePhoto();root.classList.remove('photo-viewing')}
  clearTimeout(timer);const token=++generation;restoring=true;
  if(s&&s.id!==active?.id)rememberStoryOpen(s);
  active=s;current=c;root.classList.remove('reading');lastY=0;
  closeSettings();drawer(false);
  $('library').hidden=!!s;$('reader-view').hidden=!s;$('cover').hidden=!s||!!c;$('chapter').hidden=!c;$('readout').hidden=!c;
  $('contents-toggle').hidden=!c||s.id===PREVIEW;$('shelf-link').hidden=!!s;$('progress-line').style.transform='scaleX(0)';
  root.dataset.view=c?'chapter':s?'cover':'library';
  document.title=s?`${c?c.title+' · ':''}${s.title} — The Story Archive`:'The Story Archive';
  const context=$('top-context');context.replaceChildren();if(c)context.append(link('',billed(s).title,url(s)));
  applyPrefs();
  if(!s){theme(null);library();if(location.hash==='#shelf')$('shelf').scrollIntoView({behavior:'instant'});else scrollTo({top:0,behavior:'instant'});window.Wall.settle();restoring=false;return}
  window.Wall.leave();theme(s);lightRoom(s);
  const title=$('story-title');title.textContent=billed(s).title;title.href=url(s);storyProgress();
  if(!c){renderCover();scrollTo({top:0,behavior:'instant'});restoring=false;
    loadStory(s).then(()=>{if(token===generation)window.CharacterReader?.attach(s,null,-1,records[s.id])}).catch(()=>{});return}
  renderToc();chapterHeading();$('prose').replaceChildren(el('p','waiting','Opening the chapter'));$('chapter-nav').replaceChildren();scrollTo({top:0,behavior:'instant'});
  loadStory(s).then(()=>fontsReady()).then(()=>{if(token===generation)openChapter(token)}).catch(()=>{
    if(token!==generation)return;const box=el('div','failed'),again=el('button','primary','Try again');again.type='button';again.addEventListener('click',()=>go(s,c));
    box.append(el('p','','This chapter didn’t load. Check your connection, then try again.'),again);$('prose').replaceChildren(box)});
}
// Wait briefly for the reading face, because text set in a fallback is a different height.
function fontsReady(){return Promise.race([document.fonts?.load('400 20px Newsreader').catch(()=>{}),new Promise(r=>setTimeout(r,700))])}
function openChapter(token){
  const s=active,c=current;renderChapter();
  const old=records[s.id],y=old?.chapter===c.id?placeTop(old):0;
  requestAnimationFrame(()=>{
    if(token!==generation)return;scrollTo({top:y,behavior:'instant'});lastY=y;restoring=false;
    if(s.id!==PREVIEW&&old?.chapter!==c.id)records[s.id]={...(old||{completed:[]}),chapter:c.id,block:-1,into:0,percent:0,scroll:0,updated:Date.now()};
    updateProgress();window.NarrativeReader?.ready();window.CharacterReader?.ready();
  });
}

/* Archive photographs: native modal, separate detailed asset, no navigation. */
const photoViewer=$('photo-viewer'), photoImage=$('photo-full-image');
let photoOrigin=null, photoRequest=0, photoScroll=0;
function closePhoto(){
  if(photoViewer.open)photoViewer.close();
}
function openPhoto(trigger){
  if(photoViewer.open)return;
  const thumb=trigger.querySelector('img');
  if(!thumb)return;
  photoOrigin=trigger;
  photoScroll=window.scrollY;
  const request=++photoRequest;
  const full=trigger.dataset.photoFull||thumb.getAttribute('src');
  photoImage.alt=thumb.alt;
  photoImage.src=thumb.currentSrc||thumb.src;
  $('photo-full-caption').textContent=trigger.closest('figure')?.querySelector('figcaption')?.textContent||thumb.alt;
  const poster=trigger.classList.contains('cover-poster');
  photoViewer.setAttribute('aria-label',poster?'Story poster':'Enlarged photograph');
  $('photo-close').setAttribute('aria-label',poster?'Close poster':'Close photograph');
  $('photo-expanded').setAttribute('aria-label',poster?'Close enlarged poster':'Close enlarged photograph');
  photoViewer.querySelector('.photo-viewer-hint').textContent=poster?'Click the poster again to close · Esc':'Click the photograph again to return to reading · Esc';
  photoViewer.showModal();
  root.classList.add('photo-viewing');
  $('photo-expanded').focus({preventScroll:true});
  if(full&&new URL(full,document.baseURI).href!==photoImage.src){
    const detail=new Image();
    detail.onload=()=>{if(photoViewer.open&&photoRequest===request)photoImage.src=detail.src;};
    detail.src=full;
  }
}
function handlePhotoClick(event){
  const trigger=event.target.closest('.story-photo-trigger');
  if(trigger)openPhoto(trigger);
}
$('prose').addEventListener('click',handlePhotoClick);
$('cover').addEventListener('click',handlePhotoClick);
$('photo-expanded').addEventListener('click',closePhoto);
$('photo-close').addEventListener('click',closePhoto);
photoViewer.addEventListener('click',event=>{if(event.target===photoViewer)closePhoto();});
photoViewer.addEventListener('close',()=>{
  ++photoRequest;
  root.classList.remove('photo-viewing');
  if(photoOrigin?.isConnected){
    photoOrigin.focus({preventScroll:true});
    window.scrollTo({top:photoScroll,behavior:'instant'});
  }
  photoOrigin=null;
  photoImage.removeAttribute('src');
});

/* Controls */
$('settings-toggle').addEventListener('click',()=>{const open=$('settings').hidden;$('settings').hidden=!open;$('settings-toggle').setAttribute('aria-expanded',String(open))});
// Changing the type must not lose the reader's paragraph.
function keepPlace(change){const at=current&&!restoring?place():null;change();if(at&&at.block>=0)scrollTo({top:placeTop(at),behavior:'instant'})}
for(const id of choices)$(id).addEventListener('change',()=>keepPlace(()=>{prefs[id]=$(id).value;applyPrefs()}));
for(const [id,d] of [['smaller',-1],['larger',1]])$(id).addEventListener('click',()=>keepPlace(()=>{prefs.size=Math.min(32,Math.max(16,prefs.size+d));applyPrefs()}));
document.addEventListener('pointerdown',e=>{if(!$('settings').hidden&&!e.target.closest('#settings,#settings-toggle'))closeSettings()});
$('contents-toggle').addEventListener('click',()=>drawer($('contents-toggle').getAttribute('aria-expanded')!=='true'));
$('contents-close').addEventListener('click',()=>drawer(false));$('backdrop').addEventListener('click',()=>drawer(false));
$('search').addEventListener('input',shelf);
$('shelf-link').addEventListener('click',e=>{if(location.hash==='#shelf'){e.preventDefault();$('shelf').scrollIntoView()}});
window.addEventListener('hashchange',()=>{if(location.hash==='#shelf'&&!active){$('shelf').scrollIntoView();return}route()});
window.addEventListener('storage',e=>{if(e.key==='storyarchive:recent-opens'||e.key==='storyarchive:progress'){recentOpens=validOpenOrder(load('recent-opens',[]));if(!active){records=load('progress',{});shelf()}}});
// Rotating a phone or resizing a window reflows the text, so return to the saved paragraph.
let lastWidth=innerWidth;
window.addEventListener('resize',()=>{
  if(innerWidth===lastWidth)return;lastWidth=innerWidth;if(!current||restoring||active.id===PREVIEW)return;
  clearTimeout(timer);const at=records[active.id],token=generation;if(!(at?.block>=0))return;
  restoring=true;scrollTo({top:placeTop(at),behavior:'instant'});
  requestAnimationFrame(()=>requestAnimationFrame(()=>{if(token===generation){lastY=scrollY;restoring=false}}));
});
window.addEventListener('scroll',onScroll,{passive:true});window.addEventListener('scroll',()=>root.classList.toggle('scrolled',scrollY>30),{passive:true});window.addEventListener('pagehide',updateProgress);
document.addEventListener('visibilitychange',()=>{if(document.hidden)updateProgress()});
window.addEventListener('keydown',e=>{
  const modal=photoViewer.open||$('cast-dialog')?.open||$('narrative-drawer')?.open;
  if(e.key==='Escape'){if(modal)return;closeSettings();if($('contents').classList.contains('open'))drawer(false);return}
  if(modal||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||e.target.closest?.('input,select,textarea'))return;
  const d=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;if(!d)return;
  if(current){const to=active.chapters[active.chapters.indexOf(current)+d];if(to){if(d>0&&readSoFar()>.985)markComplete();location.hash=url(active,to)}}
  else if(!active&&window.Wall.onStage)window.Wall.jump(window.Wall.index+d);
});
if('scrollRestoration' in history)history.scrollRestoration='manual';
route();
