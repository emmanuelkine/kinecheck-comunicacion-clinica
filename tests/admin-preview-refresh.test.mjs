import assert from "node:assert/strict";
import test from "node:test";
import { onRequestPost } from "../functions/api/admin-preview-refresh.js";

const origin = "https://codex-academy-admin-release.kinecheck-comunicacion-clinica.pages.dev";
const request = ({ url = `${origin}/api/admin-preview-refresh`, requestOrigin = origin, refreshToken = "refresh-token" } = {}) => new Request(url, {
  method: "POST",
  headers: { Origin: requestOrigin, "Content-Type": "application/json" },
  body: JSON.stringify({ refresh_token: refreshToken }),
});

test("session refresh is Preview-only, same-origin and token-bound", async () => {
  assert.equal((await onRequestPost({ request: request({ url: "https://kinecheck.cl/api/admin-preview-refresh", requestOrigin: "https://kinecheck.cl" }) })).status, 404);
  assert.equal((await onRequestPost({ request: request({ requestOrigin: "https://evil.example" }) })).status, 403);
  assert.equal((await onRequestPost({ request: request({ refreshToken: "" }) })).status, 401);
});

test("session refresh returns only a newly proven Staging owner session", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url: String(url), options });
    if (String(url).includes("grant_type=refresh_token")) {
      return Response.json({ access_token: "new-access", refresh_token: "new-refresh", expires_in: 3600 });
    }
    return Response.json({ owner: true, otec: { status: "BLOQUEADA", certificatesEnabled: false } });
  });
  const response = await onRequestPost({ request: request() });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    access_token: "new-access", refresh_token: "new-refresh", expires_in: 3600,
    project: "staging", owner: true, otec: "BLOQUEADA", certificatesEnabled: false,
  });
  assert.equal(calls.length, 2);
  assert.ok(calls.every((call) => call.url.startsWith("https://mhnqtyvwxytppekktvxb.supabase.co/")));
  assert.deepEqual(JSON.parse(calls[0].options.body), { refresh_token: "refresh-token" });
  assert.equal(calls[1].options.headers.Authorization, "Bearer new-access");
});

test("session refresh fails closed when refresh or owner proof fails", async (t) => {
  const refreshFailure = t.mock.method(globalThis, "fetch", async () => Response.json({ error: "invalid_grant" }, { status: 400 }));
  assert.equal((await onRequestPost({ request: request() })).status, 401);
  refreshFailure.mock.restore();

  t.mock.method(globalThis, "fetch", async (url) => String(url).includes("grant_type=refresh_token")
    ? Response.json({ access_token: "new-access", refresh_token: "new-refresh" })
    : Response.json({ owner: false }, { status: 403 }));
  assert.equal((await onRequestPost({ request: request() })).status, 403);
});
