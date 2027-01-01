/* Optional narrative presentation layer. No network, server, or story generation. */
(() => {
  'use strict';
  const root = document.documentElement;
  const panel = document.getElementById('narrative-drawer');
  const toggle = document.getElementById('narrative-toggle');
  const profile = document.getElementById('narrative-profile');
  const feed = document.getElementById('narrative-feed');
  const canvas = document.getElementById('narrative-particles');
  const background = document.querySelector('.narrative-scene-background');
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const validModes = ['literary','enhanced','immersive'];
  const messages = new Set(['constellation','coins','system','warning','clear']);
  const journalMessages = new Set(['scene','skill','item','story','document','clear','memory']);
  const isJournal = () => state?.story.presentation?.profile === 'greyrat-journal';
  function panelLabels(journal) {
    toggle.querySelector('span').textContent=journal?'Journal':'Story panel';
    toggle.setAttribute('aria-label',journal?'Adventure journal':'Story panel');
    document.getElementById('narrative-panel-title').textContent=journal?'Adventure journal':'Story panel';
    panel.querySelector('.narrative-panel-kicker').textContent=journal?'The Other Greyrat':'Story presentation';
    panel.querySelector('[data-narrative-tab="profile"]').textContent=journal?'Record':'Profile';
    panel.querySelector('[data-narrative-tab="broadcast"]').textContent=journal?'Notes':'Broadcast';
    profile.setAttribute('aria-label',journal?'Current adventurer record':'Current profile');
    feed.setAttribute('aria-label',journal?'Reached chapter notes':'Reached broadcast messages');
    panel.querySelector('footer').textContent=journal?'Record and notes reflect only the story passages reached. These are editorial references, not an in-world system.':'Profile includes earlier chapters and information reached here. Broadcast shows only messages reached in this chapter.';
  }
  let state = null, prefs = {presentation:'enhanced',motion:'on'}, frame = 0, animationFrame = 0;
  let tab = 'profile', focusOrigin = null, points = [], lastMode = '', activeGlitch = null, glitchTimer = 0, stars = false;
  const reduced = () => prefs.motion === 'off' || mq.matches;
  const immersive = () => prefs.presentation === 'immersive' && !reduced();
  const text = (tag, cls, value) => {
    const node = document.createElement(tag); node.className = cls; node.textContent = value; return node;
  };
  function readPast(story, index) {
    const past = {status:null, active:false, scene:null};
    for (const chapter of story.chapters.slice(0,index)) {
      if (!chapter.narrative) continue;
      const tpl = document.createElement('template'); tpl.innerHTML = chapter.html;
      for (const node of tpl.content.querySelectorAll('[data-narrative]')) {
        if (node.dataset.narrative === 'status') past.status = node;
        if (node.dataset.effect === 'activate') past.active = true;
        if (node.dataset.effect === 'reset') {past.active = false; past.scene = null;}
        if (node.dataset.narrative === 'scene') past.scene = node;
      }
    }
    return past;
  }
  function attach(story, chapter, index) {
    const nodes = [...document.querySelectorAll('#prose [data-narrative]')];
    const past = readPast(story,index);
    if (!nodes.length && !past.active && !past.status && !past.scene) return;
    state = {story, chapter, nodes, past, ready:false, seen:new Set(), status:null, feed:[], reached:0, scene:null, active:false, lastPanel:''};
    toggle.hidden = true;
    root.dataset.narrativeProfile = isJournal() ? 'greyrat-journal' : 'on';
    panelLabels(isJournal());
    tab='profile';
  }
  function ready() {
    if (!state) return;
    state.ready = true;
    sync(true);
  }
  function schedule() {
    if (!state?.ready || frame) return;
    frame = requestAnimationFrame(() => {frame = 0; sync(false);});
  }
  function stopGlitch() {
    clearTimeout(glitchTimer);
    if (!activeGlitch) return;
    try { activeGlitch.api?.stopGlitch(); } catch {}
    activeGlitch.container.remove();
    activeGlitch = null;
  }
  function effect(node) {
    if (!immersive() || state.story.id === '__presentation-preview' && document.hidden) return;
    if (node.dataset.effect === 'jackpot') {
      stopGlitch();
      const host = text('span','jackpot-echo','JACKPOT');
      host.setAttribute('aria-hidden','true');
      const container = document.createElement('span');
      container.className = 'jackpot-layer';
      container.append(host);
      node.append(container);
      let api = null;
      try {
        if (window.PowerGlitch?.glitch) {
          api = window.PowerGlitch.glitch(host, {
            playMode:'manual', timing:{duration:450,iterations:1},
            shake:{velocity:2,amplitudeX:0.025,amplitudeY:0.015},
            slice:{count:2,velocity:2,minHeight:0.04,maxHeight:0.14,hueRotate:false},
          });
          api.startGlitch();
        }
      } catch {}
      activeGlitch = {container,api};
      root.classList.add('narrative-jackpot');
      glitchTimer = setTimeout(() => {root.classList.remove('narrative-jackpot');stopGlitch();}, 720);
    }
    if (node.animate) node.animate([{transform:'translateY(4px)',opacity:0.82},{transform:'translateY(0)',opacity:1}],{
      duration:300,easing:'ease-out'
    });
  }
  function setScene(scene, active) {
    const styled = prefs.presentation !== 'literary';
    root.dataset.narrativeTheme = styled && active && !isJournal() ? 'star-stream' : '';
    root.dataset.narrativeAtmosphere = styled ? (scene?.dataset.atmosphere || '') : '';
    const image = immersive() ? scene?.dataset.sceneImage : '';
    // The builder only permits validated local paths; don't interpolate arbitrary URLs.
    const safeImage = image && /^images\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.(?:png|jpe?g|webp)$/.test(image);
    background.style.backgroundImage = safeImage ? 'url("' + image + '")' : '';
    root.dataset.narrativeSceneImage = safeImage ? 'on' : '';
    stars = styled && active && !isJournal() && !reduced() && prefs.mode !== 'light';
    const want = stars || immersive() && (active || ['cosmic','night','storm'].includes(scene?.dataset.atmosphere));
    if (want && !document.hidden) startParticles();
    else stopParticles();
  }
  function sync(initial) {
    if (!state?.ready) return;
    const y = Math.max(72,window.innerHeight * 0.68);
    let active = state.past.active, status = state.past.status, scene = state.past.scene;
    const reached = [], visibleMessages = [];
    for (const node of state.nodes) {
      if (node.getBoundingClientRect().top > y) break;
      reached.push(node);
      const kind = node.dataset.narrative;
      if (kind === 'status') status = node;
      if (kind === 'scene') scene = node;
      if (node.dataset.effect === 'activate') active = true;
      if (node.dataset.effect === 'reset') {active = false; scene = null;}
      if ((isJournal()?journalMessages:messages).has(kind)) visibleMessages.push(node);
      if (!state.seen.has(node)) {
        state.seen.add(node);
        if (!initial && kind === 'effect') effect(node);
        else if (!initial && immersive() && node.animate) {
          node.animate([{transform:'translateY(5px)',opacity:0.87},{transform:'translateY(0)',opacity:1}],{duration:270,easing:'ease-out'});
        }
      }
    }
    state.status = status; state.feed = visibleMessages;
    state.active = active; state.scene = scene; state.reached = reached.length;
    setScene(scene,active);
    toggle.hidden = prefs.presentation === 'literary' || !(active || status || visibleMessages.length || (isJournal() && scene));
    if (toggle.hidden) closePanel();
    if (panel.open) renderPanel();
  }
  function renderPanel() {
    if (!state) return;
    const key = state.reached + ':' + state.feed.length + ':' + (state.status?.textContent || '');
    if (key === state.lastPanel) return;
    state.lastPanel = key;
    profile.replaceChildren();
    if (state.status) profile.append(state.status.cloneNode(true));
    else profile.append(text('p','narrative-empty',isJournal()?'No adventurer record has been reached yet.':'No profile has been revealed at this point in the chapter.'));
    feed.replaceChildren();
    if (state.feed.length) {
      for (const item of state.feed) feed.append(item.cloneNode(true));
    } else feed.append(text('p','narrative-empty',isJournal()?'No journal notes have been reached in this chapter yet.':'No broadcast messages have been reached yet.'));
  }
  function selectTab(value) {
    tab = value;
    for (const button of panel.querySelectorAll('[data-narrative-tab]')) button.setAttribute('aria-pressed',String(button.dataset.narrativeTab === tab));
    profile.hidden = tab !== 'profile'; feed.hidden = tab !== 'broadcast';
  }
  function openPanel() {
    if (!state || panel.open || prefs.presentation === 'literary') return;
    focusOrigin = document.activeElement;
    state.lastPanel = '';
    sync(true);
    renderPanel();
    selectTab(tab);
    panel.showModal();
    toggle.setAttribute('aria-expanded','true');
    document.getElementById('narrative-close').focus({preventScroll:true});
  }
  function closePanel() { if (panel.open) panel.close(); }
  toggle.addEventListener('click',openPanel);
  document.getElementById('narrative-close').addEventListener('click',closePanel);
  panel.addEventListener('click',e => {
    if (e.target === panel) closePanel();
    const target = e.target.closest('[data-narrative-tab]');
    if (target) selectTab(target.dataset.narrativeTab);
  });
  panel.addEventListener('close',() => {
    toggle.setAttribute('aria-expanded','false');
    if (focusOrigin?.isConnected && !toggle.hidden) focusOrigin.focus({preventScroll:true});
    focusOrigin = null;
  });
  function sizeParticles() {
    const dpr = Math.min(1.5,devicePixelRatio || 1);
    canvas.width = Math.floor(innerWidth * dpr);
    canvas.height = Math.floor(innerHeight * dpr);
    canvas.style.width = innerWidth+'px';canvas.style.height = innerHeight+'px';
    points = Array.from({length:stars?Math.min(110,Math.max(38,Math.round(innerWidth/13))):Math.min(48,Math.max(14,Math.round(innerWidth/35)))},()=>({
      x:Math.random()*canvas.width,y:Math.random()*canvas.height,r:0.45+Math.random()*1.25,
      speed:0.11+Math.random()*0.22,opacity:0.15+Math.random()*0.36,
      phase:Math.random()*Math.PI*2,pulse:0.0006+Math.random()*0.0013,bright:Math.random()<0.16
    }));
  }
  function drawParticles(now = 0) {
    if (canvas.hidden || document.hidden || !(stars || immersive())) { animationFrame=0; return; }
    const ctx = canvas.getContext('2d'); if (!ctx) {animationFrame=0;return;}
    ctx.clearRect(0,0,canvas.width,canvas.height);
    const color = isJournal() ? '214,157,94' : stars ? '190,212,255' : '147,179,233', unit = canvas.width / innerWidth;
    for (const p of points) {
      p.y -= p.speed;
      if (p.y < 0) {p.y = canvas.height; p.x = Math.random()*canvas.width;}
      // Stars come up, hold for a moment and fade again as they drift; other scenes keep steady motes.
      const glow = stars ? Math.pow(0.5 + 0.5*Math.sin(now*p.pulse + p.phase),2) : 1;
      const r = stars ? p.r*unit*(p.bright ? 1.25 : 0.85) : p.r, alpha = stars ? Math.min(1,(p.opacity + 0.3)*glow) : p.opacity;
      if (stars && p.bright) {
        const halo = ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,r*6);
        halo.addColorStop(0,'rgba('+color+','+alpha*0.5+')'); halo.addColorStop(1,'rgba('+color+',0)');
        ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(p.x,p.y,r*6,0,Math.PI*2); ctx.fill();
      }
      ctx.fillStyle = 'rgba('+color+','+alpha+')';
      ctx.beginPath(); ctx.arc(p.x,p.y,r,0,Math.PI*2); ctx.fill();
    }
    animationFrame = requestAnimationFrame(drawParticles);
  }
  function startParticles() {
    if (!canvas.getContext('2d')) return;
    if (canvas.hidden) { canvas.hidden = false; sizeParticles(); }
    if (!animationFrame) animationFrame = requestAnimationFrame(drawParticles);
  }
  function stopParticles() {
    if (animationFrame) cancelAnimationFrame(animationFrame);
    animationFrame=0; canvas.hidden=true;
  }
  function reset() {
    if (frame) cancelAnimationFrame(frame);
    frame=0; closePanel(); stopGlitch(); stopParticles();
    stars = false; root.classList.remove('narrative-jackpot');
    delete root.dataset.narrativeProfile;
    delete root.dataset.narrativeTheme;
    delete root.dataset.narrativeAtmosphere;
    delete root.dataset.narrativeSceneImage;
    background.style.backgroundImage='';
    toggle.hidden=true; profile.replaceChildren(); feed.replaceChildren(); state=null;panelLabels(false);
  }
  function preferences(next) {
    const mode = validModes.includes(next.presentation) ? next.presentation : 'enhanced';
    prefs = {...next,presentation:mode};
    root.dataset.presentation=mode;
    if (lastMode !== mode || reduced()) {stopGlitch();root.classList.remove('narrative-jackpot');}
    lastMode=mode;
    if (mode==='literary') closePanel();
    if (state?.ready) sync(true);
    else if (!immersive() && !stars) stopParticles();
  }
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',()=>{if(!canvas.hidden)sizeParticles();schedule();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopParticles();else if(state?.ready)sync(true);});
  mq.addEventListener('change',()=>preferences(prefs));
  window.NarrativeReader={attach,ready,reset,preferences};
})();
