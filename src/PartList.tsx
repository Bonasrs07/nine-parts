import { PARTS, type Colors, type PartId } from '../engine/parts';
import { ColorEditor } from './ColorEditor';

interface PartListProps {
  readonly colors: Colors;
  readonly selected: PartId | null;
  readonly onSelect: (part: PartId | null) => void;
  readonly onColor: (part: PartId, color: string) => void;
}

export function PartList({ colors, selected, onSelect, onColor }: PartListProps) {
  return (
    <ol className="parts">
      {PARTS.map(({ id, label }, index) => {
        const open = id === selected;
        return (
          <li key={id} data-part={id}>
            <button
              className="part"
              aria-expanded={open}
              aria-controls={`editor-${id}`}
              onClick={() => onSelect(open ? null : id)}
            >
              <span className="number">{index + 1}</span>
              <span className="name">{label}</span>
              <span className="hex">{colors[id]}</span>
              <span className="chip" style={{ backgroundColor: colors[id] }} />
            </button>
            <div id={`editor-${id}`} hidden={!open}>
              {open && <ColorEditor label={label} color={colors[id]} onColor={(color) => onColor(id, color)} />}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
