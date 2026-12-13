// One page at a time on a GPU-translated track; swipe, tap zones or keys. rtl for manga.
export function mountFlip(el, src, start, { onPage, onEnd, onTap, rtl }) {
  el.innerHTML = `<div class="flip"><div class="track${rtl ? ' rtl' : ''}"></div></div>`;
  const view = el.firstChild, track = view.firstChild;
  const slots = Array.from({ length: src.count }, (_, i) => {
    const s = document.createElement('div');
    s.className = 'slot';
    s.innerHTML = `<img alt="Page ${i + 1}" decoding="async" draggable="false">`;
    track.append(s);
    return s.firstChild;
  });
  const sign = rtl ? 1 : -1;
  let i = start;

  const place = (dx = 0, animate = true) => {
    track.classList.toggle('dragging', !animate);
    track.style.transform = `translate3d(calc(${sign * i * 100}% + ${dx}px),0,0)`;
  };
  const preload = () => {
    for (let k = i - 1; k <= i + 2; k++) {
      const img = slots[k];
      if (img && !img.src) src.url(k).then(u => { img.src = u; });
    }
  };
  const goTo = (n, animate = true) => {
    if (n >= src.count) return onEnd();
    i = Math.max(0, n);
    place(0, animate);
    preload();
    onPage(i);
  };

  // Pointer: drag follows the finger, release snaps by distance or flick speed.
  let x0 = null, t0 = 0, dx = 0;
  view.addEventListener('pointerdown', e => { x0 = e.clientX; t0 = e.timeStamp; dx = 0; view.setPointerCapture(e.pointerId); });
  view.addEventListener('pointermove', e => {
    if (x0 === null) return;
    dx = e.clientX - x0;
    if (Math.abs(dx) > 4) place(dx, false);
  });
  const release = e => {
    if (x0 === null) return;
    x0 = null;
    const w = view.clientWidth;
    if (Math.abs(dx) < 6) { // tap
      const third = e.clientX / w;
      if (third > 0.33 && third < 0.67) { place(); return onTap(); }
      const forward = (third >= 0.67) !== rtl;
      return goTo(i + (forward ? 1 : -1));
    }
    const fast = Math.abs(dx) / (e.timeStamp - t0) > 0.5;
    if (Math.abs(dx) > w * 0.18 || fast) goTo(i + (dx < 0 ? 1 : -1) * (rtl ? -1 : 1));
    else place();
  };
  view.addEventListener('pointerup', release);
  view.addEventListener('pointercancel', () => { x0 = null; place(); });

  goTo(start, false);
  return {
    goTo,
    step(dir) { goTo(i + dir); },
    destroy() {},
  };
}
