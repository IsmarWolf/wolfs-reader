// Talks to server.js: lists the library, reads books lazily over HTTP Range, uploads new ones.
export async function fetchLibrary() {
  try {
    const r = await fetch('api/files', { cache: 'no-store' });
    return r.ok && (r.headers.get('content-type') || '').includes('json') ? await r.json() : null;
  } catch { return null; }
}

const fileUrl = path => 'files/' + path.split('/').map(encodeURIComponent).join('/');

// A File look-alike: openZip only needs name, size and slice, so pages are fetched with Range requests.
export function remoteFile({ path, name, size }) {
  const url = fileUrl(path);
  return {
    name, size, webkitRelativePath: `library/${path}`,
    async slice(start, end, type = '') {
      if (end <= start) return new Blob([], { type });
      const r = await fetch(url, { headers: { Range: `bytes=${start}-${end - 1}` } });
      if (r.status !== 206 && r.status !== 200) throw new Error(`Server returned ${r.status} for ${name}`);
      const buf = await r.arrayBuffer();
      // A server that ignores Range sends the whole file with 200; cut out the part that was asked for.
      return new Blob([r.status === 206 ? buf : buf.slice(start, end)], { type });
    },
  };
}

export async function upload(file) {
  const path = file.webkitRelativePath || file.name;
  const r = await fetch(`api/upload?path=${encodeURIComponent(path)}`, { method: 'POST', headers: { 'X-Wolf': '1' }, body: file });
  if (!r.ok) throw new Error(await r.text());
}
