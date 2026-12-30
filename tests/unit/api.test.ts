import { describe, expect, it } from 'vitest';
import { encodeDesign } from '../../engine/design';
import { buildGlb, fingerprint } from '../../engine/glb';
import { DEFAULT_COLORS, PART_IDS } from '../../engine/parts';
import api from '../../worker';

const call = (path: string, init?: RequestInit): Promise<Response> =>
  api.fetch(new Request(`https://demo.test${path}`, init));
const post = (body: BodyInit): Promise<Response> => call('/api/v1/designs', { method: 'POST', body });
const CODE = encodeDesign(DEFAULT_COLORS);

describe('GET /api/v1/parts', () => {
  it('lists the nine parts a caller may colour', async () => {
    const response = await call('/api/v1/parts');
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.parts.map((part: { id: string }) => part.id)).toEqual(PART_IDS);
    expect(body.parts[0]).toEqual({ id: 'upper', label: 'Upper', defaultColor: DEFAULT_COLORS.upper });
  });
});

describe('POST /api/v1/designs', () => {
  it('returns the whole design, its links and the fingerprint of its model', async () => {
    const response = await post(JSON.stringify({ colors: { saddle: '#FF0080' } }));
    expect(response.status).toBe(200);
    const colors = { ...DEFAULT_COLORS, saddle: '#ff0080' };
    const code = encodeDesign(colors);
    const model = buildGlb(colors);
    expect(await response.json()).toEqual({
      code,
      colors,
      defaulted: PART_IDS.filter((id) => id !== 'saddle'),
      model: {
        url: `https://demo.test/api/v1/designs/${code}/model.glb`,
        bytes: model.byteLength,
        sha256: await fingerprint(model),
      },
      page: `https://demo.test/?design=${code}`,
    });
  });

  it('refuses a misspelt part and lists the real ones', async () => {
    const response = await post(JSON.stringify({ colors: { sole: '#ff0080' } }));
    expect(response.status).toBe(422);
    const { error } = await response.json();
    expect(error.code).toBe('invalid_design');
    expect(error.issues).toHaveLength(1);
    expect(error.message).toContain('outsole');
  });

  it('refuses unknown fields next to colors', async () => {
    expect((await post(JSON.stringify({ colors: {}, size: 42 }))).status).toBe(422);
  });

  it.each(['', '{', 'null', '[]', '{}'])('answers %j with a 4xx, never a crash', async (body) => {
    const response = await post(body);
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(response.status).toBeLessThan(500);
    expect((await response.json()).error.message).toBeTruthy();
  });

  it('stops reading a body that is too long', async () => {
    expect((await post(JSON.stringify({ colors: { upper: 'x'.repeat(5000) } }))).status).toBe(413);
  });
});

describe('GET /api/v1/designs/:code', () => {
  it('reads a design back from its code alone', async () => {
    const body = await (await call(`/api/v1/designs/${CODE}`)).json();
    expect(body).toMatchObject({ code: CODE, colors: DEFAULT_COLORS });
    expect(body).not.toHaveProperty('defaulted');
  });

  it('answers 404 for a code that is not a design', async () => {
    expect((await call('/api/v1/designs/nope')).status).toBe(404);
    expect((await call('/api/v1/designs/%E0%A4%A')).status).toBe(404);
  });
});

describe('GET /api/v1/designs/:code/model.glb', () => {
  const path = `/api/v1/designs/${CODE}/model.glb`;

  it('sends exactly the bytes the browser builds', async () => {
    const response = await call(path);
    expect(response.headers.get('content-type')).toBe('model/gltf-binary');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(buildGlb(DEFAULT_COLORS));
  });

  it('does not send the file again to someone who already has it', async () => {
    const etag = (await call(path)).headers.get('etag') ?? '';
    const again = await call(path, { headers: { 'if-none-match': etag } });
    expect(again.status).toBe(304);
    expect(await again.text()).toBe('');
  });

  it('answers HEAD with the headers only', async () => {
    const response = await call(path, { method: 'HEAD' });
    expect(response.status).toBe(200);
    expect(Number(response.headers.get('content-length'))).toBe(buildGlb(DEFAULT_COLORS).byteLength);
    expect(await response.text()).toBe('');
  });
});

describe('the rest', () => {
  it('names the methods a route accepts', async () => {
    const response = await call('/api/v1/parts', { method: 'DELETE' });
    expect(response.status).toBe(405);
    expect(response.headers.get('allow')).toBe('GET, HEAD');
  });

  it('answers unknown paths in JSON', async () => {
    const response = await call('/api/v2/parts');
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe('not_found');
  });

  it('can be called from a page on another site', async () => {
    const preflight = await call('/api/v1/designs', { method: 'OPTIONS' });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-methods')).toContain('POST');
    expect((await call('/api/v1/parts')).headers.get('access-control-allow-origin')).toBe('*');
  });
});
