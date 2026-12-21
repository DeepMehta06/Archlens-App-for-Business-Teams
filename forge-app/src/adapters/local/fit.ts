/**
 * LOCAL DEVELOPMENT ONLY: mints Forge-Invocation-Token-shaped JWTs (RS256) with a locally
 * generated key, and an HTTP transport that sends them to the local backends. The backends
 * verify these exactly as they verify real Forge tokens, against the JWKS file written here.
 */
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RemoteRequest, RemoteResponse, RemoteTransport } from '../../ports';

export const LOCAL_APP_ID = 'ari:cloud:ecosystem::app/00000000-0000-4000-8000-00000000loc1';
export const LOCAL_INSTALLATION_ID = 'ari:cloud:ecosystem::installation/local-dev-installation';
const KID = 'archlens-local-dev';

const b64url = (input: Buffer | string) => Buffer.from(input).toString('base64url');

export function ensureLocalKeys(dir: string): { privateKey: KeyObject; jwksPath: string } {
  mkdirSync(dir, { recursive: true });
  const privatePath = join(dir, 'fit-private.pem');
  const jwksPath = join(dir, 'jwks.json');
  if (!existsSync(privatePath)) {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    writeFileSync(privatePath, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  }
  const privateKey = createPrivateKey(readFileSync(privatePath));
  const jwk = createPublicKey(privateKey).export({ format: 'jwk' });
  writeFileSync(jwksPath, JSON.stringify({ keys: [{ ...jwk, kid: KID, alg: 'RS256', use: 'sig' }] }, null, 1));
  return { privateKey, jwksPath };
}

export function mintFit(privateKey: KeyObject, input: { appId?: string; installationId?: string; cloudId?: string; accountId?: string; ttlSeconds?: number }): string {
  const now = Math.floor(Date.now() / 1000);
  const appId = input.appId ?? LOCAL_APP_ID;
  const header = { alg: 'RS256', typ: 'JWT', kid: KID };
  const claims = {
    app: { id: appId, installationId: input.installationId ?? LOCAL_INSTALLATION_ID, environment: { type: 'DEVELOPMENT' } },
    context: { cloudId: input.cloudId ?? 'local-cloud' },
    principal: input.accountId ?? 'local-user',
    aud: appId,
    iss: 'forge/invocation-token',
    iat: now,
    nbf: now,
    exp: now + (input.ttlSeconds ?? 60),
  };
  const signingInput = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(claims))}`;
  return `${signingInput}.${b64url(sign('RSA-SHA256', Buffer.from(signingInput), privateKey))}`;
}

type Identity = { installationId?: string; accountId?: string };

export class LocalHttpTransport implements RemoteTransport {
  constructor(
    private readonly baseUrls: { archlens: string; adivirtus: string },
    private readonly privateKey: KeyObject,
    private readonly identity: Identity | (() => Identity) = {},
    private readonly timeoutMs = 25_000,
  ) {}

  async request(remote: 'archlens' | 'adivirtus', req: RemoteRequest): Promise<RemoteResponse> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      Authorization: `Bearer ${mintFit(this.privateKey, typeof this.identity === 'function' ? this.identity() : this.identity)}`,
    };
    if (req.body !== undefined) headers['Content-Type'] = 'application/json';
    if (req.idempotencyKey) headers['Idempotency-Key'] = req.idempotencyKey;
    const response = await fetch(`${this.baseUrls[remote].replace(/\/$/, '')}${req.path}`, {
      method: req.method,
      headers,
      body: req.body === undefined ? undefined : JSON.stringify(req.body),
      signal: AbortSignal.timeout(this.timeoutMs),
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
