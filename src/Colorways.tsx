import { PART_IDS, type Colors } from '../engine/parts';
import { COLORWAYS } from './palette';

interface ColorwaysProps {
  readonly colors: Colors;
  readonly onChoose: (colors: Colors) => void;
}

export function Colorways({ colors, onChoose }: ColorwaysProps) {
  return (
    <section aria-labelledby="colorways-title">
      <h2 id="colorways-title">Or start from a set</h2>
      <ul className="colorways">
        {COLORWAYS.map((colorway) => (
          <li key={colorway.name}>
            <button
              aria-pressed={PART_IDS.every((id) => colorway.colors[id] === colors[id])}
              onClick={() => onChoose(colorway.colors)}
            >
              <span className="stripes" aria-hidden="true">
                {PART_IDS.map((id) => (
                  <i key={id} style={{ backgroundColor: colorway.colors[id] }} />
                ))}
              </span>
              {colorway.name}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
