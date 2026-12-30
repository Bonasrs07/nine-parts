import { HEX_COLOR } from './color';
import { DEFAULT_COLORS, PART_IDS, isPartId, type Colors, type PartId } from './parts';

export interface DesignIssue {
  readonly part: string | null;
  readonly problem: 'not_an_object' | 'unknown_part' | 'invalid_color';
  readonly message: string;
}

export type ReadColorsResult =
  | { readonly ok: true; readonly colors: Colors; readonly defaulted: readonly PartId[] }
  | { readonly ok: false; readonly issues: readonly DesignIssue[] };

/**
 * Turns untrusted input into a complete set of colours, or says everything wrong with it.
 *
 * A misspelt part is an error, not something to skip: a caller who sends `sole` instead of
 * `outsole` would otherwise get a shoe back in the wrong colours and no hint why.
 */
export function readColors(input: unknown): ReadColorsResult {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return {
      ok: false,
      issues: [{ part: null, problem: 'not_an_object', message: 'Send an object that maps part ids to colours.' }],
    };
  }

  const chosen: Partial<Record<PartId, string>> = {};
  const issues: DesignIssue[] = [];

  for (const [part, value] of Object.entries(input)) {
    if (!isPartId(part)) {
      issues.push({ part, problem: 'unknown_part', message: `There is no part called "${part}".` });
      continue;
    }
    const color = typeof value === 'string' ? value.toLowerCase() : '';
    if (!HEX_COLOR.test(color)) {
      issues.push({ part, problem: 'invalid_color', message: `"${part}" needs a colour like #1a2b3c.` });
      continue;
    }
    chosen[part] = color;
  }

  if (issues.length > 0) return { ok: false, issues };
  return {
    ok: true,
    colors: { ...DEFAULT_COLORS, ...chosen },
    defaulted: PART_IDS.filter((id) => !(id in chosen)),
  };
}

const CODE_VERSION = '1';
const CODE = /^1[A-Za-z0-9_-]{36}$/;

/**
 * A design is nine colours, 27 bytes, which is exactly 36 base64url characters. The code
 * is the design itself, not a reference to a stored one, so there is nothing to save.
 */
export function encodeDesign(colors: Colors): string {
  const bytes = PART_IDS.flatMap((id) => [1, 3, 5].map((at) => parseInt(colors[id].slice(at, at + 2), 16)));
  const base64 = btoa(String.fromCharCode(...bytes));
  return CODE_VERSION + base64.replaceAll('+', '-').replaceAll('/', '_');
}

export function decodeDesign(code: string): Colors | null {
  if (!CODE.test(code)) return null;
  const bytes = atob(code.slice(1).replaceAll('-', '+').replaceAll('_', '/'));
  const hex = Array.from(bytes, (byte) => byte.charCodeAt(0).toString(16).padStart(2, '0')).join('');
  return Object.fromEntries(
    PART_IDS.map((id, index) => [id, `#${hex.slice(index * 6, index * 6 + 6)}`]),
  ) as Colors;
}
