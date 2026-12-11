import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openStore } from '../src/db.js';

/** A fresh database in a temp folder. */
export function tempStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mnh-test-'));
  const store = openStore(dir);
  return { store, dir, done: () => { store.close(); fs.rmSync(dir, { recursive: true, force: true }); } };
}

/** A fetch stand-in: routes map "METHOD path" (or a function) to { status, body, headers }. */
export function fakeFetch(handler) {
  const calls = [];
  const fn = async (url, opts = {}) => {
    calls.push({ url: String(url), opts });
    const r = await handler(String(url), opts);
    const headers = new Headers(r.headers || {});
    const body = typeof r.body === 'string' ? r.body : JSON.stringify(r.body ?? {});
    return new Response(body, { status: r.status || 200, headers });
  };
  fn.calls = calls;
  return fn;
}
