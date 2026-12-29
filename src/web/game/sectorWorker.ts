// Dedicated Web Worker for Zero-Copy Outer Sector Streaming
// Generates city perimeter block geometry and packed TypedArrays off the main thread,
// then transfers ArrayBuffer ownership back to the renderer with zero copy overhead.

interface SectorRequest {
  type: 'generate';
  key: string;
  sx: number;
  sz: number;
  sectorSize: number;
}

interface SectorResponse {
  type: 'sector_ready';
  key: string;
  sx: number;
  sz: number;
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  aabbs: Float32Array;
  buildingCount: number;
}

function hash2(ix: number, iz: number, salt: number): number {
  let h = (ix * 374761393 + iz * 668265263 + salt * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// 5 visible faces of a rectangular building box (skip bottom face to cut triangles)
const BOX_VERTS = new Float32Array([
  // Front (+Z)
  -0.5, 0, 0.5,  0.5, 0, 0.5,  0.5, 1, 0.5,
  -0.5, 0, 0.5,  0.5, 1, 0.5, -0.5, 1, 0.5,
  // Back (-Z)
   0.5, 0,-0.5, -0.5, 0,-0.5, -0.5, 1,-0.5,
   0.5, 0,-0.5, -0.5, 1,-0.5,  0.5, 1,-0.5,
  // Left (-X)
  -0.5, 0,-0.5, -0.5, 0, 0.5, -0.5, 1, 0.5,
  -0.5, 0,-0.5, -0.5, 1, 0.5, -0.5, 1,-0.5,
  // Right (+X)
   0.5, 0, 0.5,  0.5, 0,-0.5,  0.5, 1,-0.5,
   0.5, 0, 0.5,  0.5, 1,-0.5,  0.5, 1, 0.5,
  // Roof (+Y)
  -0.5, 1, 0.5,  0.5, 1, 0.5,  0.5, 1,-0.5,
  -0.5, 1, 0.5,  0.5, 1,-0.5, -0.5, 1,-0.5,
]);

const BOX_NORMS = new Float32Array([
   0, 0, 1,  0, 0, 1,  0, 0, 1,  0, 0, 1,  0, 0, 1,  0, 0, 1,
   0, 0,-1,  0, 0,-1,  0, 0,-1,  0, 0,-1,  0, 0,-1,  0, 0,-1,
  -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0,
   1, 0, 0,  1, 0, 0,  1, 0, 0,  1, 0, 0,  1, 0, 0,  1, 0, 0,
   0, 1, 0,  0, 1, 0,  0, 1, 0,  0, 1, 0,  0, 1, 0,  0, 1, 0,
]);

const PALETTE: [number, number, number][] = [
  [0.42, 0.27, 0.20], // weathered brick
  [0.36, 0.30, 0.24], // warm brownstone
  [0.29, 0.27, 0.26], // slate tenement
  [0.46, 0.34, 0.24], // ochre limestone
  [0.32, 0.24, 0.21], // soot terracotta
];

self.onmessage = (evt: MessageEvent<SectorRequest>) => {
  const msg = evt.data;
  if (!msg || msg.type !== 'generate') return;

  const { key, sx, sz, sectorSize } = msg;
  // Never spawn outer skyline blocks inside the playable Hell's Kitchen core grid (-1..1)
  if (Math.abs(sx) <= 1 && Math.abs(sz) <= 1) {
    const empty = new Float32Array(0);
    const resp: SectorResponse = {
      type: 'sector_ready',
      key,
      sx,
      sz,
      positions: empty,
      normals: new Float32Array(0),
      colors: new Float32Array(0),
      aabbs: new Float32Array(0),
      buildingCount: 0,
    };
    (self as unknown as Worker).postMessage(resp, [
      resp.positions.buffer,
      resp.normals.buffer,
      resp.colors.buffer,
      resp.aabbs.buffer,
    ]);
    return;
  }

  const buildingCount = 6;
  const vertsPerBox = 30;
  const totalFloats = buildingCount * vertsPerBox * 3;
  const positions = new Float32Array(totalFloats);
  const normals = new Float32Array(totalFloats);
  const colors = new Float32Array(totalFloats);
  const aabbs = new Float32Array(buildingCount * 4);

  const originX = sx * sectorSize;
  const originZ = sz * sectorSize;

  let out = 0;
  for (let b = 0; b < buildingCount; b++) {
    const r1 = hash2(sx, sz, b * 7 + 1);
    const r2 = hash2(sx, sz, b * 7 + 2);
    const r3 = hash2(sx, sz, b * 7 + 3);
    const r4 = hash2(sx, sz, b * 7 + 4);
    const r5 = hash2(sx, sz, b * 7 + 5);

    const bx = originX + (r1 - 0.5) * (sectorSize - 16);
    const bz = originZ + (r2 - 0.5) * (sectorSize - 16);
    const w = 10 + r3 * 12;
    const d = 10 + r4 * 12;
    const h = 14 + r5 * 30;
    const aIdx = b * 4;
    aabbs[aIdx] = bx - w * 0.5;
    aabbs[aIdx + 1] = bx + w * 0.5;
    aabbs[aIdx + 2] = bz - d * 0.5;
    aabbs[aIdx + 3] = bz + d * 0.5;
    const tint = PALETTE[(Math.floor(r1 * 17 + r2 * 13)) % PALETTE.length];

    for (let v = 0; v < vertsPerBox; v++) {
      const vi = v * 3;
      const isRoof = v >= 24;
      positions[out] = bx + BOX_VERTS[vi] * w;
      positions[out + 1] = BOX_VERTS[vi + 1] * h;
      positions[out + 2] = bz + BOX_VERTS[vi + 2] * d;

      normals[out] = BOX_NORMS[vi];
      normals[out + 1] = BOX_NORMS[vi + 1];
      normals[out + 2] = BOX_NORMS[vi + 2];

      const shade = isRoof ? 0.52 : (0.68 + BOX_VERTS[vi + 1] * 0.32);
      colors[out] = tint[0] * shade;
      colors[out + 1] = tint[1] * shade;
      colors[out + 2] = tint[2] * shade;
      out += 3;
    }
  }

  const resp: SectorResponse = {
    type: 'sector_ready',
    key,
    sx,
    sz,
    positions,
    normals,
    colors,
    aabbs,
    buildingCount,
  };
  (self as unknown as Worker).postMessage(
    resp,
    [positions.buffer, normals.buffer, colors.buffer, aabbs.buffer]
  );
};
