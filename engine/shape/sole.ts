import { groundAt, outline, ROUND, soleTopAt } from './last';
import { grid, merge, type Mesh } from './mesh';
import { lerp, smoothstep, type Vec3 } from './vec';

const COLUMNS = 144;
const OUTSOLE = 0.55;

/** The outsole climbs over the toe as a bumper. */
function outsoleTop(x: number): number {
  return groundAt(x) + OUTSOLE + 0.95 * smoothstep(25.2, 28.8, x);
}

/** The carved line round the midsole: low at the toe, climbing to the heel. */
function grooveAt(x: number): number {
  return lerp(0.66, 0.36, smoothstep(1, 23, x));
}

/** Rows of the side wall: [height, offset]. Heights below 1 stop at the groove, above 1 at the rim. */
const WALL: readonly (readonly [height: number, offset: number])[] = [
  [0, 0.4],
  [0.08, 0.5],
  [0.3, 0.62],
  [0.6, 0.66],
  [0.84, 0.6],
  [0.93, 0.5],
  [1.0, 0.3],
  [1.05, 0.3],
  [1.1, 0.44],
  [1.17, 0.52],
  [1.4, 0.56],
  [1.65, 0.55],
  [1.86, 0.5],
  [1.95, 0.42],
  [2.0, 0.28],
  [2.0, 0.02],
  [1.86, -0.35],
];

export function midsole(): Mesh {
  const point = (i: number, j: number): Vec3 => {
    const u = (i / COLUMNS) * ROUND;
    const [x] = outline(u);
    const [height, offset] = WALL[j] as readonly [number, number];
    const line = grooveAt(x);
    const t = height <= 1 ? height * line : lerp(line, 1, height - 1);
    const flare = offset > 0.25 ? 0.34 * smoothstep(8, 0, x) * (1 - t) : 0;
    const [px, pz] = outline(u, offset + flare);
    return [px, lerp(groundAt(x) + OUTSOLE * 0.6, soleTopAt(x) + 0.12, t), pz];
  };
  const side = grid(COLUMNS, WALL.length, point, {
    wrap: true,
    shade: (_, j) => (j === 6 || j === 7 ? 0.72 : 1),
  });
  const ring = (j: number): Vec3[] => Array.from({ length: COLUMNS }, (_, i) => point(i, j));
  return merge(
    side,
    strip(ring(WALL.length - 1), soleTopAt, -0.25, [0, 1, 0]),
    strip(ring(0), (x) => groundAt(x) + OUTSOLE * 0.6, 0, [0, -1, 0]),
  );
}

/** Closes a ring whose height follows `heightAt`, so a curved sole stays curved. */
function strip(ring: readonly Vec3[], heightAt: (x: number) => number, lift: number, facing: Vec3): Mesh {
  const towardsMiddle = (k: number): Vec3[] =>
    ring.map(([x, y, z]): Vec3 => {
      const px = lerp(x, 14, 0.02 * k);
      return [px, k === 0 ? y : heightAt(px) + lift, z * (1 - k / 2)];
    });
  const rows = [towardsMiddle(0), towardsMiddle(1), towardsMiddle(2)];
  const band = grid(ring.length, rows.length, (i, j) => (rows[j] as Vec3[])[i] as Vec3, {
    wrap: true,
    flip: facing[1] < 0,
  });
  return { ...band, normals: band.normals.map(() => facing) };
}

export function outsole(): Mesh {
  const rows: readonly (readonly [height: number, offset: number])[] = [
    [0, 0.02],
    [0.06, 0.22],
    [0.2, 0.36],
    [0.45, 0.52],
    [0.8, 0.56],
    [0.96, 0.52],
    [1, 0.4],
    [0.96, 0.1],
  ];
  const point = (i: number, j: number): Vec3 => {
    const u = (i / COLUMNS) * ROUND;
    const [x] = outline(u);
    const [t, offset] = rows[j] as readonly [number, number];
    const bumper = 0.3 * smoothstep(22.5, 25.5, x);
    const flare = 0.32 * smoothstep(7, 0, x);
    const [px, pz] = outline(u, offset + (offset > 0.05 ? bumper + flare : 0));
    return [px, lerp(groundAt(x), outsoleTop(x), t), pz];
  };
  const side = grid(COLUMNS, rows.length, point, { wrap: true });
  const ring = Array.from({ length: COLUMNS }, (_, i) => point(i, 0));
  return merge(side, strip(ring, groundAt, 0, [0, -1, 0]), ...tread());
}

/** Zigzag bars under the sole. Each one stops short of the outline. */
function tread(): Mesh[] {
  const bars: Mesh[] = [];
  for (let x = 1.9; x < 28; x += 1.15) {
    const [low, high] = widthAt(x);
    const [from, to] = [low + 0.45, high - 0.45];
    if (to - from < 1.2) continue;
    const steps = Math.max(5, Math.round((to - from) / 0.45));
    bars.push(
      grid(steps + 1, 6, (i, j) => {
        const z = lerp(from, to, i / steps);
        const zig = i % 2 === 0 ? 0.2 : -0.2;
        const [dx, dy] = ([[-0.3, 0], [-0.24, 0.24], [-0.1, 0.27], [0.1, 0.27], [0.24, 0.24], [0.3, 0]] as const)[
          j
        ] as readonly [number, number];
        const end = i === 0 || i === steps ? 0 : 1;
        const px = x + zig + dx;
        return [px, groundAt(px) + 0.03 - dy * end, z];
      }, { flip: true }),
    );
  }
  return bars;
}

function widthAt(x: number): readonly [low: number, high: number] {
  let [low, high] = [0, 0];
  for (let i = 0; i < 360; i++) {
    const [px, pz] = outline((i / 360) * ROUND);
    if (Math.abs(px - x) > 0.4) continue;
    low = Math.min(low, pz);
    high = Math.max(high, pz);
  }
  return [low, high];
}

