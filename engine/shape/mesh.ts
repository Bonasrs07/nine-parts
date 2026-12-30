import { add, cross, dot, scale, sub, unit, type Vec3 } from './vec';

/** Triangles in centimetres. `shade` is baked ambient occlusion, 1 is fully lit. */
export interface Mesh {
  readonly positions: Vec3[];
  readonly normals: Vec3[];
  readonly shades: number[];
  readonly triangles: number[];
}

export function merge(...meshes: readonly Mesh[]): Mesh {
  const out: Mesh = { positions: [], normals: [], shades: [], triangles: [] };
  for (const mesh of meshes) {
    const offset = out.positions.length;
    for (const p of mesh.positions) out.positions.push(p);
    for (const n of mesh.normals) out.normals.push(n);
    for (const s of mesh.shades) out.shades.push(s);
    for (const index of mesh.triangles) out.triangles.push(index + offset);
  }
  return out;
}

interface GridOptions {
  /** The last column joins the first one, as in a tube. */
  readonly wrap?: boolean;
  /** Turns the surface inside out. */
  readonly flip?: boolean;
  readonly shade?: (i: number, j: number) => number;
}

/**
 * A surface sampled on a grid. The outside is the side where walking along `i` and then
 * turning left leads along `j`. Normals average the faces around each vertex.
 */
export function grid(
  columns: number,
  rows: number,
  point: (i: number, j: number) => Vec3,
  { wrap = false, flip = false, shade = () => 1 }: GridOptions = {},
): Mesh {
  const positions: Vec3[] = [];
  const shades: number[] = [];
  for (let i = 0; i < columns; i++) {
    for (let j = 0; j < rows; j++) {
      positions.push(point(i, j));
      shades.push(shade(i, j));
    }
  }

  const triangles: number[] = [];
  const index = (i: number, j: number): number => (i % columns) * rows + j;
  for (let i = 0; i < (wrap ? columns : columns - 1); i++) {
    for (let j = 0; j < rows - 1; j++) {
      const [a, b, c, d] = [index(i, j), index(i + 1, j), index(i + 1, j + 1), index(i, j + 1)];
      if (flip) triangles.push(a, c, b, a, d, c);
      else triangles.push(a, b, c, a, c, d);
    }
  }
  return dropEmptyTriangles({ positions, normals: smoothNormals(positions, triangles), shades, triangles });
}

/** Closes a ring of points with a fan around its centre. */
export function cap(ring: readonly Vec3[], centre: Vec3, facing: Vec3): Mesh {
  const triangles: number[] = [];
  for (let i = 0; i < ring.length; i++) triangles.push(ring.length, i, (i + 1) % ring.length);
  const [a, b] = [ring[0] as Vec3, ring[1] as Vec3];
  const face = cross(sub(a, centre), sub(b, centre));
  if (dot(face, facing) < 0) triangles.reverse();
  const positions = [...ring, centre];
  return { positions, normals: positions.map(() => facing), shades: positions.map(() => 1), triangles };
}

export interface SweepStep {
  readonly at: Vec3;
  /** Direction of the section's width. */
  readonly side: Vec3;
  readonly width: number;
  readonly height: number;
}

/** Drags a rounded, flattened section along a path. Used for laces, tongue and collar. */
export function sweep(steps: readonly SweepStep[], around: number, closed = false): Mesh {
  const last = steps.length - 1;
  return grid(
    around,
    closed ? steps.length + 1 : steps.length,
    (i, j) => {
      const step = steps[j % steps.length] as SweepStep;
      const before = steps[closed ? (j + last) % steps.length : Math.max(0, j - 1)] as SweepStep;
      const after = steps[closed ? (j + 1) % steps.length : Math.min(last, j + 1)] as SweepStep;
      const forward = unit(sub(after.at, before.at));
      const up = unit(cross(step.side, forward));
      const side = cross(forward, up);
      const angle = (i / around) * 2 * Math.PI;
      const a = soften(Math.cos(angle)) * step.width;
      const b = soften(Math.sin(angle)) * step.height;
      return add(step.at, add(scale(side, a), scale(up, b)));
    },
    { wrap: true, flip: true },
  );
}

/** Pushes a circle towards a rounded rectangle. */
function soften(value: number): number {
  return Math.sign(value) * Math.sqrt(Math.sqrt(Math.abs(value * value * value)));
}

function smoothNormals(positions: readonly Vec3[], triangles: readonly number[]): Vec3[] {
  const sums = positions.map((): [number, number, number] => [0, 0, 0]);
  for (let t = 0; t < triangles.length; t += 3) {
    const [a, b, c] = [triangles[t], triangles[t + 1], triangles[t + 2]] as [number, number, number];
    const face = cross(
      sub(positions[b] as Vec3, positions[a] as Vec3),
      sub(positions[c] as Vec3, positions[a] as Vec3),
    );
    for (const vertex of [a, b, c]) {
      const sum = sums[vertex] as [number, number, number];
      sum[0] += face[0];
      sum[1] += face[1];
      sum[2] += face[2];
    }
  }
  return sums.map((sum) => {
    const normal = unit(sum);
    return normal[0] === 0 && normal[1] === 0 && normal[2] === 0 ? [0, 1, 0] : normal;
  });
}

function dropEmptyTriangles(mesh: Mesh): Mesh {
  const triangles: number[] = [];
  for (let t = 0; t < mesh.triangles.length; t += 3) {
    const [a, b, c] = [mesh.triangles[t], mesh.triangles[t + 1], mesh.triangles[t + 2]] as [number, number, number];
    const from = mesh.positions[a] as Vec3;
    const face = cross(sub(mesh.positions[b] as Vec3, from), sub(mesh.positions[c] as Vec3, from));
    if (dot(face, face) > 1e-12) triangles.push(a, b, c);
  }
  return { ...mesh, triangles };
}
