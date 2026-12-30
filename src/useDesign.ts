import { useCallback, useEffect, useState } from 'react';
import { decodeDesign, encodeDesign } from '../engine/design';
import { DEFAULT_COLORS, type Colors, type PartId } from '../engine/parts';

interface Design {
  readonly colors: Colors;
  readonly code: string;
  /** The address asked for a design that could not be read. */
  readonly brokenLink: boolean;
  readonly setPart: (part: PartId, color: string) => void;
  readonly setAll: (colors: Colors) => void;
}

/** The colours on screen, kept in the address bar so that any moment can be shared. */
export function useDesign(): Design {
  const [asked] = useState(() => new URLSearchParams(location.search).get('design'));
  const [colors, setColors] = useState<Colors>(() => (asked && decodeDesign(asked)) || DEFAULT_COLORS);
  const [touched, setTouched] = useState(false);
  const code = encodeDesign(colors);

  useEffect(() => {
    if (!touched) return;
    // Dragging a colour picker changes the code dozens of times a second, and browsers
    // refuse that many address changes. Waiting for a pause keeps only the last one.
    const pause = setTimeout(() => history.replaceState(null, '', `?design=${code}`), 150);
    return () => clearTimeout(pause);
  }, [code, touched]);

  const setPart = useCallback((part: PartId, color: string) => {
    setTouched(true);
    setColors((current) => ({ ...current, [part]: color }));
  }, []);
  const setAll = useCallback((next: Colors) => {
    setTouched(true);
    setColors(next);
  }, []);

  return { colors, code, brokenLink: !touched && asked !== null && decodeDesign(asked) === null, setPart, setAll };
}
