export type LinearRgb = readonly [number, number, number];

export const HEX_COLOR = /^#[0-9a-f]{6}$/;

/**
 * sRGB hex to the linear values glTF stores in `baseColorFactor`.
 *
 * This is the only colour conversion in the project. The result is rounded because
 * `Math.pow` may differ in its last bit between JavaScript engines, and the GLB has to
 * come out byte for byte the same everywhere.
 */
export function hexToLinear(hex: string): LinearRgb {
  return [channel(hex, 1), channel(hex, 3), channel(hex, 5)];
}

function channel(hex: string, start: number): number {
  const srgb = parseInt(hex.slice(start, start + 2), 16) / 255;
  const linear = srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  return Math.round(linear * 1e6) / 1e6;
}
