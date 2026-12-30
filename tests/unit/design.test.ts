import { describe, expect, it } from 'vitest';
import { hexToLinear } from '../../engine/color';
import { decodeDesign, encodeDesign, readColors } from '../../engine/design';
import { DEFAULT_COLORS, PART_IDS } from '../../engine/parts';

describe('readColors', () => {
  it('fills the parts nobody mentioned and says which ones it filled', () => {
    const result = readColors({ saddle: '#FF0080' });
    if (!result.ok) throw new Error('expected a valid design');
    expect(result.colors).toEqual({ ...DEFAULT_COLORS, saddle: '#ff0080' });
    expect(result.defaulted).toEqual(PART_IDS.filter((id) => id !== 'saddle'));
  });

  it('refuses a part that does not exist instead of ignoring it', () => {
    const result = readColors({ sole: '#ff0080' });
    expect(result).toMatchObject({ ok: false, issues: [{ part: 'sole', problem: 'unknown_part' }] });
  });

  it('reports every bad colour at once', () => {
    const result = readColors({ upper: 'red', toe: '#12345', laces: 7, heel: '#1234567' });
    if (result.ok) throw new Error('expected a refusal');
    expect(result.issues.map((issue) => issue.part)).toEqual(['upper', 'toe', 'laces', 'heel']);
  });

  it.each([null, undefined, [], 'x', 3])('refuses %j as a set of colours', (input) => {
    expect(readColors(input).ok).toBe(false);
  });

  it('is not fooled by names every object inherits', () => {
    expect(readColors(JSON.parse('{"__proto__":"#ffffff"}')).ok).toBe(false);
    expect(readColors({ constructor: '#ffffff' }).ok).toBe(false);
  });
});

describe('design codes', () => {
  it('survive a round trip, extremes included', () => {
    const colors = { ...DEFAULT_COLORS, upper: '#000000', outsole: '#ffffff', toe: '#fbefbe' };
    const code = encodeDesign(colors);
    expect(code).toMatch(/^1[A-Za-z0-9_-]{36}$/);
    expect(decodeDesign(code)).toEqual(colors);
  });

  it('keep meaning the same shoe: this exact code is already in shared links', () => {
    expect(encodeDesign(DEFAULT_COLORS)).toBe('16efiL11Q8rYyL11QL11Q-_r22V87-_r2uYpV');
  });

  it.each(['', '1', '2'.padEnd(37, 'A'), '1'.padEnd(36, 'A'), '1'.padEnd(38, 'A'), '1'.padEnd(37, '!')])(
    'refuse %j',
    (code) => expect(decodeDesign(code)).toBeNull(),
  );
});

describe('hexToLinear', () => {
  it('follows the sRGB curve, the space glTF stores colour in', () => {
    expect(hexToLinear('#000000')).toEqual([0, 0, 0]);
    expect(hexToLinear('#ffffff')).toEqual([1, 1, 1]);
    // Mid grey is the value that exposes a missing conversion: 0x80 is 0.216, not 0.502.
    expect(hexToLinear('#808080')[0]).toBeCloseTo(0.215861, 6);
  });

  it('is reversible for all 256 levels', () => {
    for (let level = 0; level < 256; level++) {
      const linear = hexToLinear(`#${level.toString(16).padStart(2, '0').repeat(3)}`)[0];
      const srgb = linear <= 0.0031308 ? linear * 12.92 : 1.055 * linear ** (1 / 2.4) - 0.055;
      expect(Math.round(srgb * 255)).toBe(level);
    }
  });
});
