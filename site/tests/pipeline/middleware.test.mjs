import { test } from "node:test";
import assert from "node:assert/strict";
import { onRequest } from "../../functions/pipeline/_middleware.js";

const rodar = (url, env = {}) =>
  onRequest({ request: new Request(url), env, next: async () => new Response("ok", { status: 200 }) });

test("localhost passa", async () => {
  assert.equal((await rodar("http://localhost:8790/pipeline/")).status, 200);
  assert.equal((await rodar("http://127.0.0.1:8790/pipeline/api/meta")).status, 200);
});

test("dominio publico da 404 enquanto nao ha login", async () => {
  const r = await rodar("https://copiloto-criativo.pages.dev/pipeline/api/negocios");
  assert.equal(r.status, 404);
  assert.equal(r.headers.get("cache-control"), "no-store");
});

test("PIPELINE_ABERTO=1 libera explicitamente", async () => {
  assert.equal((await rodar("https://copiloto-criativo.pages.dev/pipeline/", { PIPELINE_ABERTO: "1" })).status, 200);
});
