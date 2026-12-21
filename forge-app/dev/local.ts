/** LOCAL DEVELOPMENT wiring: mock Jira, file storage and locally signed tokens to the Docker backends. */
import { join, resolve } from 'node:path';
import { LocalHttpTransport, ensureLocalKeys } from '../src/adapters/local/fit';
import { MockJira } from '../src/adapters/local/mockJira';
import { FileStorage } from '../src/adapters/local/storage';
import { buildWorkflow } from '../src/app/container';

if (process.env.NODE_ENV === 'production') {
  throw new Error('The local dev wiring (mock Jira, local tokens) must never run in production.');
}

export const LOCAL_DIR = resolve(process.env.FORGE_LOCAL_DIR ?? join(__dirname, '..', '.local'));
export const PROJECT_KEY = process.env.LOCAL_PROJECT_KEY ?? 'PAY';
export const URLS = {
  archlens: process.env.ARCHLENS_URL ?? 'http://127.0.0.1:8001',
  adivirtus: process.env.ADIVIRTUS_URL ?? 'http://127.0.0.1:8002',
};

export function localWorkflow(dataDir = LOCAL_DIR) {
  const { privateKey } = ensureLocalKeys(LOCAL_DIR);
  const jira = new MockJira(join(dataDir, 'mock-jira.json'));
  const store = new FileStorage(join(dataDir, 'forge-storage.json'));
  const transport = new LocalHttpTransport(URLS, privateKey);
  return { jira, store, workflow: buildWorkflow({ jira, store, transport }) };
}
