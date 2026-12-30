import type { Vec3 } from './vec';

/**
 * Cubic spline through evenly spaced knots. `t` counts knots, so `spline(2)` is exactly
 * the third value. Curvature is continuous, which is what keeps highlights on the shoe
 * from breaking at the control points.
 */
export function spline(values: readonly number[], closed: boolean): (t: number) => number {
  const n = values.length;
  const at = (i: number): number => values[closed ? ((i % n) + n) % n : i] as number;
  const bend = new Array<number>(n).fill(0);
  const bendAt = (i: number): number => bend[closed ? ((i % n) + n) % n : i] as number;

  // Second derivatives solve M[i-1] + 4 M[i] + M[i+1] = 6 (y[i-1] - 2 y[i] + y[i+1]).
  // The 4 dominates, so plain Gauss-Seidel gains more than one digit per pass.
  for (let pass = 0; pass < 40; pass++) {
    for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) {
      bend[i] = (6 * (at(i - 1) - 2 * at(i) + at(i + 1)) - bendAt(i - 1) - bendAt(i + 1)) / 4;
    }
  }

  return (t) => {
    const i = closed ? Math.floor(t) : Math.min(n - 2, Math.max(0, Math.floor(t)));
    const b = t - i;
    const a = 1 - b;
    return (
      a * at(i) + b * at(i + 1) + ((a * a * a - a) * bendAt(i) + (b * b * b - b) * bendAt(i + 1)) / 6
    );
  };
}

export function spline3(points: readonly Vec3[], closed: boolean): (t: number) => Vec3 {
  const x = spline(points.map((p) => p[0]), closed);
  const y = spline(points.map((p) => p[1]), closed);
  const z = spline(points.map((p) => p[2]), closed);
  return (t) => [x(t), y(t), z(t)];
}
