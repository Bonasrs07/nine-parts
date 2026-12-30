import { lastNormal, lastPoint, onLast, outline, ROUND, soleTopAt } from './last';
import { cap, grid, merge, sweep, type Mesh, type SweepStep } from './mesh';
import { spline3 } from './spline';
import { add, clamp, cross, dot, lerp, mix, scale, smoothstep, sub, unit, type Vec3 } from './vec';

const TOE = ROUND / 2;

/** The base layer. Everything else is stitched on top of it. */
export function upperShell(): Mesh {
  const [columns, rows] = [144, 22];
  const shell = grid(columns, rows, (i, j) => lastPoint((i / columns) * ROUND, j / (rows - 1)), { wrap: true });
  return merge(shell, ...perforations());
}

/** Air holes over the toes: dark dots that sit a hair above the surface. */
function perforations(): Mesh[] {
  const holes: Mesh[] = [];
  for (const [row, count] of [[0.8, 5], [0.735, 7], [0.67, 8], [0.605, 9]] as const) {
    for (let k = 0; k < count; k++) {
      const u = TOE + (k - (count - 1) / 2) * 0.36;
      const centre = onLast(u, row, 0.012);
      const up = lastNormal(u, row);
      const right = unit(cross(up, [0, 0, 1]));
      const front = cross(right, up);
      const ring = Array.from({ length: 10 }, (_, i): Vec3 => {
        const angle = (i / 10) * 2 * Math.PI;
        return add(centre, add(scale(right, Math.cos(angle) * 0.1), scale(front, Math.sin(angle) * 0.1)));
      });
      const hole = cap(ring, centre, up);
      holes.push({ ...hole, shades: hole.shades.map(() => 0.12) });
    }
  }
  return holes;
}

/**
 * A panel laid over the last. `region` maps the unit square to (u, v); the panel rises to
 * `thickness` with a rolled edge, and its rim dips under the surface so no gap shows.
 */
function panel(
  columns: number,
  rows: number,
  thickness: number,
  region: (s: number, t: number) => readonly [u: number, v: number],
): Mesh {
  const s = rolledSteps(columns);
  const t = rolledSteps(rows);
  return grid(s.length, t.length, (i, j) => {
    const [across, liftAcross] = s[i] as RolledStep;
    const [up, liftUp] = t[j] as RolledStep;
    const [u, v] = region(across, up);
    const lift = Math.min(liftAcross, liftUp);
    return onLast(u, clamp(v, 0, 1), lift * thickness);
  });
}

/**
 * A row of raised stitches along a path on the last. They take the panel's colour, a
 * little darker, so a stitch never needs a colour of its own.
 */
function stitches(height: number, path: (t: number) => readonly [u: number, v: number]): Mesh {
  const out: Mesh = { positions: [], normals: [], shades: [], triangles: [] };
  const [length, gap, width, rise] = [0.26, 0.15, 0.045, 0.05];
  const samples = 400;
  const points = Array.from({ length: samples + 1 }, (_, i) => path(i / samples));
  let travelled = 0;
  let next = gap;
  let from: readonly [number, number] | null = null;
  for (let i = 1; i <= samples; i++) {
    const [here, before] = [points[i], points[i - 1]] as [readonly [number, number], readonly [number, number]];
    const step = sub(lastPoint(...here), lastPoint(...before));
    travelled += Math.sqrt(dot(step, step));
    if (travelled < next) continue;
    if (from === null) {
      from = here;
      next += length;
      continue;
    }
    const [a, b] = [onLast(...from, height), onLast(...here, height)];
    const up = lastNormal(...here);
    const side = scale(unit(cross(up, sub(b, a))), width);
    const first = out.positions.length;
    const [ridgeA, ridgeB] = [add(mix(a, b, 0.2), scale(up, rise)), add(mix(a, b, 0.8), scale(up, rise))];
    out.positions.push(add(a, side), sub(a, side), sub(b, side), add(b, side), ridgeA, ridgeB);
    for (let k = 0; k < 6; k++) {
      out.normals.push(k < 4 ? unit(add(up, scale(side, k === 0 || k === 3 ? 14 : -14))) : up);
      out.shades.push(0.7);
    }
    for (const corner of [0, 4, 5, 0, 5, 3, 1, 2, 5, 1, 5, 4, 0, 1, 4, 2, 3, 5]) out.triangles.push(first + corner);
    from = null;
    next += gap;
  }
  return out;
}

type RolledStep = readonly [position: number, lift: number];

function rolledSteps(count: number): RolledStep[] {
  const roll = 0.35 / count;
  const inner: RolledStep[] = Array.from({ length: count + 1 }, (_, i) => [lerp(roll, 1 - roll, i / count), 1]);
  return [[0, -0.5], [0, 0.45], [roll * 0.3, 0.82], ...inner, [1 - roll * 0.3, 0.82], [1, 0.45], [1, -0.5]];
}

/** Wraps the toe, tallest at the tip, and thins out towards the middle of the foot. */
export function toeGuard(): Mesh {
  const thickness = 0.16;
  const top = (u: number): number => lerp(0.46, 0.13, smoothstep(0.12, 1, Math.abs(u - TOE) / 3.45));
  return merge(
    panel(56, 9, thickness, (s, t) => {
      const u = lerp(5.55, 12.45, s);
      return [u, t * top(u)];
    }),
    stitches(thickness, (t) => {
      const u = lerp(5.9, 12.1, t);
      return [u, top(u) - 0.03];
    }),
  );
}

export function heelCounter(): Mesh {
  const thickness = 0.17;
  // The front edges lean back as they climb.
  const region = (s: number, t: number): readonly [number, number] => {
    const u = lerp(-1, 1, s) * lerp(3.05, 1.35, t * t * 0.55 + t * 0.45);
    return [u, t * lerp(0.86, 0.4, smoothstep(0.05, 0.95, Math.abs(u) / 3.05))];
  };
  return merge(
    panel(44, 13, thickness, region),
    stitches(thickness, (t) => {
      // Up one edge, over the top, down the other.
      const [s, height] = t < 0.25 ? [0.045, t * 4] : t > 0.75 ? [0.955, (1 - t) * 4] : [lerp(0.045, 0.955, (t - 0.25) * 2), 1];
      const [u, v] = region(s, lerp(0.15, 0.955, height));
      return [u + ROUND, v];
    }),
  );
}

/** A broad strap over the middle of the foot, once on each side. */
export function saddle(): Mesh {
  const thickness = 0.13;
  const side = (from: number, to: number, lean: number): Mesh => {
    const region = (s: number, t: number): readonly [number, number] => {
      const centre = lerp((from + to) / 2, (from + to) / 2 + lean, t);
      return [centre + (s - 0.5) * (to - from) * lerp(1, 0.62, t), t * 0.93];
    };
    return merge(
      panel(12, 16, thickness, region),
      ...[0.06, 0.1, 0.9, 0.94].map((s) => stitches(thickness, (t) => region(s, lerp(0.12, 0.84, t)))),
    );
  };
  return merge(side(4.05, 5.65, 0.3), side(18 - 5.65, 18 - 4.05, -0.3));
}

const EYESTAY_START = 3.75;

/** The reinforced edge the laces pass through, one piece around the throat. */
export function eyestay(): Mesh {
  const thickness = 0.2;
  const edge = (u: number): number =>
    lerp(0.87, 0.74, smoothstep(0, 0.55, Math.abs(u - TOE) / (TOE - EYESTAY_START)));
  return merge(
    panel(72, 5, thickness, (s, t) => {
      const u = lerp(EYESTAY_START, ROUND - EYESTAY_START, s);
      return [u, lerp(edge(u), 1, t)];
    }),
    stitches(thickness, (t) => {
      const u = lerp(EYESTAY_START + 0.14, ROUND - EYESTAY_START - 0.14, t);
      return [u, edge(u) + 0.03];
    }),
  );
}

/** Tongue, padded collar, inner wall and footbed: everything soft, in one colour. */
export function lining(): Mesh {
  return merge(tongue(), collar(), innerWall(), footbed());
}

const tongueLine = spline3(
  [
    [21.2, 5.35, 0],
    [18.6, 6.75, 0],
    [15.6, 8.1, 0],
    [12.9, 9.5, 0],
    [11.0, 11.0, 0],
    [9.9, 12.5, 0],
  ],
  false,
);

/** Top of the tongue's cross section at a point along it, where the laces rest. */
export function tongueSurface(x: number): Vec3 {
  let [low, high] = [0, 5];
  for (let step = 0; step < 24; step++) {
    const middle = (low + high) / 2;
    if (tongueLine(middle)[0] > x) low = middle;
    else high = middle;
  }
  return tongueLine(low);
}

function tongue(): Mesh {
  const steps = 40;
  const across = 20;
  const thickness = 0.28;
  return grid(across * 2, steps, (i, j) => {
    // Rows crowd towards the free end, where the outline curves.
    const t = 1 - (1 - j / (steps - 1)) ** 1.7;
    const centre = tongueLine(t * 5);
    const ahead = tongueLine(Math.min(5, t * 5 + 0.01));
    const behind = tongueLine(Math.max(0, t * 5 - 0.01));
    const run = Math.sqrt((ahead[0] - behind[0]) ** 2 + (ahead[1] - behind[1]) ** 2);
    const [upX, upY] = [(ahead[1] - behind[1]) / run, -(ahead[0] - behind[0]) / run];
    // Rounded corners at the free end, and both ends pinched shut.
    const corner = Math.sqrt(1 - Math.max(0, (t - 0.84) / 0.16) ** 3 * 0.8);
    const half = lerp(1.35, 2.5, smoothstep(0, 0.75, t)) * corner;
    const angle = (i / (across * 2)) * 2 * Math.PI;
    const z = Math.cos(angle) * half;
    const pinch = Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.93) / 0.07) ** 2)) * smoothstep(0, 0.04, t);
    const padding = thickness * lerp(1, 1.7, smoothstep(0.7, 0.92, t)) * pinch;
    const drop = 0.13 * z * z + Math.sin(angle) * -padding;
    return [centre[0] - upX * drop, centre[1] - upY * drop, z];
  }, { wrap: true, flip: true });
}

function collar(): Mesh {
  const reach = 4.0;
  const steps: SweepStep[] = Array.from({ length: 48 }, (_, i) => {
    const s = lerp(-1, 1, i / 47);
    const fade = Math.sqrt(Math.max(0, 1 - s ** 10));
    const at = onLast(s * reach + ROUND, 1, -0.22);
    const outward = onLast(s * reach + ROUND, 1, 0.78);
    return {
      at: [at[0], at[1] - 0.06, at[2]],
      side: [outward[0] - at[0], outward[1] - at[1], outward[2] - at[2]],
      width: 0.36 * fade,
      height: 0.42 * fade,
    };
  });
  return sweep(steps, 14);
}

function innerWall(): Mesh {
  const [columns, rows] = [96, 14];
  return grid(
    columns,
    rows,
    (i, j) => {
      const v = lerp(0.05, 1, j / (rows - 1));
      return onLast((i / columns) * ROUND, v, -0.3 * smoothstep(1, 0.93, v) - 0.02);
    },
    { wrap: true, flip: true, shade: (_, j) => lerp(0.3, 1, smoothstep(0, 1, j / (rows - 1))) },
  );
}

function footbed(): Mesh {
  const ring = Array.from({ length: 72 }, (_, i): Vec3 => {
    const [x, z] = outline((i / 72) * ROUND, -0.12);
    return [x, soleTopAt(x) + 0.35, z];
  });
  const flat = cap(ring, [13, soleTopAt(13) + 0.35, 0.2], [0, 1, 0]);
  return { ...flat, shades: flat.shades.map(() => 0.42) };
}
