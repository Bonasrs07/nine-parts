import { hexToLinear, type LinearRgb } from './color';
import { PARTS, type Colors, type PartId } from './parts';

export interface PartMaterial {
  readonly part: PartId;
  readonly baseColor: LinearRgb;
  readonly roughness: number;
}

/**
 * What each part is painted with. The GLB is written from this list and the live preview
 * is repainted from it, so a colour cannot mean two things.
 */
export function materialsFor(colors: Colors): readonly PartMaterial[] {
  return PARTS.map((part) => ({
    part: part.id,
    baseColor: hexToLinear(colors[part.id]),
    roughness: part.roughness,
  }));
}
