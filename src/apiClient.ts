import { fingerprint } from '../engine/glb';
import type { Colors } from '../engine/parts';

export interface ApiShoe {
  readonly file: Uint8Array<ArrayBuffer>;
  readonly sha256: string;
}

/** Asks the API for a design, downloads the model it names and fingerprints what arrived. */
export async function askApi(colors: Colors): Promise<ApiShoe> {
  const created = await fetch('/api/v1/designs', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ colors }),
  });
  if (!created.ok) throw new Error(`The API answered ${created.status}.`);
  // Over its daily limit, Cloudflare may answer with the page itself instead of the API.
  if (!created.headers.get('content-type')?.includes('json')) throw new Error('The API is not answering right now.');
  const { model } = (await created.json()) as { model: { url: string } };
  const response = await fetch(new URL(model.url).pathname);
  if (!response.ok) throw new Error(`The API answered ${response.status}.`);
  const file = new Uint8Array(await response.arrayBuffer());
  return { file, sha256: await fingerprint(file) };
}
