/** Local StoragePort implementations: in-memory (tests) and JSON-file backed (local dev). */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { StoragePort } from '../../ports';

const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

export class MemoryStorage implements StoragePort {
  protected data = new Map<string, unknown>();

  async get<T>(key: string): Promise<T | undefined> {
    return clone(this.data.get(key) as T | undefined);
  }

  async set<T>(key: string, value: T): Promise<void> {
    this.data.set(key, clone(value));
    this.persist();
  }

  async delete(key: string): Promise<void> {
    this.data.delete(key);
    this.persist();
  }

  async listByPrefix<T>(prefix: string, limit = 100): Promise<Array<{ key: string; value: T }>> {
    return [...this.data.entries()]
      .filter(([k]) => k.startsWith(prefix))
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(0, limit)
      .map(([key, value]) => ({ key, value: clone(value as T) }));
  }

  keys(): string[] {
    return [...this.data.keys()];
  }

  protected persist(): void {}
}

export class FileStorage extends MemoryStorage {
  constructor(private readonly path: string) {
    super();
    if (existsSync(path)) this.data = new Map(Object.entries(JSON.parse(readFileSync(path, 'utf8'))));
  }

  protected persist(): void {
    mkdirSync(dirname(this.path), { recursive: true });
    const tmp = `${this.path}.tmp`;
    writeFileSync(tmp, JSON.stringify(Object.fromEntries(this.data), null, 1));
    renameSync(tmp, this.path);
  }
}
