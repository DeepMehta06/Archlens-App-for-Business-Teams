export interface ApiError {
  code: string;
  message: string;
  retryable?: boolean;
}

export class ApiException extends Error {
  constructor(readonly error: ApiError) {
    super(error.message);
  }
}

type Result<T> = { ok: true; data: T } | { ok: false; error: ApiError };

export const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);

let localAccount = '';
export const setLocalAccount = (id: string) => {
  localAccount = id;
};

export async function api<T = any>(name: string, payload: Record<string, unknown> = {}): Promise<T> {
  let result: Result<T>;
  try {
    if (isLocal) {
      const res = await fetch(`/api/invoke/${name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Local-Account': localAccount },
        body: JSON.stringify({ payload }),
      });
      result = await res.json();
    } else {
      const { invoke } = await import('@forge/bridge');
      result = (await invoke(name, payload)) as Result<T>;
    }
  } catch (err) {
    throw new ApiException({ code: 'network', message: `Could not reach ArchLens: ${(err as Error).message}`, retryable: true });
  }
  if (!result || typeof result !== 'object' || !('ok' in result)) throw new ApiException({ code: 'bad_response', message: 'Unexpected response from ArchLens.' });
  if (!result.ok) throw new ApiException(result.error);
  return result.data;
}

export const newRequestId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;

export async function localContext(): Promise<{ projectKey: string; users: Array<{ accountId: string; displayName: string }> } | null> {
  if (!isLocal) return null;
  try {
    return await (await fetch('/api/local-context')).json();
  } catch {
    return null;
  }
}
