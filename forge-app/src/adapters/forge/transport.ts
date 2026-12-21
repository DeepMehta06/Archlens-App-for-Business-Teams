/** RemoteTransport over Forge Remote. Forge attaches the signed invocation token itself. */
import { invokeRemote } from '@forge/api';
import type { RemoteRequest, RemoteResponse, RemoteTransport } from '../../ports';

export class ForgeRemoteTransport implements RemoteTransport {
  async request(remote: 'archlens' | 'adivirtus', req: RemoteRequest): Promise<RemoteResponse> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (req.body !== undefined) headers['Content-Type'] = 'application/json';
    if (req.idempotencyKey) headers['Idempotency-Key'] = req.idempotencyKey;
    const response = await invokeRemote(remote, {
      path: req.path,
      method: req.method,
      headers,
      body: req.body === undefined ? undefined : JSON.stringify(req.body),
    });
    const text = await response.text();
    let body: unknown = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = { message: text.slice(0, 300) };
    }
    return { status: response.status, body };
  }
}
