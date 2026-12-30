import { afterEach, describe, expect, it, vi } from 'vitest';
import { validateBytes } from 'gltf-validator';
import { hexToLinear } from '../../engine/color';
import { buildGlb, fingerprint } from '../../engine/glb';
import { DEFAULT_COLORS, PART_IDS } from '../../engine/parts';

interface Gltf {
  nodes: { name: string; mesh: number }[];
  meshes: { primitives: { material: number }[] }[];
  materials: { name: string; pbrMetallicRoughness: { baseColorFactor: number[] } }[];
}

function readJson(glb: Uint8Array): Gltf {
  const length = new DataView(glb.buffer, glb.byteOffset).getUint32(12, true);
  return JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + length))) as Gltf;
}

afterEach(() => vi.restoreAllMocks());

describe('buildGlb', () => {
  it('passes the Khronos glTF validator with no errors and no warnings', async () => {
    const report = await validateBytes(buildGlb(DEFAULT_COLORS));
    expect(report.issues.messages.filter((message) => message.severity < 2)).toEqual([]);
  });

  it('gives each part its own node, and that node the colour that was asked for', () => {
    // Nine different colours, so a swapped pair cannot go unnoticed.
    const colors = Object.fromEntries(PART_IDS.map((id, i) => [id, `#${(i + 1).toString(16)}0${9 - i}0c${i}`])) as typeof DEFAULT_COLORS;
    const gltf = readJson(buildGlb(colors));
    expect(gltf.nodes.slice(0, 9).map((node) => node.name)).toEqual(PART_IDS);
    for (const node of gltf.nodes.slice(0, 9)) {
      const material = gltf.materials[gltf.meshes[node.mesh]?.primitives[0]?.material ?? -1];
      expect(material?.pbrMetallicRoughness.baseColorFactor).toEqual([
        ...hexToLinear(colors[node.name as keyof typeof colors]),
        1,
      ]);
    }
  });

  it('stays small enough to download on a phone', () => {
    expect(buildGlb(DEFAULT_COLORS).byteLength).toBeLessThan(900_000);
  });
});

describe('fingerprint', () => {
  it('repeats for the same colours and changes when one channel moves by one', async () => {
    const base = await fingerprint(buildGlb(DEFAULT_COLORS));
    expect(await fingerprint(buildGlb({ ...DEFAULT_COLORS }))).toBe(base);
    expect(await fingerprint(buildGlb({ ...DEFAULT_COLORS, laces: '#fbfaf7' }))).not.toBe(base);
  });

  it('survives a JavaScript engine whose trigonometry differs in the last bit', async () => {
    const base = await fingerprint(buildGlb(DEFAULT_COLORS));
    for (const name of ['sin', 'cos'] as const) {
      const exact = Math[name];
      vi.spyOn(Math, name).mockImplementation((x) => exact(x) * (1 + Number.EPSILON));
    }
    vi.resetModules();
    const other = await import('../../engine/glb');
    expect(Math.sin).toHaveBeenCalled();
    expect(await other.fingerprint(other.buildGlb(DEFAULT_COLORS))).toBe(base);
  });
});
