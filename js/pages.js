// Turns a chapter's zip into object URLs, cached and revoked together.
export function pageSource(zip) {
  const cache = new Map();
  return {
    count: zip.pages.length,
    url(i) {
      if (!cache.has(i)) cache.set(i, zip.read(zip.pages[i]).then(URL.createObjectURL));
      return cache.get(i);
    },
    release() {
      for (const p of cache.values()) p.then(URL.revokeObjectURL, () => {});
      cache.clear();
    },
  };
}
