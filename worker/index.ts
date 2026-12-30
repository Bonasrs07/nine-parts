import { decodeDesign, encodeDesign, readColors } from '../engine/design';
import { buildGlb, fingerprint } from '../engine/glb';
import { PART_IDS, PARTS, type Colors } from '../engine/parts';
import { ApiError, failure, json, preflight, readJson } from './http';

/** `/designs/:code`, or `/designs/:code/model.glb`. */
const DESIGN = /^\/api\/v1\/designs\/([^/]+)(\/model\.glb)?$/;

/**
 * The public API. It keeps nothing: every answer is worked out from the request alone,
 * by the same engine the page runs. That is why it needs no database and no key.
 */
export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method === 'OPTIONS') return preflight();
    try {
      const response = await route(request, new URL(request.url));
      return request.method === 'HEAD' ? new Response(null, response) : response;
    } catch (error) {
      if (error instanceof ApiError) return failure(error);
      console.error(error);
      return failure(new ApiError(500, 'internal', 'Something broke on our side.'));
    }
  },
};

async function route(request: Request, { pathname, origin }: URL): Promise<Response> {
  if (pathname === '/api/v1/parts') {
    allow(request, 'GET', 'HEAD');
    return json({ parts: PARTS.map(({ id, label, color }) => ({ id, label, defaultColor: color })) });
  }

  if (pathname === '/api/v1/designs') {
    allow(request, 'POST');
    return createDesign(request, origin);
  }

  const [, code, wantsModel] = DESIGN.exec(pathname) ?? [];
  if (code === undefined) throw new ApiError(404, 'not_found', `Nothing lives at ${pathname}.`);
  allow(request, 'GET', 'HEAD');
  const colors = decodeDesign(code);
  if (!colors) throw new ApiError(404, 'unknown_design', 'That is not a design code.');
  return wantsModel ? sendModel(request, colors) : json(await describe(colors, origin));
}

async function createDesign(request: Request, origin: string): Promise<Response> {
  const body = await readJson(request);
  const isObject = typeof body === 'object' && body !== null && !Array.isArray(body);
  if (!isObject || Object.keys(body).join() !== 'colors') {
    throw new ApiError(422, 'invalid_design', 'Send {"colors": {"saddle": "#ff0080"}} and nothing else.');
  }
  const result = readColors((body as { colors: unknown }).colors);
  if (!result.ok) {
    throw new ApiError(422, 'invalid_design', `The parts are ${PART_IDS.join(', ')}.`, result.issues);
  }
  return json({ ...(await describe(result.colors, origin)), defaulted: result.defaulted });
}

async function describe(colors: Colors, origin: string): Promise<object> {
  const code = encodeDesign(colors);
  const model = buildGlb(colors);
  return {
    code,
    colors,
    model: {
      url: `${origin}/api/v1/designs/${code}/model.glb`,
      bytes: model.byteLength,
      sha256: await fingerprint(model),
    },
    page: `${origin}/?design=${code}`,
  };
}

async function sendModel(request: Request, colors: Colors): Promise<Response> {
  const model = buildGlb(colors);
  const etag = `"${await fingerprint(model)}"`;
  // Not `immutable`: a new version of the engine may draw the same code better.
  const headers = { etag, 'cache-control': 'public, max-age=3600', 'access-control-allow-origin': '*' };
  if (request.headers.get('if-none-match')?.includes(etag)) return new Response(null, { status: 304, headers });
  return new Response(model, {
    headers: {
      ...headers,
      'content-type': 'model/gltf-binary',
      'content-length': String(model.byteLength),
      'content-disposition': 'attachment; filename="sneaker.glb"',
    },
  });
}

function allow(request: Request, ...methods: string[]): void {
  if (methods.includes(request.method)) return;
  const list = methods.join(', ');
  throw new ApiError(405, 'method_not_allowed', `Use ${list} here.`, undefined, { allow: list });
}
