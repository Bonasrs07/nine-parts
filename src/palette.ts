import { DEFAULT_COLORS, PART_IDS, type Colors } from '../engine/parts';

export const SWATCHES: readonly { readonly name: string; readonly color: string }[] = [
  { name: 'Chalk', color: '#fbfaf6' },
  { name: 'Stone', color: '#c9c3b6' },
  { name: 'Slate', color: '#5c656e' },
  { name: 'Ink', color: '#16181a' },
  { name: 'Rust', color: '#a8442a' },
  { name: 'Coral', color: '#d95f3b' },
  { name: 'Marigold', color: '#f2b632' },
  { name: 'Moss', color: '#7d8a4b' },
  { name: 'Pine', color: '#2f5d50' },
  { name: 'Sky', color: '#8fb8d8' },
  { name: 'Cobalt', color: '#2747b0' },
  { name: 'Plum', color: '#6b2e4f' },
];

export interface Colorway {
  readonly name: string;
  readonly colors: Colors;
}

/** Colours in the order of the parts list: upper, toe, saddle, heel, eyestay, laces, lining, midsole, outsole. */
function colorway(name: string, ...colors: string[]): Colorway {
  return { name, colors: Object.fromEntries(PART_IDS.map((id, i) => [id, colors[i]])) as Colors };
}

export const COLORWAYS: readonly Colorway[] = [
  { name: 'Court', colors: DEFAULT_COLORS },
  colorway('Night bus', '#23272c', '#16181a', '#8fb8d8', '#16181a', '#3a4048', '#8fb8d8', '#5c656e', '#16181a', '#8fb8d8'),
  colorway('Harbour', '#8fb8d8', '#2747b0', '#fbfaf6', '#2747b0', '#2747b0', '#fbfaf6', '#f2b632', '#fbfaf6', '#2747b0'),
  colorway('Beetroot', '#e6c9cf', '#6b2e4f', '#a8442a', '#6b2e4f', '#6b2e4f', '#e6c9cf', '#a8442a', '#fbfaf6', '#6b2e4f'),
  colorway('Allotment', '#c9c3b6', '#7d8a4b', '#5a4632', '#7d8a4b', '#5a4632', '#fbfaf6', '#d95f3b', '#e4dcc8', '#5a4632'),
  colorway('Blank', '#fbfaf6', '#fbfaf6', '#fbfaf6', '#fbfaf6', '#fbfaf6', '#fbfaf6', '#fbfaf6', '#fbfaf6', '#fbfaf6'),
];
