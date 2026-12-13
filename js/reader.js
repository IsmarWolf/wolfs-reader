// Reader view: owns chapter state, chrome, and switches between modes.
import { pageSource } from './pages.js';
import { mountScroll } from './modes/scroll.js';
import { mountFlip } from './modes/flip.js';
import { modeFor, setMode, progressOf, setProgress } from './store.js';

const MODES = {
  scroll: (el, src, p, o) => mountScroll(el, src, p, o),
  'flip-rtl': (el, src, p, o) => mountFlip(el, src, p, { ...o, rtl: true }),
  'flip-ltr': (el, src, p, o) => mountFlip(el, src, p, { ...o, rtl: false }),
};

export function createReader(root, onClose) {
  const $ = s => root.querySelector(s);
  const stage = $('.stage'), counter = $('.counter'), scrub = $('.scrub'), title = $('.r-title'), sub = $('.r-sub');
  let group, idx, src, mode, page = 0;

  const toggleChrome = force => root.classList.toggle('chrome-hidden', force);

  function mount(start) {
    mode?.destroy();
    const name = modeFor(group);
    root.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === name));
    scrub.dir = name === 'flip-rtl' ? 'rtl' : 'ltr';
    mode = MODES[name](stage, src, start, {
      onPage: i => {
        page = i;
        counter.textContent = `${i + 1} / ${src.count}`;
        scrub.value = i;
        setProgress(group.chapters[idx].key, i, src.count);
      },
      onEnd: () => idx < group.chapters.length - 1 ? openChapter(idx + 1, 0) : toggleChrome(false),
      onTap: () => toggleChrome(),
    });
  }

  function openChapter(n, start) {
    src?.release();
    idx = n;
    const ch = group.chapters[n];
    src = pageSource(ch.zip);
    title.textContent = group.title;
    sub.textContent = `${ch.title} · ${n + 1} of ${group.chapters.length}`;
    scrub.max = src.count - 1;
    $('.prev-ch').disabled = n === 0;
    $('.next-ch').disabled = n === group.chapters.length - 1;
    const saved = progressOf(ch.key)?.page ?? 0;
    mount(start ?? Math.min(saved, src.count - 1));
  }

  root.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { setMode(group, b.dataset.mode); mount(page); });
  $('.prev-ch').onclick = () => openChapter(idx - 1, 0);
  $('.next-ch').onclick = () => openChapter(idx + 1, 0);
  $('.back').onclick = () => close();
  scrub.oninput = () => mode.goTo(+scrub.value);

  function onKey(e) {
    if (e.target === scrub) return;
    const rtl = modeFor(group) === 'flip-rtl';
    const k = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1, ArrowDown: 1, ArrowUp: -1, ' ': e.shiftKey ? -1 : 1, PageDown: 1, PageUp: -1 }[e.key];
    if (e.key === 'Escape') return close();
    if (k === undefined) return;
    // Let native arrow scrolling work in scroll mode; space/page keys step a screen.
    if (modeFor(group) === 'scroll' && e.key.startsWith('Arrow')) return;
    e.preventDefault();
    mode.step(k);
  }

  function close() {
    document.removeEventListener('keydown', onKey);
    mode?.destroy(); src?.release();
    mode = src = null;
    stage.innerHTML = '';
    onClose();
  }

  return {
    open(g, chapterIdx) {
      group = g;
      toggleChrome(false);
      document.addEventListener('keydown', onKey);
      openChapter(chapterIdx);
    },
  };
}
