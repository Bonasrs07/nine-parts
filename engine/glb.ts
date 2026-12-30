import { materialsFor } from './materials';
import { PART_IDS, type Colors } from './parts';
import { buildShape } from './shape';
import type { Mesh } from './shape/mesh';

const FLOAT = 5126;
const UNSIGNED_BYTE = 5121;
const UNSIGNED_SHORT = 5123;
const VERTEX_BUFFER = 34962;
const INDEX_BUFFER = 34963;

interface Accessor {
  bufferView: number;
  componentType: number;
  count: number;
  type: 'SCALAR' | 'VEC3' | 'VEC4';
  normalized?: true;
  min?: number[];
  max?: number[];
}

interface Geometry {
  readonly binary: Uint8Array;
  readonly bufferViews: readonly object[];
  readonly accessors: readonly Accessor[];
}

// Colours never touch the vertices, so the heavy half of the file is made once.
const GEOMETRY = packGeometry();

/** The finished sneaker as a binary glTF 2.0 file. Same colours in, same bytes out. */
export function buildGlb(colors: Colors): Uint8Array<ArrayBuffer> {
  const materials = materialsFor(colors);
  const json = JSON.stringify({
    asset: { version: '2.0', generator: 'nine-parts' },
    scene: 0,
    scenes: [{ nodes: [PART_IDS.length] }],
    nodes: [
      ...PART_IDS.map((name, mesh) => ({ name, mesh })),
      { name: 'sneaker', children: PART_IDS.map((_, node) => node) },
    ],
    meshes: PART_IDS.map((name, i) => ({
      name,
      primitives: [
        {
          attributes: { POSITION: i * 4, NORMAL: i * 4 + 1, COLOR_0: i * 4 + 2 },
          indices: i * 4 + 3,
          material: i,
        },
      ],
    })),
    materials: materials.map(({ part, baseColor, roughness }) => ({
      name: part,
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorFactor: [...baseColor, 1],
        metallicFactor: 0,
        roughnessFactor: roughness,
      },
    })),
    accessors: GEOMETRY.accessors,
    bufferViews: GEOMETRY.bufferViews,
    buffers: [{ byteLength: GEOMETRY.binary.byteLength }],
  });
  return container(new TextEncoder().encode(json), GEOMETRY.binary);
}

/** SHA-256 of a file, in hex. Two equal fingerprints mean two identical shoes. */
export async function fingerprint(file: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', file));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function packGeometry(): Geometry {
  const shape = buildShape();
  const chunks: Uint8Array[] = [];
  const bufferViews: object[] = [];
  const accessors: Accessor[] = [];
  let offset = 0;

  const store = (data: Float32Array | Uint16Array | Uint8Array, target: number, accessor: Omit<Accessor, 'bufferView'>): void => {
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    const padded = new Uint8Array(align(bytes.byteLength));
    padded.set(bytes);
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.byteLength, target });
    accessors.push({ bufferView: accessors.length, ...accessor });
    chunks.push(padded);
    offset += padded.byteLength;
  };

  for (const id of PART_IDS) {
    const mesh = shape[id];
    const count = mesh.positions.length;
    if (count > 65535) throw new Error(`${id} has too many vertices for 16-bit indices`);
    // glTF measures in metres, the last is drawn in centimetres.
    const positions = quantised(mesh.positions, 0.01, 1e6);
    store(positions, VERTEX_BUFFER, { componentType: FLOAT, count, type: 'VEC3', ...bounds(positions) });
    store(quantised(mesh.normals, 1, 1e4), VERTEX_BUFFER, { componentType: FLOAT, count, type: 'VEC3' });
    store(shades(mesh), VERTEX_BUFFER, { componentType: UNSIGNED_BYTE, normalized: true, count, type: 'VEC4' });
    store(new Uint16Array(mesh.triangles), INDEX_BUFFER, {
      componentType: UNSIGNED_SHORT,
      count: mesh.triangles.length,
      type: 'SCALAR',
    });
  }

  const binary = new Uint8Array(offset);
  let at = 0;
  for (const chunk of chunks) {
    binary.set(chunk, at);
    at += chunk.byteLength;
  }
  return { binary, bufferViews, accessors };
}

/**
 * Rounds to a fixed step (a micrometre, for positions) before storing. `Math.sin` is
 * allowed to differ in its last bit between browsers and the server, and without this a
 * single such bit would change the fingerprint of an identical shoe.
 */
function quantised(vectors: readonly (readonly number[])[], unit: number, steps: number): Float32Array {
  const out = new Float32Array(vectors.length * 3);
  let at = 0;
  for (const vector of vectors) {
    // Adding 0 turns -0, which has a different bit pattern, into 0.
    for (const value of vector) out[at++] = Math.round(value * unit * steps) / steps + 0;
  }
  return out;
}

function shades(mesh: Mesh): Uint8Array {
  const out = new Uint8Array(mesh.shades.length * 4).fill(255);
  mesh.shades.forEach((shade, i) => out.fill(Math.round(shade * 255), i * 4, i * 4 + 3));
  return out;
}

function bounds(positions: Float32Array): { min: number[]; max: number[] } {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  positions.forEach((value, i) => {
    min[i % 3] = Math.min(min[i % 3] as number, value);
    max[i % 3] = Math.max(max[i % 3] as number, value);
  });
  return { min, max };
}

function align(length: number): number {
  return Math.ceil(length / 4) * 4;
}

/** GLB: a 12-byte header, then the JSON padded with spaces, then the binary. */
function container(json: Uint8Array, binary: Uint8Array): Uint8Array<ArrayBuffer> {
  const jsonLength = align(json.byteLength);
  const total = 12 + 8 + jsonLength + 8 + binary.byteLength;
  const file = new Uint8Array(total);
  const view = new DataView(file.buffer);
  view.setUint32(0, 0x46546c67, true); // "glTF"
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, 0x4e4f534a, true); // "JSON"
  file.fill(0x20, 20, 20 + jsonLength);
  file.set(json, 20);
  const start = 20 + jsonLength;
  view.setUint32(start, binary.byteLength, true);
  view.setUint32(start + 4, 0x004e4942, true); // "BIN"
  file.set(binary, start + 8);
  return file;
}
