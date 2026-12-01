const SUPABASE_URL = "https://mhnqtyvwxytppekktvxb.supabase.co";
const SUPABASE_KEY = "sb_publishable_JLWKq6m0g4yB30iIQLE4bg_AkspSDYD";
const PAGES_PROJECT_HOST = "kinecheck-comunicacion-clinica.pages.dev";
const MAX_BODY_BYTES = 8192;

function json(payload, status = 200) {
  return Response.json(payload, {
    status,
    headers: {
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "X-KineCheck-Auth-Project": "staging",
    },
  });
}

function isPreview(request) {
  const hostname = new URL(request.url).hostname.toLowerCase();
  return hostname.endsWith(`.${PAGES_PROJECT_HOST}`) && hostname !== PAGES_PROJECT_HOST;
}

function hasSameOrigin(request) {
  const origin = request.headers.get("Origin");
  return Boolean(origin) && origin === new URL(request.url).origin;
}

async function readRefreshToken(request) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type") || "")) return "";
  const declared = Number(request.headers.get("Content-Length") || 0);
  if (declared > MAX_BODY_BYTES) return "";
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) return "";
  let body;
  try { body = JSON.parse(raw); }
  catch { return ""; }
  const token = typeof body?.refresh_token === "string" ? body.refresh_token : "";
  return token && token.length <= 4096 && !/\s/.test(token) ? token : "";
}

async function proveAcademyOwner(accessToken) {
  const response = await fetch(`${SUPABASE_URL}/functions/v1/academy-admin-review`, {
    method: "POST",
    cache: "no-store",
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ operation: "authorization_probe" }),
    signal: AbortSignal.timeout(10000),
  });
  const access = await response.json().catch(() => ({}));
  return response.ok
    && access.owner === true
    && access.otec?.status === "BLOQUEADA"
    && access.otec?.certificatesEnabled === false;
}

export async function onRequestPost({ request }) {
  if (!isPreview(request)) return json({ message: "Ruta no disponible." }, 404);
  if (!hasSameOrigin(request)) return json({ message: "Origen no permitido." }, 403);
  const refreshToken = await readRefreshToken(request);
  if (!refreshToken) return json({ message: "Sesión renovable no disponible." }, 401);

  try {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      cache: "no-store",
      headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
      signal: AbortSignal.timeout(10000),
    });
    const session = await response.json().catch(() => ({}));
    if (!response.ok || !session?.access_token || !session?.refresh_token) {
      return json({ message: "La sesión de Staging venció. Ingresa nuevamente." }, 401);
    }
    if (!(await proveAcademyOwner(session.access_token))) {
      return json({ message: "La cuenta no conserva autorización de propietario en Academy." }, 403);
    }
    return json({ ...session, project: "staging", owner: true, otec: "BLOQUEADA", certificatesEnabled: false });
  } catch {
    return json({ message: "No fue posible renovar la sesión de Staging." }, 502);
  }
}
