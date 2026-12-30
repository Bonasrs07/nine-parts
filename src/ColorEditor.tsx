import { useState } from 'react';
import { HEX_COLOR } from '../engine/color';
import { SWATCHES } from './palette';

interface ColorEditorProps {
  readonly label: string;
  readonly color: string;
  readonly onColor: (color: string) => void;
}

export function ColorEditor({ label, color, onColor }: ColorEditorProps) {
  /** What is typed while it is not a colour yet. */
  const [draft, setDraft] = useState<string | null>(null);

  const type = (text: string): void => {
    const typed = text.trim().toLowerCase();
    const candidate = typed.startsWith('#') ? typed : `#${typed}`;
    if (HEX_COLOR.test(candidate)) {
      setDraft(null);
      onColor(candidate);
    } else setDraft(text);
  };

  return (
    <div className="editor" role="group" aria-label={`Colour of the ${label.toLowerCase()}`}>
      <div className="swatches">
        {SWATCHES.map((swatch) => (
          <button
            key={swatch.name}
            aria-label={swatch.name}
            title={swatch.name}
            aria-pressed={swatch.color === color}
            style={{ backgroundColor: swatch.color }}
            onClick={() => {
              setDraft(null);
              onColor(swatch.color);
            }}
          />
        ))}
      </div>
      <div className="custom">
        <label>
          <span>Any colour</span>
          <input type="color" value={color} onChange={(event) => onColor(event.target.value)} />
        </label>
        <label>
          <span>Hex</span>
          <input
            type="text"
            value={draft ?? color}
            maxLength={7}
            spellCheck={false}
            autoComplete="off"
            aria-invalid={draft !== null}
            onChange={(event) => type(event.target.value)}
            onBlur={() => setDraft(null)}
          />
        </label>
      </div>
      {draft !== null && <p className="hint">Six digits, like #2f5d50. The shoe keeps {color} until then.</p>}
    </div>
  );
}
