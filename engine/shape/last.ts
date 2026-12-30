import { spline, spline3 } from './spline';
import { add, along, cross, lerp, mix, scale, smoothstep, sub, unit, type Vec3 } from './vec';

/**
 * The last is the solid foot shape a shoe is built around. Here it is a surface with two
 * coordinates:
 *
 *   u goes round the foot, 0 at the back of the heel, 9 at the tip of the toe, 18 back at
 *     the heel. The outer side of a right foot comes first.
 *   v climbs from the sole (0) to the edge of the opening (1).
 *
 * Every upper part is a region of this surface, so parts always fit each other. Units are
 * centimetres, x runs from heel to toe, y is up, z points to the outer side.
 */
export const ROUND = 18;

/** One row per control section: plan outline, opening edge, and how the wall leaves each. */
type Section = readonly [
  outline: readonly [x: number, z: number],
  opening: Vec3,
  rise: readonly [up: number, out: number],
  arrive: Vec3,
];

const OUTER: readonly Section[] = [
  [[0.75, 0], [1.0, 11.0, 0], [3.2, 0.55], [-0.35, -3.0, 0]],
  [[1.7, 2.35], [1.7, 10.7, 1.5], [3.1, 0.5], [-0.25, -2.9, 0.6]],
  [[4.6, 3.05], [4.2, 9.35, 2.75], [2.8, 0.4], [0, -2.5, 0.6]],
  [[8.7, 3.1], [7.6, 8.75, 3.0], [2.7, 0.4], [0, -2.4, 0.75]],
  [[12.8, 3.5], [11.0, 9.75, 2.35], [2.8, 0.45], [0.1, -2.1, 1.6]],
  [[16.8, 4.4], [14.3, 8.75, 1.85], [2.5, 0.5], [0.2, -0.9, 2.2]],
  [[20.6, 4.9], [17.3, 7.55, 1.55], [2.2, 0.5], [0.6, -0.45, 2.3]],
  [[24.2, 4.5], [19.4, 6.75, 1.2], [2.0, 0.5], [2.0, -0.35, 1.9]],
  [[27.2, 2.85], [20.3, 6.42, 0.65], [1.95, 0.5], [3.4, -0.35, 1.0]],
];

const INNER: readonly Section[] = [
  [[28.7, -0.35], [20.5, 6.35, -0.05], [1.9, 0.45], [3.9, -0.35, 0]],
  [[27.9, -2.6], [20.3, 6.42, -0.7], [1.95, 0.45], [3.4, -0.35, -1.0]],
  [[24.9, -4.0], [19.4, 6.75, -1.25], [2.0, 0.45], [2.0, -0.35, -1.9]],
  [[20.9, -4.2], [17.3, 7.55, -1.6], [2.2, 0.4], [0.6, -0.45, -2.2]],
  [[16.8, -3.4], [14.3, 8.75, -1.9], [2.6, 0.45], [0.2, -0.9, -2.0]],
  [[12.6, -2.7], [11.0, 9.75, -2.35], [3.0, 0.5], [0.1, -2.1, -1.4]],
  [[8.6, -2.65], [7.6, 8.9, -2.9], [2.8, 0.4], [0, -2.4, -0.7]],
  [[4.6, -2.85], [4.2, 9.5, -2.65], [2.8, 0.4], [0, -2.5, -0.6]],
  [[1.7, -2.25], [1.7, 10.7, -1.45], [3.1, 0.5], [-0.25, -2.9, -0.6]],
];

const SECTIONS = [...OUTER, ...INNER];

const outlineX = spline(SECTIONS.map((s) => s[0][0]), true);
const outlineZ = spline(SECTIONS.map((s) => s[0][1]), true);
const openingEdge = spline3(SECTIONS.map((s) => s[1]), true);
const riseUp = spline(SECTIONS.map((s) => s[2][0]), true);
const riseOut = spline(SECTIONS.map((s) => s[2][1]), true);
const arrival = spline3(SECTIONS.map((s) => s[3]), true);

/** Height of the ground side of the sole: flat in the middle, lifted at toe and heel. */
export function groundAt(x: number): number {
  const toe = Math.max(0, x - 18.5) / 11;
  const heel = Math.max(0, 4 - x) / 4;
  return 1.75 * toe * toe + 0.45 * heel * heel;
}

/** Height where the upper meets the midsole. */
export function soleTopAt(x: number): number {
  return groundAt(x) + lerp(3.45, 2.1, smoothstep(3, 22, x));
}

/** The sole outline in plan, pushed outwards by `offset`. */
export function outline(u: number, offset = 0): readonly [x: number, z: number] {
  const h = 1e-3;
  const dx = outlineX(u + h) - outlineX(u - h);
  const dz = outlineZ(u + h) - outlineZ(u - h);
  const length = Math.sqrt(dx * dx + dz * dz);
  return [outlineX(u) - (dz / length) * offset, outlineZ(u) + (dx / length) * offset];
}

export function lastPoint(u: number, v: number): Vec3 {
  const [x, z] = outline(u);
  const [outX, outZ] = outline(u, 1);
  const out: Vec3 = [outX - x, 0, outZ - z];
  const foot: Vec3 = [x, soleTopAt(x) - 0.5, z];
  const top = openingEdge(u);
  const lowerHandle = add(along(foot, out, riseOut(u)), [0, riseUp(u), 0]);
  const upperHandle = add(top, arrival(u));
  const a = mix(mix(foot, lowerHandle, v), mix(lowerHandle, upperHandle, v), v);
  const b = mix(mix(lowerHandle, upperHandle, v), mix(upperHandle, top, v), v);
  return mix(a, b, v);
}

export function lastNormal(u: number, v: number): Vec3 {
  const h = 2e-3;
  const du = sub(lastPoint(u + h, v), lastPoint(u - h, v));
  const dv = sub(lastPoint(u, Math.min(1, v + h)), lastPoint(u, Math.max(0, v - h)));
  return unit(cross(du, dv));
}

/** A point standing `height` above the surface of the last. */
export function onLast(u: number, v: number, height: number): Vec3 {
  return add(lastPoint(u, v), scale(lastNormal(u, v), height));
}
