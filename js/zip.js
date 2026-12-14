// Lazy ZIP/CBZ reader: reads only the central directory up front, pages on demand.
const IMG = /\.(jpe?g|png|webp|gif|avif|bmp)$/i;
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', bmp: 'image/bmp' };
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
export const naturalSort = (a, b) => collator.compare(a, b);

// blob is a File/Blob, or any object with size and an (optionally async) slice(start, end, type).
export async function openZip(blob) {
  const tailLen = Math.min(blob.size, 65557);
  const tail = new DataView(await (await blob.slice(blob.size - tailLen, blob.size)).arrayBuffer());
  let eocd = -1;
  for (let i = tailLen - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Not a valid CBZ/ZIP');
  // shortcut: no ZIP64, archives over 4 GB or 65k entries fail; upgrade if users hit that.
  const count = tail.getUint16(eocd + 10, true);
  const cdSize = tail.getUint32(eocd + 12, true);
  const cdOff = tail.getUint32(eocd + 16, true);
  const cd = new DataView(await (await blob.slice(cdOff, cdOff + cdSize)).arrayBuffer());
  const dec = new TextDecoder();
  const pages = [];
  for (let p = 0, n = 0; n < count; n++) {
    if (cd.getUint32(p, true) !== 0x02014b50) throw new Error('Corrupt CBZ directory');
    const nlen = cd.getUint16(p + 28, true);
    const name = dec.decode(new Uint8Array(cd.buffer, p + 46, nlen));
    const entry = { name, method: cd.getUint16(p + 10, true), csize: cd.getUint32(p + 20, true), off: cd.getUint32(p + 42, true) };
    p += 46 + nlen + cd.getUint16(p + 30, true) + cd.getUint16(p + 32, true);
    if (IMG.test(name) && !name.split('/').some(s => s.startsWith('.') || s === '__MACOSX')) pages.push(entry);
  }
  pages.sort((a, b) => naturalSort(a.name, b.name));
  return { pages, read: e => readEntry(blob, e) };
}

async function readEntry(blob, e) {
  const h = new DataView(await (await blob.slice(e.off, e.off + 30)).arrayBuffer());
  const start = e.off + 30 + h.getUint16(26, true) + h.getUint16(28, true);
  const type = MIME[e.name.split('.').pop().toLowerCase()];
  const raw = await blob.slice(start, start + e.csize, type);
  if (e.method === 0) return raw;
  if (e.method !== 8) throw new Error(`Unsupported compression in ${e.name}`);
  const buf = await new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
  return new Blob([buf], { type });
}
