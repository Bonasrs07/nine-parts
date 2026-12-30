import { useCallback, useEffect, useRef, useState } from 'react';
import type { PartId } from '../engine/parts';
import { ApiCheck } from './ApiCheck';
import type { ApiShoe } from './apiClient';
import { Colorways } from './Colorways';
import { PartList } from './PartList';
import { Stage } from './Stage';
import { useDesign } from './useDesign';

export function App() {
  const { colors, code, brokenLink, setPart, setAll } = useDesign();
  const [selected, setSelected] = useState<PartId | null>('saddle');
  /** The file the API sent, as long as it still matches the colours on screen. */
  const [fromApi, setFromApi] = useState<{ code: string; shoe: ApiShoe } | null>(null);
  const list = useRef<HTMLDivElement>(null);

  const pickOnStage = useCallback((part: PartId) => {
    setSelected(part);
    list.current?.querySelector(`[data-part="${part}"]`)?.scrollIntoView({ block: 'nearest' });
  }, []);

  useEffect(() => {
    if (fromApi && fromApi.code !== code) setFromApi(null);
  }, [fromApi, code]);

  const apiShoe = fromApi?.code === code ? fromApi.shoe : null;

  return (
    <main className="layout">
      <Stage colors={colors} apiFile={apiShoe?.file ?? null} selected={selected} onPick={pickOnStage} />
      <div className="panel">
        {brokenLink && (
          <p className="notice" role="status">
            That link does not hold a complete design, so this is the standard one.
          </p>
        )}
        <section aria-labelledby="parts-title">
          <h2 id="parts-title">Colour each part</h2>
          <div ref={list}>
            <PartList colors={colors} selected={selected} onSelect={setSelected} onColor={setPart} />
          </div>
        </section>
        <Colorways colors={colors} onChoose={setAll} />
        <ApiCheck
          key={code}
          colors={colors}
          code={code}
          onReceived={(shoe) => setFromApi({ code, shoe })}
        />
        <footer>
          <p>
            Demo. The sneaker is invented and nothing you do here is stored: your design lives in the link.
          </p>
          <a href="https://github.com/Bonasrs07/nine-parts">Read the source on GitHub</a>
        </footer>
      </div>
    </main>
  );
}
