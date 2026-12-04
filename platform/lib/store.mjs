// Storage: Netlify Blobs in production (site-wide stores persist across deploys), JSON files for local tests.
import { promises as fs } from 'node:fs';
import path from 'node:path';

export async function makeStore(env = process.env) {
  if (env.MOZANA_DATA_DIR) {
    const root = env.MOZANA_DATA_DIR;
    const file = (ns, key) => path.join(root, ns, encodeURIComponent(key) + '.json');
    return {
      async get(ns, key) { try { return JSON.parse(await fs.readFile(file(ns, key), 'utf8')); } catch { return null; } },
      async set(ns, key, val) { await fs.mkdir(path.join(root, ns), { recursive: true }); await fs.writeFile(file(ns, key), JSON.stringify(val)); },
      async del(ns, key) { try { await fs.unlink(file(ns, key)); } catch { /* absent */ } },
      async list(ns) { try { return (await fs.readdir(path.join(root, ns))).map((f) => decodeURIComponent(f.replace(/\.json$/, ''))); } catch { return []; } },
    };
  }
  const { getStore } = await import('@netlify/blobs');
  const s = (ns) => getStore({ name: ns, consistency: 'strong' });
  return {
    async get(ns, key) { return (await s(ns).get(key, { type: 'json' })) ?? null; },
    async set(ns, key, val) { await s(ns).setJSON(key, val); },
    async del(ns, key) { await s(ns).delete(key); },
    async list(ns) { const r = await s(ns).list(); return r.blobs.map((b) => b.key); },
  };
}
