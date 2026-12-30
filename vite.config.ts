import react from '@vitejs/plugin-react';
import type { Plugin, UserConfig } from 'vite';
import { defineConfig } from 'vitest/config';

/** The API as the one file Cloudflare Pages looks for: `vite build --mode api`. */
const apiBuild: UserConfig = {
  publicDir: false,
  build: {
    emptyOutDir: false,
    lib: { entry: 'worker/index.ts', formats: ['es'], fileName: () => '_worker.js' },
  },
};

/** Answers /api/* during `npm run dev` with the same handler that is deployed. */
function apiInDevelopment(): Plugin {
  return {
    name: 'api-in-development',
    configureServer(server) {
      server.middlewares.use((incoming, outgoing, next) => {
        if (!incoming.url?.startsWith('/api/')) return next();
        const answer = async (): Promise<void> => {
          const { default: api } = (await server.ssrLoadModule('/worker/index.ts')) as typeof import('./worker');
          const chunks: Buffer[] = [];
          for await (const chunk of incoming) chunks.push(chunk as Buffer);
          const request = new Request(`http://${incoming.headers.host}${incoming.url}`, {
            method: incoming.method ?? 'GET',
            headers: Object.entries(incoming.headers).map(([name, value]): [string, string] => [name, String(value)]),
            ...(chunks.length > 0 && { body: Buffer.concat(chunks) }),
          });
          const response = await api.fetch(request);
          outgoing.writeHead(response.status, Object.fromEntries(response.headers));
          outgoing.end(Buffer.from(await response.arrayBuffer()));
        };
        answer().catch(next);
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  ...(mode === 'api' ? apiBuild : { plugins: [react(), apiInDevelopment()], build: { chunkSizeWarningLimit: 900 } }),
  test: { include: ['tests/unit/**/*.test.ts'] },
}));
