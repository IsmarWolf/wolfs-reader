// App shell: file intake, library grid, series view, view switching.
import { buildLibrary } from './library.js';
import { createReader } from './reader.js';
import { progressOf } from './store.js';

const $ = s => document.querySelector(s);
const views = { library: $('#library'), series: $('#series'), reader: $('#reader') };
let groups = [], currentGroup = null;

function show(name) {
  for (const [k, el] of Object.entries(views)) el.hidden = k !== name;
  document.body.dataset.view = name;
}

const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function chapterState(ch) {
  const p = progressOf(ch.key);
  if (!p) return '';
  return p.page >= p.count - 1 ? 'read' : `${p.page + 1}/${p.count}`;
}

function renderLibrary() {
  const grid = $('#grid');
  $('#empty').hidden = groups.length > 0;
  grid.innerHTML = groups.map((g, i) => `
    <button class="card" data-i="${i}" style="--d:${Math.min(i, 20) * 25}ms">
      <img src="${g.cover}" alt="" loading="lazy">
      <span class="card-title">${esc(g.title)}</span>
      <span class="card-meta"><span class="tag">${g.type}</span>${g.chapters.length} ch</span>
    </button>`).join('');
}

function renderSeries(g) {
  currentGroup = g;
  $('#s-cover').src = g.cover;
  $('#s-title').textContent = g.title;
  $('#s-meta').textContent = `${g.type} · ${g.chapters.length} chapter${g.chapters.length > 1 ? 's' : ''}`;
  $('#chapters').innerHTML = g.chapters.map((ch, i) => {
    const st = chapterState(ch);
    return `<li><button data-i="${i}" class="${st === 'read' ? 'is-read' : ''}">
      <span>${esc(ch.title)}</span><span class="ch-state">${st}</span></button></li>`;
  }).join('');
  const resume = g.chapters.findIndex(ch => chapterState(ch) !== 'read');
  $('#s-read').textContent = resume > 0 ? `Continue ch. ${resume + 1}` : 'Start reading';
  $('#s-read').onclick = () => openReader(g, Math.max(0, resume));
  show('series');
}

const reader = createReader(views.reader, () => renderSeries(currentGroup));
function openReader(g, i) { show('reader'); reader.open(g, i); }

let allFiles = [];
async function ingest(fileList) {
  const files = [...fileList].filter(f => /\.(cbz|zip)$/i.test(f.name));
  if (!files.length) return void ($('#status').textContent = 'No .cbz files found in what was added.');
  $('#status').textContent = `Reading ${files.length} file${files.length > 1 ? 's' : ''}…`;
  // Rebuild from every file added so far, so new drops join existing series instead of replacing them.
  const seen = new Set(allFiles.map(f => `${f.name}:${f.size}`));
  const fresh = files.filter(f => !seen.has(`${f.name}:${f.size}`));
  allFiles = allFiles.concat(fresh);
  groups.forEach(g => URL.revokeObjectURL(g.cover));
  const { groups: next, failed } = await buildLibrary(allFiles);
  groups = next;
  const dupes = files.length - fresh.length;
  $('#status').textContent = [
    `Added ${fresh.length - failed.length} file${fresh.length - failed.length === 1 ? '' : 's'}`,
    dupes && `${dupes} already in library`,
    failed.length && `skipped ${failed.length}: ${failed.join(', ')}`,
  ].filter(Boolean).join(' · ');
  renderLibrary();
  show('library');
}

$('#grid').onclick = e => { const c = e.target.closest('.card'); if (c) renderSeries(groups[c.dataset.i]); };
$('#chapters').onclick = e => { const b = e.target.closest('button'); if (b) openReader(currentGroup, +b.dataset.i); };
$('#s-back').onclick = () => { renderLibrary(); show('library'); };
$('#pick-files').onchange = e => ingest(e.target.files);
$('#pick-folder').onchange = e => ingest(e.target.files);

// Dropped folders arrive as entries, not files: walk them and keep each file's path for grouping.
async function walk(entry, out) {
  if (entry.isFile) {
    const f = await new Promise((ok, no) => entry.file(ok, no));
    Object.defineProperty(f, 'webkitRelativePath', { value: entry.fullPath.slice(1) });
    out.push(f);
  } else if (entry.isDirectory) {
    const dir = entry.createReader();
    // readEntries returns at most 100 entries per call, so keep reading until it returns none.
    for (let batch; (batch = await new Promise((ok, no) => dir.readEntries(ok, no))).length;)
      for (const child of batch) await walk(child, out);
  }
}

addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; document.body.classList.add('dropping'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('dropping'); });
addEventListener('drop', async e => {
  e.preventDefault();
  document.body.classList.remove('dropping');
  // Items must be read before any await: the browser empties the DataTransfer after the event.
  const entries = [...e.dataTransfer.items].map(i => i.webkitGetAsEntry?.()).filter(Boolean);
  if (!entries.length) return ingest(e.dataTransfer.files);
  const files = [];
  for (const en of entries) await walk(en, files);
  ingest(files);
});

show('library');
