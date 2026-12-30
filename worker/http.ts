import type { DesignIssue } from '../engine/design';

const LONGEST_BODY = 2048;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly issues?: readonly DesignIssue[],
    readonly headers: Record<string, string> = {},
  ) {
    super(message);
  }
}

export function json(body: object, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { 'access-control-allow-origin': '*', ...headers } });
}

export function failure({ status, code, message, issues, headers }: ApiError): Response {
  return json({ error: { code, message, ...(issues && { issues }) } }, status, headers);
}

export function preflight(): Response {
  return new Response(null, {
    status: 204,
    headers: {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, HEAD, POST, OPTIONS',
      'access-control-allow-headers': 'content-type',
      'access-control-max-age': '86400',
    },
  });
}

/** Reads a small JSON body, giving up as soon as it is longer than any real design. */
export async function readJson(request: Request): Promise<unknown> {
  const decoder = new TextDecoder();
  let text = '';
  if (request.body) {
    const reader = request.body.getReader();
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      text += decoder.decode(chunk.value as Uint8Array, { stream: true });
      if (text.length > LONGEST_BODY) {
        await reader.cancel();
        throw new ApiError(413, 'body_too_long', `A design fits in ${LONGEST_BODY} characters.`);
      }
    }
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(400, 'invalid_json', 'The body is not valid JSON.');
  }
}
