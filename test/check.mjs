// Run: node test/check.mjs  — verifies the zip reader and series grouping.
import assert from 'node:assert';
import { deflateRawSync } from 'node:zlib';
import { openZip } from '../js/zip.js';
import { seriesName } from '../js/library.js';

function zip(files) { // minimal zip writer for the test
  const locals = [], centrals = []; let off = 0;
  for (const [name, data, deflate] of files) {
    const body = deflate ? deflateRawSync(data) : data, n = Buffer.from(name);
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(deflate ? 8 : 0, 8);
    l.writeUInt32LE(body.length, 18); l.writeUInt32LE(data.length, 22); l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(deflate ? 8 : 0, 10);
    c.writeUInt32LE(body.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(off, 42);
    locals.push(l, n, body); centrals.push(c, n); off += 30 + n.length + body.length;
  }
  const cd = Buffer.concat(centrals), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10);
  e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return new Blob([...locals, cd, e]);
}

const a = Buffer.from('page-two'.repeat(50)), b = Buffer.from('page-ten');
const z = await openZip(zip([['p10.jpg', b, false], ['p2.png', a, true], ['info.txt', a, false], ['__MACOSX/p1.jpg', b, false]]));
assert.deepEqual(z.pages.map(p => p.name), ['p2.png', 'p10.jpg']);
assert.equal(Buffer.from(await (await z.read(z.pages[0])).arrayBuffer()).toString(), a.toString());
assert.equal(Buffer.from(await (await z.read(z.pages[1])).arrayBuffer()).toString(), 'page-ten');

for (const [f, want] of [['Solo Leveling Ch. 12.cbz', 'Solo Leveling'], ['[Group] Berserk v01 (2003).cbz', 'Berserk'],
  ['One_Piece_1044.cbz', 'One Piece'], ['Chainsaw Man #5.cbz', 'Chainsaw Man'], ['Vagabond.cbz', 'Vagabond'],
  ['The Boxer 051_1 (2021) (Digital) (YameteOnii-sama).cbz', 'The Boxer'], ['The Boxer 051 (2021) (Digital).cbz', 'The Boxer']])
  assert.equal(seriesName({ name: f }), want, f);
assert.equal(seriesName({ name: 'x.cbz', webkitRelativePath: 'lib/Tower of God/x.cbz' }), 'Tower of God');
console.log('ok');
