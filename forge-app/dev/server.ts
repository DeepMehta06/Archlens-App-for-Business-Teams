/**
 * LOCAL DEVELOPMENT SERVER (127.0.0.1 only). Serves the built Custom UI and exposes the same
 * resolver handlers the Forge app uses at POST /api/invoke/:name, with mock Jira, file storage
 * and locally signed tokens to the Docker backends. The signed-in user is picked with the
 * X-Local-Account header so different team members can be simulated.
 */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { dispatch } from '../src/app/resolvers';
import { accountContext, localWorkflow, PROJECT_KEY, URLS } from './local';

const PORT = Number(process.env.LOCAL_PORT ?? 5180);
const UI_DIR = process.env.LOCAL_UI_DIR ? resolve(process.env.LOCAL_UI_DIR) : resolve(__dirname, '..', 'static', 'ui', 'dist');
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };
const { workflow, jira } = localWorkflow();

async function readBody(req: import('node:http').IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > 1_000_000) throw new Error('Request too large');
    chunks.push(chunk as Buffer);
  }
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${PORT}`);
    if (req.method === 'POST' && url.pathname.startsWith('/api/invoke/')) {
      const name = url.pathname.slice('/api/invoke/'.length);
      const body = (await readBody(req)) as { payload?: unknown };
      const users = await jira.listAssignableUsers(PROJECT_KEY);
      const requested = String(req.headers['x-local-account'] ?? '');
      const accountId = users.some((u) => u.accountId === requested) ? requested : users[0].accountId;
      const result = await accountContext.run(accountId, () => dispatch(workflow, name, { projectKey: PROJECT_KEY, accountId }, body.payload ?? {}));
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(result));
      return;
    }
    if (req.method === 'GET' && url.pathname === '/api/local-context') {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ projectKey: PROJECT_KEY, users: await jira.listAssignableUsers(PROJECT_KEY), mode: 'local-mock' }));
      return;
    }
    const path = normalize(join(UI_DIR, url.pathname === '/' ? 'index.html' : url.pathname));
    const file = path.startsWith(UI_DIR) && existsSync(path) && statSync(path).isFile() ? path : join(UI_DIR, 'index.html');
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  } catch (err) {
    res.writeHead(400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ok: false, error: { code: 'bad_request', message: (err as Error).message } }));
  }
}).listen(PORT, '127.0.0.1', () => {
  console.log(`ArchLens local dev: http://127.0.0.1:${PORT}  (project ${PROJECT_KEY}, MOCK Jira, backends ${URLS.archlens} ${URLS.adivirtus})`);
});
