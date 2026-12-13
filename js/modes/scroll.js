// Continuous vertical strip, for manhwa / webtoons.
export function mountScroll(el, src, start, { onPage, onEnd, onTap }) {
  el.innerHTML = '<div class="scroll"></div>';
  const box = el.firstChild;
  const imgs = Array.from({ length: src.count }, (_, i) => {
    const img = document.createElement('img');
    img.className = 'strip-page';
    img.dataset.i = i;
    img.alt = `Page ${i + 1}`;
    img.decoding = 'async';
    box.append(img);
    return img;
  });
  const end = document.createElement('button');
  end.className = 'chapter-end';
  end.textContent = 'Next chapter';
  end.onclick = onEnd;
  box.append(end);

  const load = img => img.ready ||= src.url(+img.dataset.i)
    .then(u => { img.src = u; return img.decode().catch(() => {}); })
    .then(() => { img.classList.add('loaded'); schedule(); }); // heights change as pages land

  const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && load(e.target)), { root: box, rootMargin: '200% 0px' });
  imgs.forEach(i => io.observe(i));

  let current = -1, raf = 0;
  const track = () => {
    raf = 0;
    const mid = box.getBoundingClientRect().top + box.clientHeight / 2;
    const hit = imgs.find(i => i.getBoundingClientRect().bottom > mid);
    const i = hit ? +hit.dataset.i : src.count - 1;
    if (i !== current) onPage(current = i);
  };
  function schedule() { raf ||= requestAnimationFrame(track); }
  box.addEventListener('scroll', schedule, { passive: true });
  box.addEventListener('click', e => e.target !== end && onTap());

  const goTo = i => load(imgs[i]).then(() => { imgs[i].scrollIntoView({ block: 'start' }); track(); });
  goTo(start);

  return {
    goTo,
    step(dir) { box.scrollBy({ top: dir * box.clientHeight * 0.85, behavior: 'smooth' }); },
    destroy() { io.disconnect(); cancelAnimationFrame(raf); },
  };
}
