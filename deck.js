// Slide player. The picture is always there; the two clips (opening, then loop) play on top of it when they can.
(() => {
  'use strict';
  const $ = s => document.querySelector(s), all = s => Array.from(document.querySelectorAll(s));
  const scenes = all('.scene'), prev = $('#back'), next = $('#fwd'), motion = $('#motion'), full = $('#full');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let at = -1, turn = 0, paused = false, clips = [], ahead = null, late = 0;

  const make = (i, kind) => {
    const box = scenes[i] && scenes[i].querySelector('.model');
    if (!box) return null;
    const v = document.createElement('video');
    v.muted = v.defaultMuted = v.playsInline = true;
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
    v.tabIndex = -1; v.preload = 'auto'; v.loop = kind === 'hold'; v.className = kind;
    v.src = box.querySelector('img').getAttribute('src').replace('.webp', '-' + kind + '.mp4');
    v.dataset.at = i;
    return v;
  };
  const drop = v => { if (!v) return; v.pause(); v.remove(); v.removeAttribute('src'); v.load(); };
  const clear = () => { turn++; clearTimeout(late); scenes.forEach(s => s.classList.remove('wait')); clips.forEach(drop); clips = []; };
  const still = () => paused || calm.matches || document.hidden;

  // The pictures are light (1.3 MB together). They load before any more clips, so a slow connection never shows an empty slide.
  let arrived, asked = false; const pictures = new Promise(r => { arrived = r; });
  const loadPictures = () => {
    if (asked) return; asked = true;
    Promise.all(all('.model img').map(i => { i.loading = 'eager'; return i.complete || new Promise(r => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); }); })).then(arrived);
  };

  function start(v, then, fail) {      // show a clip only once it is really playing
    v.addEventListener('playing', () => { if (clips.includes(v)) { v.classList.add('on'); if (then) then(); } }, { once: true });
    v.addEventListener('error', () => { if (fail) fail(); clips = clips.filter(c => c !== v); drop(v); }, { once: true });
    const p = v.play(); if (p) p.catch(() => { if (fail) fail(); });
  }
  function play(open) {
    clear();
    if (still()) { loadPictures(); return; }
    const mine = turn, s = scenes[at], box = s.querySelector('.model'); if (!box) { loadPictures(); return; }
    const add = v => { clips.push(v); box.appendChild(v); return v; };
    let loop = null;
    const getLoop = () => { loadPictures(); return loop = loop || pictures.then(() => mine === turn ? add(make(at, 'hold')) : null); };
    if (!open) { getLoop().then(v => { if (v) start(v); }); return; }
    const first = add(ahead && +ahead.dataset.at === at ? ahead : make(at, 'reveal')); if (first === ahead) ahead = null;
    const remove = () => { clips = clips.filter(c => c !== first); drop(first); }, show = () => s.classList.remove('wait');
    const skip = () => { if (mine !== turn || !clips.includes(first)) return; clearTimeout(late); show(); remove(); getLoop().then(v => { if (v) start(v); }); };
    s.classList.add('wait');           // hide the finished picture, or it would flash before the opening
    late = setTimeout(skip, at ? 400 : 1500);   // too slow for the opening: show the picture and go on
    first.addEventListener('ended', () => getLoop().then(v => { if (v) { show(); start(v, remove); } }), { once: true });
    start(first, () => { clearTimeout(late); getLoop(); }, skip);
  }
  function getReady(i) {               // fetch the next opening early, so Next is instant
    drop(ahead); ahead = null; const mine = turn;
    if (scenes[i] && scenes[i].querySelector('.model')) pictures.then(() => { if (mine === turn && !still()) { ahead = make(i, 'reveal'); ahead.load(); } });
  }
  function go(i, focus) {
    if (!scenes[i] || i === at) return;
    const forward = i > at, s = scenes[i]; at = i;
    scenes.forEach((x, n) => { x.classList.toggle('active', n === i); x.classList.toggle('fresh', n === i && forward && !paused); });
    all('.trail a').forEach(a => { const here = a.dataset.part === s.dataset.part; a.classList.toggle('here', here); here ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current'); });
    $('#number').textContent = i + 1;
    prev.disabled = i === 0; next.disabled = i === scenes.length - 1;
    $('#status').textContent = 'Slide ' + (i + 1) + ' of ' + scenes.length + '. ' + s.querySelector('h1,h2').textContent;
    try { history[focus ? 'pushState' : 'replaceState'](null, '', '#' + s.id); } catch (e) {}   // after a link, the browser's Back returns here
    scrollTo(0, 0); if (focus) s.focus({ preventScroll: true });
    play(forward); getReady(i + 1);
  }
  const find = hash => scenes.findIndex(s => '#' + s.id === hash);

  prev.addEventListener('click', () => go(at - 1));
  next.addEventListener('click', () => go(at + 1));
  // After a mouse click on Pause, Full screen or Previous, the space bar belongs to the slides again.
  $('footer').addEventListener('click', e => { if (e.detail && !next.contains(e.target)) document.activeElement.blur(); });
  document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (!a) return; const i = find(a.getAttribute('href')); if (i >= 0) { e.preventDefault(); go(i, true); } });
  addEventListener('hashchange', () => { const i = find(location.hash); if (i >= 0) go(i); });
  document.addEventListener('keydown', e => {
    if (e.altKey || e.metaKey || e.ctrlKey || e.repeat) return;
    const onControl = e.target.closest && e.target.closest('button,a');
    const to = { ArrowRight: at + 1, PageDown: at + 1, ArrowLeft: at - 1, PageUp: at - 1, Home: 0, End: scenes.length - 1 }[e.key];
    if (to !== undefined) { e.preventDefault(); go(to); }
    else if (e.key === ' ' && !onControl) { e.preventDefault(); go(at + (e.shiftKey ? -1 : 1)); }
    else if (e.key.toLowerCase() === 'f' && full && !full.hidden) full.click();
  });
  let x0 = null, y0 = 0;
  document.addEventListener('touchstart', e => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; }, { passive: true });
  document.addEventListener('touchend', e => {
    if (x0 === null || (window.visualViewport && visualViewport.scale > 1.05)) return;   // zoomed in: a drag moves the view
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
    if (Math.abs(dx) > 55 && Math.abs(dx) > 1.8 * Math.abs(dy)) go(at + (dx < 0 ? 1 : -1));
  }, { passive: true });

  const label = (b, text) => { b.querySelector('span').textContent = text; b.setAttribute('aria-label', text); b.title = text; };
  motion.addEventListener('click', () => { paused = !paused; motion.classList.toggle('off', paused); label(motion, paused ? 'Play motion' : 'Pause motion'); play(false); });
  if (document.fullscreenEnabled && full) {
    full.hidden = false;
    full.addEventListener('click', () => { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); if (p) p.catch(() => {}); });
    document.addEventListener('fullscreenchange', () => label(full, document.fullscreenElement ? 'Exit full screen' : 'Full screen'));
  }
  const calmed = () => { motion.hidden = calm.matches; play(false); };
  calm.addEventListener('change', calmed);
  document.addEventListener('visibilitychange', () => play(false));
  document.documentElement.classList.add('ready');
  motion.hidden = calm.matches;
  go(Math.max(0, find(location.hash)));
})();
