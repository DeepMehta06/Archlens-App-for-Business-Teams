/** StoragePort on Forge Key-Value Storage (per installation, managed by Atlassian). */
import { kvs, WhereConditions } from '@forge/kvs';
import type { StoragePort } from '../../ports';

export class ForgeStorage implements StoragePort {
  async get<T>(key: string): Promise<T | undefined> {
    return kvs.get<T>(key);
  }

  async set<T>(key: string, value: T): Promise<void> {
    await kvs.set(key, value);
  }

  async delete(key: string): Promise<void> {
    await kvs.delete(key);
  }

  async listByPrefix<T>(prefix: string, limit = 100): Promise<Array<{ key: string; value: T }>> {
    const out: Array<{ key: string; value: T }> = [];
    let cursor: string | undefined;
    do {
      let query = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(Math.min(100, limit - out.length));
      if (cursor) query = query.cursor(cursor);
      const page = await query.getMany<T>();
      out.push(...page.results.map((r) => ({ key: r.key, value: r.value })));
      cursor = page.nextCursor;
    } while (cursor && out.length < limit);
    return out;
  }
}
