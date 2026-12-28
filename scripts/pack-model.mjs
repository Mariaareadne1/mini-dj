// Turns the fine mesh export of the 3D design into the small file the page loads.
// Usage: node scripts/pack-model.mjs <export.json>
// Positions are stored in 1/200 mm and parts you can't see from above are left out.
import fs from 'node:fs';

const design = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const hidden = /^(board|battery|base|screws|foot)/;
const decode = (s, Type) => new Type(new Uint8Array(Buffer.from(s, 'base64')).buffer);

const chunks = [];
let size = 0;
const put = (array) => {
  const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
  const at = size;
  const pad = (4 - (bytes.length % 4)) % 4;
  chunks.push(bytes, Buffer.alloc(pad));
  size += bytes.length + pad;
  return [at, array.length];
};

const role = (part, features) => {
  const f = features.join();
  if (part === 'screen') return 'glass';
  if (/arrow/.test(f)) return 'arrow';
  if (/marks|line|pointer/.test(f)) return 'ink';
  if (/^label/.test(part)) return 'cap';
  return 'metal';
};

const shapes = {};
const parts = [];
for (const body of design.bodies) {
  const name = body.id.split('#')[1];
  if (hidden.test(name)) continue;
  if (!shapes[body.shape]) {
    const s = design.shapes[body.shape];
    const p = decode(s.positions, Float32Array);
    const n = decode(s.normals, Float32Array);
    const index = decode(s.indices, Uint32Array);
    const byRole = {};
    body.faces.forEach((face, i) => {
      const r = role(name, face.features ?? []);
      const { first, count } = s.faces[i];
      (byRole[r] ??= []).push(...index.subarray(first * 3, (first + count) * 3));
    });
    // Undersides are never seen, so drop triangles that face straight down.
    for (const r in byRole) {
      const kept = [];
      for (let i = 0; i < byRole[r].length; i += 3) {
        const t = byRole[r].slice(i, i + 3);
        if (t.some((v) => n[v * 3 + 2] > -0.98)) kept.push(...t);
      }
      byRole[r] = put(Uint16Array.from(kept));
    }
    shapes[body.shape] = {
      position: put(Int16Array.from(p, (v) => Math.round(v * 200))),
      normal: put(Int8Array.from(n, (v) => Math.round(v * 127))),
      roles: byRole,
    };
  }
  parts.push({ name, shape: Object.keys(shapes).indexOf(body.shape), at: body.matrix.slice(12, 15), turn: Math.atan2(body.matrix[1], body.matrix[0]) });
}

const head = Buffer.from(JSON.stringify({ shapes: Object.values(shapes), parts }));
const headLength = Math.ceil(head.length / 4) * 4;
const start = Buffer.alloc(4);
start.writeUInt32LE(headLength);
const out = Buffer.concat([start, head, Buffer.alloc(headLength - head.length, 32), ...chunks]);
fs.writeFileSync('public/deck.bin', out);
console.log(`${parts.length} parts, ${(out.length / 1024).toFixed(0)} KB`);
