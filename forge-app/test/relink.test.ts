import { describe, expect, it } from 'vitest';
import { RelinkingTransport } from '../src/remote/clients';
import type { RemoteRequest, RemoteResponse, RemoteTransport } from '../src/ports';

const notLinked: RemoteResponse = { status: 404, body: { detail: { error_code: 'project_not_linked', message: 'not linked' } } };

function transport(linkedAfter: () => boolean) {
  const calls: string[] = [];
  const inner: RemoteTransport = {
    async request(_remote, req: RemoteRequest) {
      calls.push(`${req.method} ${req.path}`);
      return linkedAfter() ? { status: 200, body: { ok: true } } : notLinked;
    },
  };
  return { calls, inner };
}

describe('RelinkingTransport', () => {
  it('re-links an unknown project once and repeats the request', async () => {
    let linked = false;
    const { calls, inner } = transport(() => linked);
    const t = new RelinkingTransport(inner);
    t.relink = async (key) => {
      expect(key).toBe('CLSD');
      linked = true;
    };
    const res = await t.request('archlens', { method: 'GET', path: '/forge/v1/projects/CLSD/ledger' });
    expect(res.status).toBe(200);
    expect(calls).toEqual(['GET /forge/v1/projects/CLSD/ledger', 'GET /forge/v1/projects/CLSD/ledger']);
  });

  it('shares one re-link between concurrent requests', async () => {
    let linked = false;
    let relinks = 0;
    const { inner } = transport(() => linked);
    const t = new RelinkingTransport(inner);
    t.relink = async () => {
      relinks += 1;
      await new Promise((r) => setTimeout(r, 5));
      linked = true;
    };
    await Promise.all([t.request('archlens', { method: 'GET', path: '/forge/v1/projects/A/ledger' }), t.request('archlens', { method: 'GET', path: '/forge/v1/projects/A/baselines' })]);
    expect(relinks).toBe(1);
  });

  it('does not loop when the project is still missing, and ignores other errors and remotes', async () => {
    const { calls, inner } = transport(() => false);
    const t = new RelinkingTransport(inner);
    t.relink = async () => {};
    const res = await t.request('archlens', { method: 'GET', path: '/forge/v1/projects/CLSD/ledger' });
    expect(res.status).toBe(404);
    expect(calls).toHaveLength(2);
    const other = await t.request('adivirtus', { method: 'GET', path: '/forge/v1/projects/CLSD/x' });
    expect(other.status).toBe(404);
    expect(calls).toHaveLength(3);
  });
});
