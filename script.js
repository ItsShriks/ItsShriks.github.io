const calm = matchMedia('(prefers-reduced-motion: reduce)');

/* ---- Clips: play while on screen, with a pause button on each ---- */
const inView = new IntersectionObserver((entries) => {
  for (const { target: video, isIntersecting } of entries) {
    video.dataset.visible = isIntersecting ? '1' : '';
    if (!isIntersecting) video.pause();
    else if (!video.dataset.stopped) video.play().catch(() => {});
  }
}, { threshold: 0.35 });

for (const video of document.querySelectorAll('.media video')) {
  video.controls = false;
  if (calm.matches) video.dataset.stopped = '1';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'toggle';
  button.innerHTML = '<svg class="i-play" viewBox="0 0 20 20" aria-hidden="true"><path d="M6 3.6v12.8c0 .8.9 1.3 1.6.8l9.2-6.4c.6-.4.6-1.2 0-1.6L7.6 2.8C6.9 2.3 6 2.8 6 3.6z"/></svg><svg class="i-pause" viewBox="0 0 20 20" aria-hidden="true"><rect x="4.5" y="3" width="4" height="14" rx="1.2"/><rect x="11.5" y="3" width="4" height="14" rx="1.2"/></svg>';
  const sync = () => {
    button.classList.toggle('playing', !video.paused);
    button.setAttribute('aria-label', `${video.paused ? 'Play' : 'Pause'}: ${video.getAttribute('aria-label')}`);
  };
  button.addEventListener('click', () => {
    if (video.paused) { video.dataset.stopped = ''; video.play().catch(() => {}); }
    else { video.dataset.stopped = '1'; video.pause(); }
  });
  video.addEventListener('play', sync);
  video.addEventListener('pause', sync);
  sync();
  video.after(button);
  inView.observe(video);
}

/* ---- Full-length videos ----
   Put a YouTube video ID in a button's data-youtube attribute in index.html
   and the button appears. Nothing loads from YouTube until it is clicked. */
const player = document.getElementById('player');
const frame = player.querySelector('.player-frame');
for (const button of document.querySelectorAll('.watch')) {
  const id = button.dataset.youtube.trim();
  if (!/^[\w-]{11}$/.test(id)) continue;
  button.hidden = false;
  button.addEventListener('click', () => {
    const iframe = document.createElement('iframe');
    iframe.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
    iframe.title = button.dataset.title;
    iframe.allow = 'autoplay; fullscreen; picture-in-picture';
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.replaceChildren(iframe);
    player.showModal();
  });
}
player.querySelector('.player-close').addEventListener('click', () => player.close());
player.addEventListener('click', (e) => { if (e.target === player) player.close(); });
player.addEventListener('close', () => frame.replaceChildren());

/* ---- Drag demo: the base moves, the gripper stays on its path ---- */
(() => {
  const svg = document.getElementById('demo');
  svg.closest('.demo').hidden = false;
  const $ = (id) => document.getElementById(id);
  const base = $('d-base');
  const C = { x: 320, y: 240 };
  const LINK = 142, R_MIN = 158, R_MAX = 178;
  const eight = (t) => ({ x: C.x + 74 * Math.sin(t), y: C.y + 74 * Math.sin(t) * Math.cos(t) });
  $('d-path').setAttribute('d', Array.from({ length: 121 }, (_, i) => {
    const p = eight(i / 120 * Math.PI * 2);
    return `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  }).join(''));

  // The base lives in polar coordinates around the table.
  let angle = 150 * Math.PI / 180, spin = 0, radius = 170, radiusV = 0, phase = 0.6;
  let held = false, grab = { x: 0, y: 0 }, samples = [], touched = calm.matches, visible = false, last = 0, raf = 0;

  const rubber = (over, size = 60, k = 0.55) => (over * size * k) / (size + k * Math.abs(over));
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const point = (e) => {
    const m = svg.getScreenCTM().inverse();
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
  };
  const position = () => ({ x: C.x + radius * Math.cos(angle), y: C.y + radius * Math.sin(angle) });

  function draw() {
    const b = position(), g = eight(phase);
    const dx = g.x - b.x, dy = g.y - b.y;
    const d = Math.min(Math.hypot(dx, dy), LINK * 2 - 0.01);
    const bend = Math.atan2(dy, dx) - Math.acos(d / (2 * LINK));
    const elbow = { x: b.x + LINK * Math.cos(bend), y: b.y + LINK * Math.sin(bend) };
    base.setAttribute('transform', `translate(${b.x} ${b.y}) rotate(${angle * 180 / Math.PI})`);
    const line = (el, p, q) => { el.setAttribute('x1', p.x); el.setAttribute('y1', p.y); el.setAttribute('x2', q.x); el.setAttribute('y2', q.y); };
    line($('d-l1'), b, elbow); line($('d-l2'), elbow, g);
    for (const [id, p] of [['d-j0', b], ['d-j1', elbow], ['d-ee', g]]) { $(id).setAttribute('cx', p.x); $(id).setAttribute('cy', p.y); }
  }

  function step(now) {
    const dt = Math.min((now - last) / 1000, 0.032); last = now;
    if (!calm.matches) phase = (phase + dt * 1.5) % (Math.PI * 2);
    if (!held) {
      if (touched) spin *= Math.exp(-2 * dt);        // a throw decays like scrolling
      else spin += (0.28 - spin) * Math.min(1, dt * 2); // idles around the table until first touch
      angle += spin * dt;
      const goal = Math.min(R_MAX, Math.max(R_MIN, radius));
      const w = 2 * Math.PI / 0.4;                   // critically damped, 0.4 s response
      radiusV += (w * w * (goal - radius) - 2 * w * radiusV) * dt;
      radius += radiusV * dt;
    }
    draw();
    // With reduced motion, stop once everything has settled.
    if (visible && (!calm.matches || held || Math.abs(spin) > 0.01 || Math.abs(radiusV) > 0.5)) raf = requestAnimationFrame(step);
    else raf = 0;
  }
  function wake() { if (!raf && visible) { last = performance.now(); raf = requestAnimationFrame(step); } }
  const announce = () => base.setAttribute('aria-valuenow', Math.round((angle * 180 / Math.PI % 360 + 360) % 360) % 360);

  base.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    base.setPointerCapture(e.pointerId);
    const p = point(e), b = position();
    grab = { x: b.x - p.x, y: b.y - p.y };
    held = touched = true; spin = radiusV = 0; samples = [];
    base.classList.add('held'); wake();
  });
  base.addEventListener('pointermove', (e) => {
    if (!held) return;
    const p = point(e), x = p.x + grab.x - C.x, y = p.y + grab.y - C.y;
    const r = Math.hypot(x, y);
    if (r > 25) angle += wrap(Math.atan2(y, x) - angle); // ignore the unstable centre
    radius = r > R_MAX ? R_MAX + Math.min(20, rubber(r - R_MAX)) : r < R_MIN ? R_MIN + rubber(r - R_MIN, 24) : r;
    samples.push({ t: e.timeStamp, a: angle });
    samples = samples.filter((s) => e.timeStamp - s.t < 90);
  });
  const release = (e) => {
    if (!held) return;
    held = false; base.classList.remove('held');
    const a = samples[0], b = samples.at(-1);
    if (e.type === 'pointerup' && a && b.t > a.t && e.timeStamp - b.t < 60) spin = Math.max(-9, Math.min(9, (b.a - a.a) / (b.t - a.t) * 1000));
    announce(); wake();
  };
  base.addEventListener('pointerup', release);
  base.addEventListener('pointercancel', release);
  base.addEventListener('keydown', (e) => {
    const dir = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!dir) return;
    e.preventDefault(); touched = true;
    if (calm.matches) { angle += dir * 0.15; spin = 0; } else spin = dir * 0.9;
    announce(); wake(); 
  });

  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); }).observe(svg);
  draw();
})();
