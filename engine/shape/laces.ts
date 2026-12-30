import { onLast, ROUND } from './last';
import { merge, sweep, type Mesh, type SweepStep } from './mesh';
import { spline3 } from './spline';
import { tongueSurface } from './upper';
import { lerp, sub, type Vec3 } from './vec';

/** Where the eyelets sit along the throat, from the ankle down to the toe. */
const EYELETS = [4.25, 4.85, 5.45, 6.05, 6.7, 7.35];

export function laces(): Mesh {
  return merge(...EYELETS.map(bar), ...bow());
}

/** One straight run of lace, eyelet to eyelet, arched over the tongue. */
function bar(u: number): Mesh {
  const outer = onLast(u, 0.9, 0.24);
  const inner = onLast(ROUND - u, 0.9, 0.24);
  const middle = tongueSurface((outer[0] + inner[0]) / 2);
  const over = Math.max(middle[1] + 0.5, (outer[1] + inner[1]) / 2 + 0.22);
  const path = spline3(
    [
      onLast(u, 0.84, 0.02),
      outer,
      [middle[0], over, 0],
      inner,
      onLast(ROUND - u, 0.84, 0.02),
    ],
    false,
  );
  const [ahead, behind] = [onLast(u + 0.2, 0.95, 0.2), onLast(u - 0.2, 0.95, 0.2)];
  const side = sub(ahead, behind);
  return ribbon(path, 4, 26, () => [side[0], side[1], 0]);
}

/** Two loops, two loose ends and the knot that holds them. */
function bow(): Mesh[] {
  const top = tongueSurface(11.6);
  const knot: Vec3 = [top[0] + 0.35, top[1] + 0.62, 0];
  const from = (x: number, y: number, z: number): Vec3 => [knot[0] + x, knot[1] + y, knot[2] + z];
  const pieces: Mesh[] = [];
  for (const way of [1, -1]) {
    const loop = spline3(
      [
        from(0, 0, 0),
        from(0.3, 0.5, 1.3 * way),
        from(0.7, 0.05, 2.9 * way),
        from(1.6, -0.95, 3.75 * way),
        from(2.1, -0.75, 2.9 * way),
        from(1.2, 0.0, 1.3 * way),
        from(0.1, 0.05, 0),
      ],
      false,
    );
    pieces.push(ribbon(loop, 6, 40, () => [0.75, 0.65, 0]));
    const end = spline3(
      [
        from(0, 0, 0),
        from(1.0, 0.25, 0.9 * way),
        from(2.5, -0.6, 1.75 * way),
        from(3.9, -1.5, 2.55 * way),
        from(4.9, -2.45, 3.2 * way),
      ],
      false,
    );
    pieces.push(ribbon(end, 4, 26, () => [0.35, 0.5, -0.8 * way]));
  }
  pieces.push(ribbon(spline3([from(-0.5, -0.12, 0), from(0.1, 0.22, 0), from(0.75, -0.2, 0)], false), 2, 12, () => [0, 0, 1], 1.5));
  return pieces;
}

function ribbon(path: (t: number) => Vec3, length: number, steps: number, side: () => Vec3, bulk = 1): Mesh {
  const line: SweepStep[] = Array.from({ length: steps }, (_, i) => {
    const t = i / (steps - 1);
    const end = Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 24));
    return {
      at: path(lerp(0, length, t)),
      side: side(),
      width: 0.36 * bulk * lerp(0.6, 1, end),
      height: 0.13 * bulk * end,
    };
  });
  return sweep(line, 10);
}
