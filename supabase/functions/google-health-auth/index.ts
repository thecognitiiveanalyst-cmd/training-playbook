// Google Health API v4 OAuth handler (Testing mode, personal account only).
// Secrets: GOOGLE_HEALTH_CLIENT_ID, GOOGLE_HEALTH_CLIENT_SECRET, COACH_USER_IDS.
import { deleteIntegration, getBiometrics, GH_SCOPES, readIntegration, upsertIntegration } from "../_shared/google-health.mjs";

const ORIGINS = ["https://thecognitiiveanalyst-cmd.github.io", "http://localhost:5178"];
const RETURN_PREFIXES = ["https://thecognitiiveanalyst-cmd.github.io/training-playbook/", "http://localhost:5178/"];
const env = (k: string) => Deno.env.get(k) ?? "";
const enc = new TextEncoder();
const b64u = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function hmacKey() {
  return await crypto.subtle.importKey("raw", enc.encode(env("SUPABASE_SERVICE_ROLE_KEY") + "|gh-oauth"), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

async function signState(payload: Record<string, unknown>) {
  const data = b64u(enc.encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(), enc.encode(data)));
  return `${data}.${b64u(sig)}`;
}

async function verifyState(token: string) {
  const [data, sig] = token.split(".");
  if (!data || !sig) return null;
  const ok = await crypto.subtle.verify("HMAC", await hmacKey(), unb64u(sig), enc.encode(data)).catch(() => false);
  if (!ok) return null;
  try {
    const p = JSON.parse(new TextDecoder().decode(unb64u(data)));
    if (!p?.uid || !p?.exp || Date.now() > p.exp) return null;
    if (typeof p.returnTo !== "string" || !RETURN_PREFIXES.some((pre) => p.returnTo.startsWith(pre))) return null;
    return p as { uid: string; returnTo: string; exp: number };
  } catch {
    return null;
  }
}

async function userId(auth: string) {
  if (!auth.startsWith("Bearer ")) return null;
  const r = await fetch(env("SUPABASE_URL") + "/auth/v1/user", { headers: { apikey: env("SUPABASE_ANON_KEY"), Authorization: auth } });
  return r.ok ? ((await r.json()).id as string) : null;
}

const allowedUser = (id: string) => env("COACH_USER_IDS").split(",").map((s) => s.trim()).includes(id);
const redirectUri = () => env("SUPABASE_URL") + "/functions/v1/google-health-auth";
const configured = () => !!(env("GOOGLE_HEALTH_CLIENT_ID") && env("GOOGLE_HEALTH_CLIENT_SECRET"));

function finishRedirect(returnTo: string, flag: string) {
  const base = RETURN_PREFIXES.some((pre) => returnTo.startsWith(pre)) ? returnTo : RETURN_PREFIXES[0];
  const sep = base.includes("?") ? "&" : "?";
  const url = `${base.split("#")[0]}${sep}gh=${flag}#profile`;
  return new Response(null, { status: 302, headers: { Location: url } });
}

Deno.serve(async (req: Request) => {
  const url = new URL(req.url);

  // OAuth callback from Google (browser redirect — no CORS header needed)
  if (req.method === "GET") {
    const state = await verifyState(url.searchParams.get("state") ?? "");
    const returnTo = state?.returnTo ?? RETURN_PREFIXES[0];
    if (!state || !allowedUser(state.uid)) return finishRedirect(returnTo, "err");
    if (url.searchParams.get("error")) return finishRedirect(returnTo, "err");
    const code = url.searchParams.get("code");
    if (!code || !configured()) return finishRedirect(returnTo, "err");

    try {
      const tr = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: env("GOOGLE_HEALTH_CLIENT_ID"),
          client_secret: env("GOOGLE_HEALTH_CLIENT_SECRET"),
          redirect_uri: redirectUri(),
          grant_type: "authorization_code",
        }),
        signal: AbortSignal.timeout(10_000),
      });
      const tj = await tr.json().catch(() => ({}));
      if (!tr.ok || !tj.access_token) {
        console.error("gh-token", tr.status, tj.error ?? "");
        return finishRedirect(returnTo, "err");
      }
      const prev = await readIntegration(state.uid, env);
      const refreshToken = tj.refresh_token || prev?.refresh_token || null;
      if (!refreshToken) return finishRedirect(returnTo, "err");

      const ur = await upsertIntegration({
        user_id: state.uid,
        provider: "google_health",
        refresh_token: refreshToken,
        access_token: tj.access_token,
        expires_at: new Date(Date.now() + (Number(tj.expires_in) || 3600) * 1000).toISOString(),
        scopes: tj.scope ?? GH_SCOPES.join(" "),
        status: "connected",
      }, env);
      if (!ur.ok) {
        console.error("gh-upsert", ur.status, (await ur.text().catch(() => "")).slice(0, 200));
        return finishRedirect(returnTo, "err");
      }
      // Best-effort immediate pull so Profile shows metrics right away.
      await getBiometrics(state.uid, env, { force: true }).catch(() => {});
      return finishRedirect(returnTo, "ok");
    } catch (e) {
      console.error("gh-callback", String(e));
      return finishRedirect(returnTo, "err");
    }
  }

  const origin = req.headers.get("origin") ?? "";
  const cors: Record<string, string> = ORIGINS.includes(origin)
    ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", Vary: "Origin" }
    : {};
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

  if (origin && !ORIGINS.includes(origin)) return reply(403, { error: "origin" });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply(405, { error: "method" });

  const id = await userId(req.headers.get("authorization") ?? "");
  if (!id) return reply(401, { error: "signin" });
  if (!allowedUser(id)) return reply(403, { error: "not-allowed" });

  let body: { action?: string; returnTo?: string } = {};
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: "bad-request" });
  }

  if (body.action === "status") {
    const row = await readIntegration(id, env).catch(() => null);
    return reply(200, {
      configured: configured(),
      connected: !!(row && row.refresh_token),
      status: row?.refresh_token ? (row.status || "connected") : "none",
      biometrics: row?.cached_summary ?? null,
      cachedAt: row?.cached_at ?? null,
    });
  }

  if (body.action === "start") {
    if (!configured()) return reply(503, { error: "not-configured" });
    const rawReturn = String(body.returnTo ?? RETURN_PREFIXES[0]).split("#")[0].split("?")[0];
    const returnTo = RETURN_PREFIXES.some((pre) => rawReturn.startsWith(pre)) ? rawReturn : RETURN_PREFIXES[0];
    const state = await signState({ uid: id, returnTo, exp: Date.now() + 15 * 60_000 });
    const authUrl = "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({
      client_id: env("GOOGLE_HEALTH_CLIENT_ID"),
      redirect_uri: redirectUri(),
      response_type: "code",
      scope: GH_SCOPES.join(" "),
      access_type: "offline",
      prompt: "consent",
      include_granted_scopes: "true",
      state,
    });
    return reply(200, { url: authUrl });
  }

  if (body.action === "sync") {
    if (!configured()) return reply(503, { error: "not-configured" });
    const gh = await getBiometrics(id, env, { force: true });
    return reply(200, gh);
  }

  if (body.action === "disconnect") {
    await deleteIntegration(id, env).catch(() => {});
    return reply(200, { ok: true, connected: false, status: "none", biometrics: null });
  }

  return reply(400, { error: "bad-request" });
});
