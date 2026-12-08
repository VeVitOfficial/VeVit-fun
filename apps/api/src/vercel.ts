/**
 * Vstup pro Vercel Functions.
 *
 * Fastify se postaví jednou na instanci funkce a každý požadavek se mu předá
 * přímo jako událost serveru. Build zabalí tenhle soubor i s fastify, pg
 * a pravidly her do jediného `api/index.js` (`scripts/build-api-function.mjs`).
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import { buildServer } from './server.js';

type App = ReturnType<typeof buildServer>;
let app: App | undefined;
let ready: PromiseLike<unknown> | undefined;

export default async function handler(request: IncomingMessage, response: ServerResponse): Promise<void> {
  if (!app) {
    app = buildServer();
    ready = app.ready();
  }
  try {
    await ready;
  } catch (error) {
    // Nepovedený start se nesmí zapamatovat, příští požadavek to zkusí znovu.
    app = undefined;
    throw error;
  }
  app.server.emit('request', request, response);
}
