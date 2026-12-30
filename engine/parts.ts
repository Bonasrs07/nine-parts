/**
 * The nine parts of the sneaker. This list is the only place a part is declared:
 * the geometry, the GLB, the API and the screen all read it.
 *
 * The order matters. A design code stores nine colours in exactly this order, so
 * reordering or removing a part changes what every shared link means.
 */
export const PARTS = [
  { id: 'upper', label: 'Upper', color: '#e9e7e2', roughness: 0.82 },
  { id: 'toe', label: 'Toe guard', color: '#2f5d50', roughness: 0.62 },
  { id: 'saddle', label: 'Saddle', color: '#f2b632', roughness: 0.55 },
  { id: 'heel', label: 'Heel counter', color: '#2f5d50', roughness: 0.62 },
  { id: 'eyestay', label: 'Eyestay', color: '#2f5d50', roughness: 0.6 },
  { id: 'laces', label: 'Laces', color: '#fbfaf6', roughness: 0.9 },
  { id: 'lining', label: 'Tongue and lining', color: '#d95f3b', roughness: 0.92 },
  { id: 'midsole', label: 'Midsole', color: '#fbfaf6', roughness: 0.7 },
  { id: 'outsole', label: 'Outsole', color: '#b98a55', roughness: 0.75 },
] as const;

export type PartId = (typeof PARTS)[number]['id'];

/** One colour per part, always complete, always lowercase `#rrggbb`. */
export type Colors = Readonly<Record<PartId, string>>;

export const PART_IDS: readonly PartId[] = PARTS.map((part) => part.id);

export const DEFAULT_COLORS = Object.fromEntries(
  PARTS.map((part) => [part.id, part.color]),
) as Colors;

export function isPartId(value: string): value is PartId {
  return (PART_IDS as readonly string[]).includes(value);
}
