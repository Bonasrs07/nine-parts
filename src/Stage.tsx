import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { buildGlb } from '../engine/glb';
import { PARTS, type Colors, type PartId } from '../engine/parts';
import { ShoeStage, type Marker } from './stage/ShoeStage';

interface StageProps {
  readonly colors: Colors;
  /** When set, this file is on stage instead of the one built in the browser. */
  readonly apiFile: Uint8Array<ArrayBuffer> | null;
  readonly selected: PartId | null;
  readonly onPick: (part: PartId) => void;
}

export function Stage({ colors, apiFile, selected, onPick }: StageProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const markers = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<ShoeStage | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'unsupported'>('loading');
  const [apart, setApart] = useState(false);
  const latestColors = useRef(colors);
  useEffect(() => {
    latestColors.current = colors;
  }, [colors]);

  useEffect(() => {
    if (!canvas.current) return;
    let live = true;
    let created: ShoeStage;
    try {
      created = new ShoeStage(canvas.current, {
        reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
        onPick,
        onMarkers: (spots) => placeMarkers(markers.current, spots),
      });
    } catch {
      setState('unsupported');
      return;
    }
    void created.show(buildGlb(latestColors.current)).then(() => {
      if (!live) return;
      created.paint(latestColors.current);
      setStage(created);
      setState('ready');
    });
    return () => {
      live = false;
      setStage(null);
      created.dispose();
    };
  }, [onPick]);

  useEffect(() => {
    if (!stage || !apiFile) return;
    let wanted = true;
    void stage.show(apiFile).then(() => {
      // The colours moved on while the file was being read: the file is out of date.
      if (!wanted) stage.paint(latestColors.current);
    });
    return () => {
      wanted = false;
    };
  }, [stage, apiFile]);
  useEffect(() => stage?.paint(colors), [stage, colors]);
  useEffect(() => stage?.setApart(apart), [stage, apart]);
  useEffect(() => {
    if (selected) stage?.pointOut(selected);
  }, [stage, selected]);

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'ArrowLeft') stage?.turn(-15);
    else if (event.key === 'ArrowRight') stage?.turn(15);
    else return;
    event.preventDefault();
  };

  return (
    <div className="stage" data-state={state} data-source={apiFile ? 'api' : 'browser'}>
      <header>
        <h1>Nine Parts</h1>
        <p>
          <strong>Demo</strong> of a sneaker configurator
        </p>
      </header>
      <canvas
        ref={canvas}
        tabIndex={state === 'ready' ? 0 : -1}
        role="img"
        aria-label="3D sneaker in the colours you chose. Use the left and right arrow keys to turn it."
        onKeyDown={onKeyDown}
      />
      <div ref={markers} className="markers" data-shown={apart} aria-hidden="true">
        {PARTS.map((part, index) => (
          <button key={part.id} tabIndex={-1} data-marker={part.id} data-on={part.id === selected} onClick={() => onPick(part.id)}>
            {index + 1}
          </button>
        ))}
      </div>
      {state === 'unsupported' && (
        <p className="stage-message">
          This browser cannot draw in 3D. You can still choose colours and download the model.
        </p>
      )}
      {state === 'ready' && (
        <div className="stage-tools">
          <button aria-pressed={apart} onClick={() => setApart(!apart)}>
            {apart ? 'Put together' : 'Take apart'}
          </button>
          <button onClick={() => stage?.resetView()}>Reset view</button>
        </div>
      )}
      {state === 'ready' && apiFile && <p className="source-note">You are looking at the file the API sent</p>}
    </div>
  );
}

/** Moves the numbers without going through React, because this runs on every frame. */
function placeMarkers(holder: HTMLDivElement | null, spots: readonly Marker[]): void {
  if (!holder) return;
  holder.dataset['placed'] = String(spots.length > 0);
  for (const { part, x, y } of spots) {
    const marker = holder.querySelector<HTMLElement>(`[data-marker="${part}"]`);
    if (marker) marker.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }
}
