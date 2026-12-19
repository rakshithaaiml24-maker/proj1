import { handle } from '../../src/api.js';

export default async (req) => {
  if (req.method !== 'POST') return Response.json({ error: 'POST only' }, { status: 405 });
  try {
    return Response.json(await handle(await req.json()));
  } catch (e) {
    return Response.json({ error: e.message }, { status: 400 });
  }
};

export const config = { path: '/api' };
