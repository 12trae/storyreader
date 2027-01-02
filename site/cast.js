/* Chapter-aware public cast references. Static data, no network requests or spoilers
   beyond a reached passage. Author-only continuity is never included. */
(() => {
  'use strict';
  const categories = ['People','Incarnations','Constellations','Dokkaebis','Greyrat family','Companions','Boreas household','Adventurers','Academy','Otherworldly','Local contacts','Other'];
  const profileFields = ['role','summary','category','status','relationship','sponsor','abilities','location','affiliation'];
  function profileAt(person, index, block) {
    const known = {};
    const aliases = new Set(person.aliases || []);
    let any = false;
    for (const event of person.events || []) {
      if (event.index > index || (event.index === index && event.block > block)) break;
      any = true;
      for (const alias of event.aliases || []) aliases.add(alias);
      for (const key of profileFields) if (Object.hasOwn(event,key)) known[key] = event[key];
    }
    return any ? {...known, id:person.id, name:person.name, aliases:[...aliases],
      portrait:person.portrait, firstIndex:person.events[0].index} : null;
  }
  function coverScope(story, record) {
    if (!record) return {index:-1, block:-1};
    const index = story.chapters.findIndex(c=>c.id===record.chapter);
    if (index < 0) return {index:-1,block:-1};
    return {index, block:(record.completed||[]).includes(record.chapter)?Infinity:-1};
  }
  function visibleProfiles(cast,index,block) {
    return (cast?.characters||[]).map(p=>profileAt(p,index,block)).filter(Boolean);
  }
  function matchesSearch(profile, query, category='All') {
    if (category !== 'All' && profile.category !== category) return false;
    const hay = [profile.name,...(profile.aliases||[]), ...profileFields.map(k=>profile[k]||'')].join(' ').toLowerCase();
    return query.trim().toLowerCase().split(/\s+/).every(word=>hay.includes(word));
  }
  function escapeRegex(value) {return value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}
  function aliasMatcher(cast, index, block = Infinity) {
    const owners = new Map();
    for (const person of cast?.characters || []) {
      if (person.events[0].index > index) continue;
      for (const alias of person.aliases) owners.set(alias,person.id);
      for (const event of person.events || []) {
        if (event.index > index || (event.index === index && event.block > block)) break;
        for (const alias of event.aliases || []) owners.set(alias,person.id);
      }
    }
    const names = [...owners.keys()].sort((a,b)=>b.length-a.length).map(escapeRegex);
    return names.length ? {owners,regex:new RegExp('(^|[^\\p{L}\\p{N}_])('+names.join('|')+')(?![\\p{L}\\p{N}_])','gu')} : null;
  }
  function nameSegments(text, matcher) {
    if (!matcher) return [{text}];
    const out=[];
    let pos=0;
    matcher.regex.lastIndex=0;
    for (const match of text.matchAll(matcher.regex)) {
      const start=match.index+match[1].length;
      if (start>pos) out.push({text:text.slice(pos,start)});
      out.push({text:match[2],id:matcher.owners.get(match[2])});
      pos=start+match[2].length;
    }
    if(pos<text.length) out.push({text:text.slice(pos)});
    return out;
  }
  // Portrait indices address consecutive atlas sheets, preserving every existing tile.
  function portraitTile(cast, index) {
    if(!Number.isInteger(index) || index < 0 || !cast?.atlas) return null;
    for(const atlas of [cast.atlas,...(cast.additionalAtlases||[])]) {
      const capacity=atlas.columns*atlas.rows;
      if(index<capacity) return {atlas,row:Math.floor(index/atlas.columns),col:index%atlas.columns};
      index-=capacity;
    }
    return null;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports={profileAt,coverScope,visibleProfiles,matchesSearch,aliasMatcher,nameSegments,portraitTile};
  }
  if (typeof document === 'undefined') return;
  const $=id=>document.getElementById(id);
  const panel=$('cast-dialog'), toggle=$('cast-toggle'), search=$('cast-search'),
    filter=$('cast-category'), list=$('cast-list'), grid=$('cast-grid'),
    detail=$('cast-detail'), back=$('cast-back');
  if(!panel||!toggle) return;
  let state=null, origin=null, scrollBefore=0, frame=0, focusedCard=null;
  const root=document.documentElement;
  const el=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n};
  const button=(cls,value)=>{const n=el('button',cls,value);n.type='button';return n};
  function showScope() {
    if(!state) return;
    const label=state.cover
      ? (state.scope.index>=0 ? 'Based on saved reading progress' : 'Discover characters as you read')
      : 'Through reached passages · Chapter '+(state.story.chapters[state.scope.index]?.number??state.scope.index+1);
    $('cast-scope').textContent=label;
  }
  function profiles() {
    return state ? visibleProfiles(state.cast,state.scope.index,state.scope.block) : [];
  }
  function reset() {
    origin=null;focusedCard=null;state=null;toggle.hidden=true;
    toggle.setAttribute('aria-expanded','false');
    if(panel.open) panel.close();
    root.classList.remove('cast-viewing');
    if(frame) cancelAnimationFrame(frame);
    frame=0;
  }
  function attach(story, chapter, index, record) {
    if(!story?.cast?.characters?.length) return;
    state={story,cast:story.cast,cover:!chapter,ready:!chapter,
      scope:chapter?{index,block:-1}:coverScope(story,record),
      blocks:chapter?[...$('prose').children]:[]};
    toggle.hidden=false;
    if(chapter) annotate($('prose'),story.cast,index);
    showScope();
  }
  function measure() {
    if(!state || state.cover || !state.ready || panel.open) return;
    let reached=state.scope.block;
    const line=window.innerHeight*0.88;
    // Direct children are compiled in the same order as the manuscript.
    // Use their bottom edge, so a not-yet-reached passage doesn't reveal facts.
    for(let i=reached+1;i<state.blocks.length;i++) {
      if(state.blocks[i].getBoundingClientRect().bottom<=line) reached=i;
      else break;
    }
    state.scope.block=reached;
  }
  function ready() {
    if(!state) return;
    state.ready=true;
    measure();
  }
  function schedule() {
    if(frame||!state?.ready||state.cover||panel.open)return;
    frame=requestAnimationFrame(()=>{frame=0;measure()});
  }
  function annotate(prose, cast, index) {
    const matcher=aliasMatcher(cast,index);
    if(!matcher) return;
    // Revealed identities may only be linked starting at their exact prose block.
    const children=[...prose.children], childIndex=new Map(children.map((n,i)=>[n,i]));
    const gates=[...new Set((cast.characters||[]).flatMap(p=>p.events.filter(e=>e.index===index&&e.aliases?.length).map(e=>e.block)))].sort((a,b)=>a-b);
    const matchers=new Map();
    const walker=document.createTreeWalker(prose,NodeFilter.SHOW_TEXT,{
      acceptNode(node) {
        if(!node.nodeValue.trim() || node.parentElement?.closest('a,button,script,style,svg,code,pre,figcaption,[aria-hidden="true"]'))
          return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const nodes=[];
    while(walker.nextNode()) nodes.push(walker.currentNode);
    for(const node of nodes) {
      let parent=node.parentElement;while(parent && parent.parentElement!==prose)parent=parent.parentElement;
      const at=childIndex.get(parent) ?? -1;
      const gate=gates.filter(b=>b<=at).at(-1) ?? -1;
      if(!matchers.has(gate))matchers.set(gate,gates.length?aliasMatcher(cast,index,gate):matcher);
      const parts=nameSegments(node.nodeValue,matchers.get(gate));
      if(!parts.some(p=>p.id)) continue;
      const frag=document.createDocumentFragment();
      for(const part of parts) {
        if(!part.id) {frag.append(document.createTextNode(part.text));continue;}
        const n=button('cast-name-ref',part.text);
        n.dataset.characterId=part.id;
        n.setAttribute('aria-label','Character reference: '+part.text);
        frag.append(n);
      }
      node.replaceWith(frag);
    }
  }
  function portrait(profile, large=false) {
    const node=el('div','cast-portrait'+(large?' large':''));
    node.setAttribute('aria-hidden','true');
    const words=profile.name.split(/\s+/);
    node.append(el('span','cast-monogram',profile.category==='Constellations'?'✧':words.slice(0,2).map(x=>x[0]).join('').toUpperCase()));
    const tile=portraitTile(state.cast,profile.portrait);
    if(tile) {
      const {atlas:a,row,col}=tile;
      const img=el('img','cast-atlas');img.alt='';img.loading='lazy';img.decoding='async';
      img.style.width=(a.columns*100)+'%';img.style.height=(a.rows*100)+'%';
      img.style.left=(-col*100)+'%';img.style.top=(-row*100)+'%';
      img.addEventListener('error',()=>img.remove(),{once:true});
      img.src=a.src;node.append(img);
    }
    return node;
  }
  function badge(profile) {
    const n=el('span','cast-status',profile.status||profile.category);
    if(profile.status==='Alive'||profile.status==='Active')n.dataset.state='active';
    else if(profile.status==='Unconfirmed'||profile.status==='Missing')n.dataset.state='unknown';
    else if(profile.status==='Deceased')n.dataset.state='deceased';
    return n;
  }
  function card(profile) {
    const n=button('cast-tile','');n.dataset.characterId=profile.id;
    n.setAttribute('aria-label','View '+profile.name);
    const copy=el('div','cast-tile-copy');
    copy.append(el('strong','cast-tile-name',profile.name),el('span','cast-tile-role',profile.role),badge(profile));
    n.append(portrait(profile),copy);return n;
  }
  function rebuildCategories() {
    const available=new Set(profiles().map(p=>p.category));
    const old=filter.value;
    filter.replaceChildren(new Option('All groups','All'),...categories.filter(c=>available.has(c)).map(c=>new Option(c,c)));
    if([...filter.options].some(o=>o.value===old))filter.value=old;
  }
  function renderList(resetSearch=false) {
    if(!state)return;
    if(resetSearch){search.value='';filter.value='All';}
    rebuildCategories();
    const available=profiles();
    const visible=available.filter(p=>matchesSearch(p,search.value,filter.value));
    grid.replaceChildren(...visible.map(card));
    $('cast-count').textContent=visible.length+' '+(visible.length===1?'character':'characters')+
      (visible.length!==available.length?' of '+available.length+' discovered':' discovered');
    $('cast-empty').hidden=visible.length!==0;
    $('cast-empty').textContent=available.length?'No characters match your search.':
      'No characters have been introduced in the passages you have reached. Start reading to discover the cast.';
    list.hidden=false;detail.hidden=true;back.hidden=true;
    showScope();
  }
  function renderDetail(id) {
    if(!state)return;
    const profile=profiles().find(p=>p.id===id);
    detail.replaceChildren();
    list.hidden=true;detail.hidden=false;back.hidden=false;
    if(!profile){
      detail.append(el('p','cast-empty','This character has not been introduced in the passages you have reached. More information will unlock as you read.'));
      return;
    }
    const heading=el('div','cast-profile-head');
    const copy=el('div','cast-profile-copy');
    copy.append(el('div','cast-kind',profile.category),el('h3','cast-profile-name',profile.name),
      el('p','cast-profile-role',profile.role),badge(profile));
    heading.append(portrait(profile,true),copy);
    detail.append(heading,el('p','cast-summary',profile.summary));
    const dl=el('dl','cast-properties');
    for(const [label,value] of [
      ['First appearance','Chapter '+(profile.firstIndex+1)],
      ['Names in text',(profile.aliases||[]).filter(n=>n!==profile.name).join(' · ')],
      ['Affiliation',profile.affiliation],['Relationship',profile.relationship],['Sponsor / backing',profile.sponsor],
      ['Known abilities',profile.abilities],['Last known location',profile.location]
    ]) {
      if(!value)continue;
      const row=el('div','cast-property');row.append(el('dt','',label),el('dd','',value));dl.append(row);
    }
    detail.append(dl);
  }
  function open(id, trigger) {
    if(!state || panel.open)return;
    measure();
    // Clicking an actual name is itself reaching that paragraph. Never unlock
    // later paragraphs simply because a character's name has been tapped.
    if(id && !state.cover && trigger) {
      const at=state.blocks.findIndex(block=>block.contains(trigger));
      if(at>=0)state.scope.block=Math.max(state.scope.block,at);
    }
    origin=trigger||toggle;
    scrollBefore=window.scrollY;
    focusedCard=null;
    renderList(true);
    if(id)renderDetail(id);
    panel.showModal();
    toggle.setAttribute('aria-expanded','true');
    root.classList.add('cast-viewing');
    (id?$('cast-close'):search).focus({preventScroll:true});
  }
  toggle.addEventListener('click',()=>open(null,toggle));
  $('prose').addEventListener('click',event=>{
    const trigger=event.target.closest('.cast-name-ref');
    if(trigger)open(trigger.dataset.characterId,trigger);
  });
  search.addEventListener('input',()=>renderList());
  filter.addEventListener('change',()=>renderList());
  grid.addEventListener('click',event=>{
    const tile=event.target.closest('.cast-tile');
    if(tile){focusedCard=tile.dataset.characterId;renderDetail(focusedCard);back.focus({preventScroll:true});}
  });
  back.addEventListener('click',()=>{
    renderList();
    const tile=[...grid.querySelectorAll('.cast-tile')].find(x=>x.dataset.characterId===focusedCard);
    (tile||search).focus({preventScroll:true});
  });
  $('cast-close').addEventListener('click',()=>panel.close());
  panel.addEventListener('click',event=>{if(event.target===panel)panel.close();});
  panel.addEventListener('close',()=>{
    if(panel.open)return;
    root.classList.remove('cast-viewing');
    toggle.setAttribute('aria-expanded','false');
    if(origin?.isConnected){origin.focus({preventScroll:true});if(window.scrollY!==scrollBefore)window.scrollTo({top:scrollBefore,behavior:'instant'});}
    origin=null;focusedCard=null;
  });
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',schedule,{passive:true});
  window.CharacterReader={reset,attach,ready,open};
})();

