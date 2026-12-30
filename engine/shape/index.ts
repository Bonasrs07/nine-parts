import type { PartId } from '../parts';
import { laces } from './laces';
import type { Mesh } from './mesh';
import { midsole, outsole } from './sole';
import { eyestay, heelCounter, lining, saddle, toeGuard, upperShell } from './upper';

/** The sneaker, drawn entirely by the code in this folder. No model file is loaded. */
export function buildShape(): Record<PartId, Mesh> {
  return {
    upper: upperShell(),
    toe: toeGuard(),
    saddle: saddle(),
    heel: heelCounter(),
    eyestay: eyestay(),
    laces: laces(),
    lining: lining(),
    midsole: midsole(),
    outsole: outsole(),
  };
}
