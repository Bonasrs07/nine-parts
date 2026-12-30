import { useEffect, useRef, useState } from 'react';
import { buildGlb, fingerprint } from '../engine/glb';
import type { Colors } from '../engine/parts';
import { askApi, type ApiShoe } from './apiClient';
import { CopyButton } from './CopyButton';

interface ApiCheckProps {
  readonly colors: Colors;
  readonly code: string;
  readonly onReceived: (shoe: ApiShoe) => void;
}

type Check =
  | { readonly step: 'idle' | 'asking' }
  | { readonly step: 'done'; readonly here: string; readonly there: string; readonly bytes: number }
  | { readonly step: 'failed'; readonly reason: string };

/** Remounted for every design, so a result never outlives the colours it was about. */
export function ApiCheck({ colors, code, onReceived }: ApiCheckProps) {
  const [check, setCheck] = useState<Check>({ step: 'idle' });
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const compare = async (): Promise<void> => {
    setCheck({ step: 'asking' });
    try {
      const [here, shoe] = await Promise.all([fingerprint(buildGlb(colors)), askApi(colors)]);
      if (!mounted.current) return;
      setCheck({ step: 'done', here, there: shoe.sha256, bytes: shoe.file.byteLength });
      onReceived(shoe);
    } catch (error) {
      if (!mounted.current) return;
      setCheck({ step: 'failed', reason: error instanceof Error ? error.message : 'The request failed.' });
    }
  };

  const command = `curl ${location.origin}/api/v1/designs/${code}/model.glb -o sneaker.glb`;

  return (
    <section className="api" aria-labelledby="api-title">
      <h2 id="api-title">Get the same shoe from the API</h2>
      <p>
        This page builds the model in your browser. The API runs the same code on a server, so both files should match
        byte for byte.
      </p>
      <button className="primary" disabled={check.step === 'asking'} onClick={() => void compare()}>
        {check.step === 'asking' ? 'Asking the API' : 'Compare with the API'}
      </button>
      <div aria-live="polite">
        {check.step === 'done' && (
          <dl className="result" data-match={check.here === check.there}>
            <div>
              <dt>Your browser</dt>
              <dd title={check.here}>{check.here.slice(0, 16)}</dd>
            </div>
            <div>
              <dt>The API</dt>
              <dd title={check.there}>{check.there.slice(0, 16)}</dd>
            </div>
            <p>
              {check.here === check.there
                ? `Identical: ${check.bytes.toLocaleString('en')} bytes, same SHA\u2011256.`
                : 'These two files are different. That is a bug.'}
            </p>
          </dl>
        )}
        {check.step === 'failed' && <p className="hint">{check.reason} Your design is safe, try again in a moment.</p>}
      </div>
      <pre tabIndex={0}>{command}</pre>
      <div className="actions">
        <CopyButton text={command}>Copy command</CopyButton>
        <CopyButton text={`${location.origin}/?design=${code}`}>Copy link to this design</CopyButton>
        <button onClick={() => download(buildGlb(colors))}>Download .glb</button>
      </div>
    </section>
  );
}

function download(file: Uint8Array<ArrayBuffer>): void {
  const url = URL.createObjectURL(new Blob([file], { type: 'model/gltf-binary' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'sneaker.glb';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
