'use strict';
const $=id=>document.getElementById(id), root=document.documentElement, catalog=window.STORIES||[];
const defaults={mode:'story',size:21,typeface:'serif',spacing:'1.85',motion:'on',presentation:'enhanced'};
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
function url(story,chapter){if(story.id==='__presentation-preview')return '#/preview';return '#/story/'+encodeURIComponent(story.id)+(chapter?'/'+encodeURIComponent(chapter.id):'')}
function theme(story){const t=story?.theme||{};for(const [key,val] of Object.entries({bg:t.bg||'#101317',panel:t.panel||'#171d22',ink:t.ink||'#efe8db',dim:t.dim||'#b5aea2',accent:t.accent||'#d6aa73',glow:t.glow||'#29444b',glow2:t.glow2||'#543b30',glass:t.glass||'#161b20c7'}))root.style.setProperty('--'+key,val)}
function applyPrefs(){root.dataset.mode=prefs.mode;root.dataset.motion=prefs.motion;root.style.setProperty('--size',prefs.size+'px');root.style.setProperty('--leading',prefs.spacing);root.style.setProperty('--bodyfont',prefs.typeface==='sans'?'Inter, Arial, sans-serif':"'Newsreader', Georgia, serif");for(const id of ['mode','typeface','spacing','motion','presentation'])$(id).value=prefs[id];$('size-value').textContent=prefs.size;save('prefs',prefs);window.NarrativeReader?.preferences(prefs)}
function closeSettings(){$('settings').hidden=true;$('settings-toggle').setAttribute('aria-expanded','false')}
function drawer(open){const mobile=matchMedia('(max-width:850px)').matches;$('contents').classList.toggle('open',mobile&&open);$('reader-view').classList.toggle('collapsed',!mobile&&!open);$('backdrop').hidden=!(mobile&&open);$('contents-toggle').setAttribute('aria-expanded',String(open));$('contents').inert=mobile&&!open}
function updateProgress(){if(!active||!current||restoring)return;const doc=document.documentElement, max=Math.max(1,doc.scrollHeight-innerHeight);const percent=Math.min(1,Math.max(0,scrollY/max));if(active.id==='__presentation-preview'){$('progress-line').style.width=(percent*100)+'%';return}const old=records[active.id]||{completed:[]};const done=new Set(old.completed||[]);if(percent>.96&&scrollY>0)done.add(current.id);records[active.id]={chapter:current.id,scroll:scrollY,percent,completed:[...done],updated:Date.now()};save('progress',records);$('progress-line').style.width=(percent*100)+'%';storyProgress()}
function storyProgress(){const done=records[active?.id]?.completed?.length||0,total=active?.chapters.length||1;$('story-progress').style.width=(done/total*100)+'%';$('story-progress-text').textContent=`${done} of ${total} chapters read`}
function markComplete(){if(!active||!current||active.id==='__presentation-preview')return;const old=records[active.id]||{completed:[]};records[active.id]={...old,chapter:current.id,completed:[...new Set([...(old.completed||[]),current.id])],updated:Date.now()};save('progress',records)}
function seasonFor(story,number){return (story.seasons||[]).find(s=>number>=s.start&&(s.end==null||number<=s.end))||null}
function seasonRange(s){return s.end==null?`From Chapter ${s.start}`:`Chapters ${s.start}–${s.end}`}
function storyStatus(s){const season=seasonFor(s,s.chapters.length);return season?[s.status,season.title,s.chapters.at(-1)?.group].filter(Boolean).join(' · '):s.status}
function seasonHeading(s,upcoming=false){const n=el('div','toc-season'+(upcoming?' upcoming':''));n.append(el('strong','',s.title),el('span','',upcoming?`Begins with Chapter ${s.start} · Upcoming`:seasonRange(s)));return n}
function makeCard(s){const card=link('book','',url(s));const t=s.theme||{};for(const [k,v] of Object.entries({accent:t.accent||'#d6aa73',glow:t.glow||'#29444b',glow2:t.glow2||'#543b30',bg:t.bg||'#101317'}))card.style.setProperty('--book'+k,v);const art=el('div','book-art');if(s.poster){art.classList.add('has-poster');const img=el('img');img.src=s.poster;img.alt='';img.loading='lazy';img.decoding='async';art.append(img)}else art.append(el('span','',s.symbol||'✧'));art.setAttribute('aria-hidden','true');const body=el('div','book-body');body.append(el('div','eyebrow',s.genre+' · '+storyStatus(s)),el('h3','',s.title),el('p','',s.description));const foot=el('div','book-foot');foot.append(el('span','',`${s.chapters.length} chapters`),el('strong','',records[s.id]?'Continue →':'Enter story →'));body.append(foot);card.append(art,body);return card}
function library(){const q=$('search').value.toLowerCase().trim(), filtered=sortedShelf(catalog,recentOpens,records).filter(s=>[s.title,s.genre,s.description].join(' ').toLowerCase().includes(q));$('books').replaceChildren(...filtered.map(makeCard));$('empty').hidden=!!filtered.length;const recent=catalog.filter(s=>s.chapters.some(c=>c.id===records[s.id]?.chapter)).sort((a,b)=>records[b.id].updated-records[a.id].updated)[0];$('resume').hidden=!recent;if(recent){const c=recent.chapters.find(c=>c.id===records[recent.id].chapter), info=el('div');info.append(el('div','eyebrow','PICK UP WHERE YOU LEFT OFF'),el('h3','',recent.title),el('p','muted',c.title));$('resume').replaceChildren(info,link('primary','Continue reading →',url(recent,c)))}}
function renderToc(){const nodes=[];let group=null,season=null;active.chapters.forEach((c,i)=>{const nextSeason=seasonFor(active,i+1);if(nextSeason!==season){season=nextSeason;group=null;if(season)nodes.push(seasonHeading(season))}if(c.group!==group){group=c.group;if(group)nodes.push(el('div','toc-group',group))}const a=link('toc-link'+(c===current?' active':''),'',url(active,c));const title=el('div','',c.title);if(season?.end===i+1)title.append(el('small','season-finale','Season finale'));a.append(el('span','',String(i+1).padStart(2,'0')),title);if(c===current)a.setAttribute('aria-current','page');nodes.push(a)});for(const s of active.seasons||[])if(s.start>active.chapters.length)nodes.push(seasonHeading(s,true));$('toc').replaceChildren(...nodes)}
function renderCover(){
  const s=active,old=records[s.id],resume=s.chapters.find(c=>c.id===old?.chapter), cover=$('cover');
  window.CharacterReader?.attach(s,null,-1,old);
  cover.classList.toggle('has-poster',Boolean(s.poster));
  const copy=s.poster?el('div','cover-copy'):cover;
  cover.replaceChildren();
  if(s.poster){
    const button=el('button','cover-poster story-photo-trigger');
    button.type='button';button.dataset.photoFull=s.poster;
    button.setAttribute('aria-label','View full poster for '+s.title);
    const img=el('img');img.src=s.poster;img.alt='Illustrated adventure poster for '+s.title;img.decoding='async';
    button.append(img);cover.append(button,copy);
  }else copy.append(el('div','symbol',s.symbol||'✧'));
  copy.append(el('div','eyebrow',s.genre+' · '+storyStatus(s)),el('h1','',s.title),el('p','',s.description),el('div','cover-meta',`${s.chapters.length} chapters · ${s.chapters.reduce((sum,c)=>sum+c.words,0).toLocaleString()} words`));
  if(s.seasons?.length){const overview=el('div','season-summary');for(const season of s.seasons){const item=el('div','season-summary-item');item.append(el('strong','',season.title),el('span','',season.start>s.chapters.length?`Begins with Chapter ${season.start} · Upcoming`:seasonRange(season)));overview.append(item)}copy.append(overview)}
  copy.append(link('primary',resume?'Continue reading →':'Begin reading →',url(s,resume||s.chapters[0])));
  if(s.cast?.characters?.length){const cast=el('button','cast-cover-button','Character encyclopedia');cast.type='button';cast.addEventListener('click',()=>window.CharacterReader?.open(null,cast));copy.append(cast)}
  if(resume&&resume!==s.chapters[0])copy.append(link('back-link','Start from chapter one',url(s,s.chapters[0])));
}
function renderChapter(){const c=current,i=active.chapters.indexOf(c),prev=active.chapters[i-1],next=active.chapters[i+1];const season=seasonFor(active,i+1);$('chapter-kicker').textContent=[season?(season.end===i+1?season.title+' Finale':season.title):null,c.group,`Chapter ${String(i+1).padStart(2,'0')}`].filter(Boolean).join(' / ');$('chapter-title').textContent=c.title;$('chapter-meta').textContent=`${Math.max(1,Math.ceil(c.words/220))} min read · ${c.words.toLocaleString()} words`;$('prose').innerHTML=c.html;const a=link('nav-card','',prev?url(active,prev):active.id==='__presentation-preview'?'#':url(active));a.append(el('small','','← PREVIOUS'),el('span','',prev?.title||(active.id==='__presentation-preview'?'Library':'Story cover')));const b=link('nav-card','',next?url(active,next):'#');b.append(el('small','',next?'NEXT CHAPTER →':'BACK TO LIBRARY →'),el('span','',next?.title||'End of available chapters'));b.addEventListener('click',markComplete);$('chapter-nav').replaceChildren(a,b);window.NarrativeReader?.attach(active,c,i);window.CharacterReader?.attach(active,c,i)}
function route(){window.NarrativeReader?.reset();window.CharacterReader?.reset();if(photoViewer.open){photoOrigin=null;closePhoto();root.classList.remove('photo-viewing');}clearTimeout(timer);const token=++generation;restoring=true;const parts=location.hash.slice(1).split('/').filter(Boolean);let s,c;try{if(parts[0]==='preview'){s=window.NARRATIVE_PREVIEW;c=s?.chapters[0]}else if(parts[0]==='story'){s=catalog.find(x=>x.id===decodeURIComponent(parts[1]||''));c=s?.chapters.find(x=>x.id===decodeURIComponent(parts[2]||''))}}catch{}if(s&&s.id!==active?.id)rememberStoryOpen(s);active=s||null;current=c||null;theme(active);closeSettings();$('library').hidden=!!active;$('reader-view').hidden=!active;$('contents-toggle').hidden=!active;$('progress-line').style.width='0';document.title=active?`${current?current.title+' · ':''}${active.title} — The Story Archive`:'The Story Archive';$('top-context').textContent=active?active.title:'A collection of worlds';if(!active){library();drawer(false);if(location.hash==='#shelf')requestAnimationFrame(()=>$('shelf').scrollIntoView());else window.scrollTo({top:0,behavior:'instant'});restoring=false;return}$('story-title').textContent=active.title;$('story-genre').textContent=active.genre;storyProgress();renderToc();drawer(!matchMedia('(max-width:850px)').matches);$('cover').hidden=!!current;$('chapter').hidden=!current;if(current){renderChapter();const old=records[active.id], y=old?.chapter===current.id?old.scroll||0:0;const storyId=active.id,chapterId=current.id;requestAnimationFrame(()=>{if(token!==generation)return;window.scrollTo({top:y,behavior:'instant'});restoring=false;if(storyId!=='__presentation-preview')records[storyId]={...(records[storyId]||{completed:[]}),chapter:chapterId,scroll:y,updated:Date.now()};updateProgress();window.NarrativeReader?.ready();window.CharacterReader?.ready()})}else{renderCover();window.scrollTo({top:0,behavior:'instant'});restoring=false}}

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

$('settings-toggle').addEventListener('click',()=>{const open=$('settings').hidden;$('settings').hidden=!open;$('settings-toggle').setAttribute('aria-expanded',String(open))});for(const id of ['mode','typeface','spacing','motion','presentation'])$(id).addEventListener('change',()=>{prefs[id]=$(id).value;applyPrefs()});for(const [id,d] of [['smaller',-1],['larger',1]])$(id).addEventListener('click',()=>{prefs.size=Math.min(32,Math.max(16,prefs.size+d));applyPrefs()});$('contents-toggle').addEventListener('click',()=>drawer($('contents-toggle').getAttribute('aria-expanded')!=='true'));$('backdrop').addEventListener('click',()=>drawer(false));$('search').addEventListener('input',library);window.addEventListener('hashchange',route);window.addEventListener('storage',e=>{if(e.key==='storyarchive:recent-opens'){recentOpens=validOpenOrder(load('recent-opens',[]));if(!active)library()}});window.addEventListener('scroll',()=>{if(restoring||!current)return;clearTimeout(timer);timer=setTimeout(updateProgress,100)},{passive:true});window.addEventListener('pagehide',updateProgress);window.addEventListener('keydown',e=>{if(e.key==='Escape'){if(photoViewer.open||$('cast-dialog')?.open)return;closeSettings();if(matchMedia('(max-width:850px)').matches)drawer(false)}});matchMedia('(max-width:850px)').addEventListener('change',()=>drawer(!matchMedia('(max-width:850px)').matches));applyPrefs();route();

