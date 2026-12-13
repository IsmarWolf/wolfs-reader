// Groups CBZ files into series and guesses manga vs manhwa.
import { openZip, naturalSort } from './zip.js';

const TAGS = /\[[^\]]*\]|\([^)]*\)|\{[^}]*\}/g;
const CHAPTER = /[\s._-]*(?:\b(?:v|vol|volume|ch|chap|chapter|c|ep|episode|part)\.?\s*|#)\d.*$|(?:[\s._-]+\d+(?:\.\d+)?)+\s*$/i; // trailing runs like '051_1' are one chapter number

export function seriesName(file) {
  const parts = (file.webkitRelativePath || '').split('/');
  if (parts.length > 2) return parts[parts.length - 2]; // folder of the file
  const base = file.name.replace(/\.(cbz|zip)$/i, '').replace(TAGS, ' ').replace(/_/g, ' ');
  return base.replace(CHAPTER, '').trim() || base.trim();
}

// Webtoons are tall strips, or (when pre-cut into page-sized slices) in full colour; manga is mostly greyscale.
async function guessType(chapter) {
  const { zip } = chapter;
  const n = zip.pages.length;
  const ctx = new OffscreenCanvas(48, 48).getContext('2d', { willReadFrequently: true });
  let tall = false, sat = 0, seen = 0;
  for (const i of new Set([n >> 2, n >> 1, (3 * n) >> 2])) { // skip the cover and colour inserts at the start
    try {
      const bmp = await createImageBitmap(await zip.read(zip.pages[i]));
      tall ||= bmp.height / bmp.width > 2;
      ctx.drawImage(bmp, 0, 0, 48, 48);
      bmp.close();
      const d = ctx.getImageData(0, 0, 48, 48).data;
      for (let p = 0; p < d.length; p += 4) sat += Math.max(d[p], d[p + 1], d[p + 2]) - Math.min(d[p], d[p + 1], d[p + 2]);
      seen += d.length / 4;
    } catch {}
  }
  // shortcut: colour manga would read as manhwa; the reader's mode switch covers that case.
  return tall || (seen && sat / seen > 8) ? 'manhwa' : 'manga';
}

export async function buildLibrary(files) {
  const groups = new Map();
  const failed = [];
  await Promise.all(files.filter(f => /\.(cbz|zip)$/i.test(f.name)).map(async file => {
    try {
      const zip = await openZip(file);
      if (!zip.pages.length) throw new Error('no images');
      const title = seriesName(file);
      const id = title.toLowerCase();
      if (!groups.has(id)) groups.set(id, { id, title, chapters: [] });
      groups.get(id).chapters.push({ key: `${file.name}:${file.size}`, title: file.name.replace(/\.(cbz|zip)$/i, ''), zip });
    } catch (e) { failed.push(`${file.name}: ${e.message}`); }
  }));
  const list = [...groups.values()].sort((a, b) => naturalSort(a.title, b.title));
  await Promise.all(list.map(async g => {
    g.chapters.sort((a, b) => naturalSort(a.title, b.title));
    const first = g.chapters[0];
    g.type = await guessType(first);
    g.cover = URL.createObjectURL(await first.zip.read(first.zip.pages[0]));
  }));
  return { groups: list, failed };
}
