/* The wall: a pinned walk past every poster. Scroll position is the only input. Each poster has a
   place in the queue; the one in front sets the light, the colours and the words of the whole room. */
'use strict';
window.Wall = (() => {
  const $ = id => document.getElementById(id), root = document.documentElement;
  const stage = $('stage'), pin = $('stage-pin'), wall = $('wall'), billing = $('billing'), rail = $('rail'), room = $('room');
  const still = matchMedia('(prefers-reduced-motion: reduce)'), narrow = matchMedia('(max-width:850px)');
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = t => t * t * (3 - 2 * t);
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const mix = (a, b, t) => 'rgb(' + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t)).join(' ') + ')';
  let items = [], pos = 0, shown = -1, frame = 0, last = 0, live = false;
  const quiet = () => still.matches || root.dataset.motion === 'off';

  // Each story holds still in the middle of its stretch of scroll, and the walk happens between holds.
  function target() {
    const rect = stage.getBoundingClientRect(), span = Math.max(1, rect.height - innerHeight);
    const p = clamp(-rect.top / span) * (items.length - 1), i = Math.floor(p);
    return i + smooth(clamp((p - i - 0.2) / 0.6));
  }
  function paint() {
    const w = items[0].poster.offsetWidth, calm = quiet(), small = narrow.matches;
    items.forEach((it, i) => {
      const d = i - pos, seen = d > -0.75 && d < 4.2;
      it.poster.style.visibility = seen ? 'visible' : 'hidden';
      const light = clamp(1 - Math.abs(d));
      it.light.style.display = light > 0 ? '' : 'none';
      it.light.style.opacity = light;
      if (!seen) return;
      const back = Math.max(d, 0), near = Math.max(-d, 0);
      const x = back * w * (small ? 0.62 : 0.56) - near * w * 0.8, z = -back * w * 0.85 + near * w * 0.9;
      const turn = calm ? 0 : -clamp(back) * 26 + near * 18;
      it.poster.style.transform = `translate3d(${x}px,0,${z}px) rotateY(${turn}deg)`;
      it.poster.style.opacity = near ? clamp(1 - near * 2.1) : clamp(4.2 - d);
      it.shade.style.opacity = clamp(back * 0.42, 0, 0.82);
    });
    const a = Math.floor(pos), b = Math.min(items.length - 1, a + 1), t = pos - a, A = items[a].story.theme, B = items[b].story.theme;
    for (const key of ['bg', 'panel', 'ink', 'dim', 'accent']) root.style.setProperty('--' + key, mix(A[key], B[key], t));
    const now = Math.round(pos);
    if (now === shown) return;
    shown = now;
    items.forEach((it, i) => {
      const on = i === now;
      it.copy.classList.toggle('on', on); it.copy.inert = !on;
      it.poster.tabIndex = on ? 0 : -1;
      if (on) it.tick.setAttribute('aria-current', 'true'); else it.tick.removeAttribute('aria-current');
    });
  }
  function step(now) {
    frame = 0;
    const dt = Math.min(100, last ? now - last : 16); last = now;
    if (!live || !items.length) return;
    root.classList.toggle('past', stage.getBoundingClientRect().bottom < innerHeight - 40);
    const to = target(), gap = to - pos;
    pos = quiet() || Math.abs(gap) < 0.0008 ? to : pos + gap * (1 - Math.exp(-dt / 105)); // the same pace at any frame rate
    paint();
    if (pos !== to) kick(); else last = 0;
  }
  function kick() { if (!frame && live) frame = requestAnimationFrame(step); }
  function jump(i) {
    i = clamp(i, 0, items.length - 1);
    const top = stage.getBoundingClientRect().top + scrollY, span = stage.offsetHeight - innerHeight;
    scrollTo({ top: top + span * i / Math.max(1, items.length - 1), behavior: quiet() ? 'instant' : 'smooth' });
  }
  function show(stories, make) {
    items = stories.map((story, i) => ({ story, ...make(story, i) }));
    stage.style.setProperty('--count', items.length);
    wall.replaceChildren(...items.map(it => it.poster));
    billing.replaceChildren(...items.map(it => it.copy));
    rail.replaceChildren(...items.map(it => it.tick));
    room.replaceChildren(...items.map(it => it.light));
    items.forEach((it, i) => {
      it.poster.style.zIndex = items.length - i;
      it.tick.addEventListener('click', () => jump(i));
      it.poster.addEventListener('click', e => { if (i !== shown) { e.preventDefault(); jump(i); } });
    });
    shown = -1; live = true;
  }
  // Called once the library is on screen and scrolled to its starting place.
  function settle() { if (!items.length) return; pos = target(); paint(); }
  function leave() { live = false; if (frame) cancelAnimationFrame(frame); frame = 0; root.classList.remove('past'); room.replaceChildren(); }
  addEventListener('scroll', kick, { passive: true });
  addEventListener('resize', () => { if (live) { paint(); kick(); } });
  return { show, settle, leave, jump, get index() { return shown; }, get onStage() { return live && stage.getBoundingClientRect().bottom > innerHeight * 0.6; },
    posterOf: id => items.find(it => it.story.id === id)?.poster };
})();
