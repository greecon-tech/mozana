// Netlify Function (v2): all /api/* requests. Data lives in Netlify Blobs; see platform/lib.
import { handle } from '../../platform/lib/api.mjs';
import { makeStore } from '../../platform/lib/store.mjs';

export default async (req, context) => {
  const store = await makeStore(process.env);
  return handle(req, { env: process.env, store, ip: context?.ip || req.headers.get('x-nf-client-connection-ip') || '' });
};

export const config = { path: '/api/*' };
