import { test } from "node:test";
import assert from "node:assert/strict";
import { TheCardAPI, TheCardAPIError } from "../dist/index.js";

const reply = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers });

test("sends the key and query, returns data", async () => {
  let seen;
  const api = new TheCardAPI("k", { fetch: async (url, init) => { seen = { url: String(url), init }; return reply(200, { data: [], pagination: { total: 0 } }); } });
  await api.sales.search({ q: "ohtani", graded: true });
  assert.match(seen.url, /\/api\/v1\/market\/sales\?q=ohtani&graded=true$/);
  assert.equal(seen.init.headers["x-market-api-key"], "k");
});

test("retries 429 then succeeds", async () => {
  let n = 0;
  const api = new TheCardAPI("k", { fetch: async () => (++n < 3 ? reply(429, {}, { "retry-after": "0" }) : reply(200, { data: [1] })) });
  const r = await api.sales.search();
  assert.equal(n, 3); assert.deepEqual(r.data, [1]);
});

test("gives up after maxRetries and throws with status", async () => {
  let n = 0;
  const api = new TheCardAPI("k", { maxRetries: 1, fetch: async () => { n++; return reply(503, { error: "x" }); } });
  await assert.rejects(api.sales.search(), (e) => e instanceof TheCardAPIError && e.status === 503);
  assert.equal(n, 2);
});

test("does not retry 401", async () => {
  let n = 0;
  const api = new TheCardAPI("k", { fetch: async () => { n++; return reply(401, { error: "bad key" }); } });
  await assert.rejects(api.sales.search(), (e) => e.status === 401);
  assert.equal(n, 1);
});

test("iterate follows cursors", async () => {
  const pages = [{ data: [1, 2], pagination: { next_cursor: "c2" } }, { data: [3], pagination: { next_cursor: null } }];
  let i = 0;
  const api = new TheCardAPI("k", { fetch: async () => reply(200, pages[i++]) });
  const out = []; for await (const s of api.sales.iterate()) out.push(s);
  assert.deepEqual(out, [1, 2, 3]);
});
