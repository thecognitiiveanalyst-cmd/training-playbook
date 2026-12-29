// Today's Coach (Pick & Tweak). Signed-in, allow-listed users only; keys never leave the server.
// Secrets: GEMINI_API_KEY, COACH_USER_IDS. Optional: GEMINI_MODEL, GEMINI_THINKING, GOOGLE_HEALTH_CLIENT_ID/SECRET.
import { applyPick, buildCandidates, ENERGY, PICK_SCHEMA, PICK_SYSTEM, pickPrompt, PLACES, TIMES } from "./rules.mjs";
import { getBiometrics } from "../_shared/google-health.mjs";

const ORIGINS = ["https://thecognitiiveanalyst-cmd.github.io", "http://localhost:5178"];
const env = (k: string) => Deno.env.get(k) ?? "";

async function userId(auth: string) {
  if (!auth.startsWith("Bearer ")) return null;
  const r = await fetch(env("SUPABASE_URL") + "/auth/v1/user", { headers: { apikey: env("SUPABASE_ANON_KEY"), Authorization: auth } });
  return r.ok ? (await r.json()).id as string : null;
}

// Never below medium. No other model is ever tried behind your back: a failure is reported, not papered over.
const thinking = () => { const v = env("GEMINI_THINKING").toLowerCase(); return v === "high" || v === "xhigh" ? v : "medium" };

async function ask(text: string, ms: number) {
  const model = env("GEMINI_MODEL") || "gemini-4-neon";
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": env("GEMINI_API_KEY"), "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: PICK_SYSTEM }] },
      contents: [{ role: "user", parts: [{ text }] }],
      generationConfig: { responseMimeType: "application/json", responseSchema: PICK_SCHEMA, thinkingConfig: { thinkingLevel: thinking() } },
    }),
    signal: AbortSignal.timeout(ms),
  });
  if (!r.ok) {
    console.error("gemini", r.status, (await r.text()).slice(0, 300));
    throw r.status === 429 ? "busy" : "model";
  }
  const j = await r.json();
  return JSON.parse((j.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join(""));
}

Deno.serve(async (req: Request) => {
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
  if (!env("COACH_USER_IDS").split(",").map(s => s.trim()).includes(id)) return reply(403, { error: "not-allowed" });
  if (!env("GEMINI_API_KEY")) return reply(503, { error: "nokey" });

  let body;
  try {
    const raw = await req.text();
    if (raw.length > 300_000) return reply(413, { error: "too-big" });
    body = JSON.parse(raw);
  } catch {
    return reply(400, { error: "bad-request" });
  }
  if (!(body.time in TIMES) || !PLACES.includes(body.place) || !ENERGY.includes(body.energy) || !Array.isArray(body.catalog) || !/^\d{4}-\d\d-\d\d$/.test(body.date)) return reply(400, { error: "bad-request" });
  body.note = String(body.note ?? "").slice(0, 200);

  try {
    const gh = env("GOOGLE_HEALTH_CLIENT_ID")
      ? await getBiometrics(id, env, { today: body.date })
      : { status: "unconfigured", biometrics: null, cachedAt: null };
    body.biometrics = gh.biometrics;

    const candidates = buildCandidates(body);
    if (!candidates.length) return reply(502, { error: "no-plan" });
    const question = pickPrompt(body, candidates);
    const pick = await ask(question, 60_000);
    const out = applyPick(pick, body, candidates);
    if (out.thin) return reply(502, { error: "no-plan" });
    return reply(200, { plan: out.plan, biometricsStatus: gh.status, biometrics: gh.biometrics });
  } catch (e) {
    console.error("coach", String(e));
    return reply(e === "busy" ? 429 : e instanceof Error && e.name === "TimeoutError" ? 504 : 502, {
      error: e === "busy" ? "busy" : e instanceof Error && e.name === "TimeoutError" ? "timeout" : "model",
    });
  }
});
