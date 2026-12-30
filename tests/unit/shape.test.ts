import { describe, expect, it } from 'vitest';
import { PART_IDS } from '../../engine/parts';
import { buildShape } from '../../engine/shape';
import { lastNormal, lastPoint, outline } from '../../engine/shape/last';
import { cross, dot, sub, type Vec3 } from '../../engine/shape/vec';

const shape = buildShape();

describe.each(PART_IDS)('%s', (id) => {
  const mesh = shape[id];

  it('is made of finite points inside a shoe-sized box', () => {
    expect(mesh.positions.length).toBeGreaterThan(100);
    for (const [x, y, z] of mesh.positions) {
      expect(x).toBeGreaterThan(-1.5);
      expect(x).toBeLessThan(31);
      expect(y).toBeGreaterThan(-0.5);
      expect(y).toBeLessThan(14);
      expect(Math.abs(z)).toBeLessThan(6.5);
    }
  });

  it('only points at vertices it has, with unit normals', () => {
    expect(Math.max(...mesh.triangles)).toBeLessThan(mesh.positions.length);
    for (const n of mesh.normals) expect(dot(n, n)).toBeCloseTo(1, 6);
  });

  it('has normals that agree with the way its faces turn', () => {
    let agreeing = 0;
    for (let t = 0; t < mesh.triangles.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => mesh.triangles[t + k] as number) as [number, number, number];
      const [pa, pb, pc] = [a, b, c].map((i) => mesh.positions[i] as Vec3) as [Vec3, Vec3, Vec3];
      if (dot(cross(sub(pb, pa), sub(pc, pa)), mesh.normals[a] as Vec3) > 0) agreeing++;
    }
    expect(agreeing / (mesh.triangles.length / 3)).toBeGreaterThan(0.93);
  });
});

it('the last faces outwards on every side', () => {
  expect(lastNormal(0, 0.4)[0]).toBeLessThan(-0.8);
  expect(lastNormal(4, 0.4)[2]).toBeGreaterThan(0.8);
  expect(lastNormal(9, 0.2)[0]).toBeGreaterThan(0.5);
  expect(lastNormal(14, 0.4)[2]).toBeLessThan(-0.8);
});

it('the last joins up where it wraps round', () => {
  for (const v of [0, 0.5, 1]) {
    lastPoint(0, v).forEach((value, axis) => expect(value).toBeCloseTo(lastPoint(18, v)[axis] as number, 9));
  }
});

it('pushing the outline outwards makes the sole bigger in every direction', () => {
  expect(outline(0, 1)[0]).toBeLessThan(outline(0)[0]);
  expect(outline(9, 1)[0]).toBeGreaterThan(outline(9)[0]);
  expect(outline(5, 1)[1]).toBeGreaterThan(outline(5)[1]);
  expect(outline(13, 1)[1]).toBeLessThan(outline(13)[1]);
});
