// node test.mjs — old logs load untouched, set ticks keep the saved shape, and Coach obeys the training rules.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import vm from "node:vm";

const app = readFileSync(new URL("index.html", import.meta.url), "utf8")
  .split("<script data-app>")[1].split("</script>")[0]
  .replace(/\}\s*$/, "globalThis.t={st,tickSet,setType,addSet,lastFor,coachLog,dayDone,combine,coach,coachBuild,coachUse,coachBack,signIn:()=>{au={at:'x.eyJzdWIiOiJtZSJ9.y',rt:'r',exp:4e12,m:1}}};}");

// Anything the page asks of the browser answers with itself.
const any = () => new Proxy(function () {}, {
  get: (o, k) => k === Symbol.toPrimitive ? () => 0 : k === "then" ? undefined : k in o && k !== "name" && k !== "length" ? o[k] : (o[k] = any()),
  apply: () => any(),
  construct: () => any(),
});
const old = {
  done: { "2026-12-21:1:split": true, "2026-12-25:w:wake_light": true },
  log: { "2026-12-21": { split: [["25", "8"], ["25", "8"], ["25", "8"]] } },
  notes: { "2026-12-21": { p: 2, t: "note", x: { split: "ok" } } },
  shut: {}, q: "", plan: {}, drills: {}, pv: 3, so: false, ts: 1,
};
const store = { pb1: JSON.stringify(old) };
class Fixed extends Date { constructor(...a) { super(...(a.length ? a : ["2026-12-28T09:00:00"])) } static now() { return new Fixed().getTime() } }
const ctx = {
  document: any(), window: any(), navigator: {}, console,
  localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v }, removeItem: k => { delete store[k] } },
  location: { hash: "", pathname: "/", origin: "http://x" }, history: { replaceState() {} },
  matchMedia: () => ({ matches: true }), scrollTo() {}, addEventListener() {}, Date: Fixed,
  URLSearchParams, AbortSignal, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
  fetch: () => { throw new Error("no network in tests") },
};
ctx.globalThis = ctx;
vm.runInNewContext(app, ctx);
const { st, tickSet, setType, addSet, lastFor, coachLog, dayDone } = ctx.t;
const plain = v => JSON.parse(JSON.stringify(v));

for (const k of ["done", "log", "notes"]) assert.deepEqual(plain(st[k]), old[k], k + " loads untouched");
const ek = "2026-12-28:1:split", sets = () => plain(st.log["2026-12-28"].split);

tickSet(ek, 0);
assert.deepEqual(sets()[0], ["25", "8", null, 1], "a tick copies last time's weight and reps");
assert.ok(!st.done[ek], "one of three sets is not done");
setType(ek, 1, "w");
tickSet(ek, 2);
assert.ok(st.done[ek], "all working sets ticked marks the exercise; the warm-up does not count");
addSet(ek);
assert.ok(!st.done[ek], "an added set reopens it");
setType(ek, 3, "x");
assert.ok(st.done[ek], "removing that set closes it again");
assert.equal(lastFor("split", "2026-12-29").e.length, 2, "records skip warm-up and removed sets");
tickSet(ek, 0); tickSet(ek, 2);
assert.ok(!st.done[ek]);
assert.equal(plain(lastFor("split", "2026-12-28")).day, "2026-12-21");
assert.ok(dayDone("2026-12-21"));
assert.match(JSON.stringify(coachLog()), /Dumbbell split squat 25x8, 25x8, 25x8/);

// ---- Coach: rules, server, then build -> use -> undo in the app (made-up data, mock model)
const { toPlan, allowed, armPain } = await import("./supabase/functions/baseline-coach/rules.mjs");
const catalog = [["split", "Dumbbell split squat", "Lift"], ["csrow", "Chest-supported dumbbell row", "Lift"], ["bench", "Dumbbell bench press", "Lift"],
  ["trap", "Trap-bar deadlift (or goblet squat)", "Lift"], ["backext", "Back extension", "Lift"], ["c_1", "Barbell back squat", "My exercises"],
  ["threes", "Slot and wing threes", "Shooting"], ["heavy", "Heavy ball: 10 stationary drills", "Handling"], ["w_ankle", "Ankle rocks", "Warmup"], ["myo_bowl", "Perfect bowl", "Myofunctional"]];
const req = (o = {}) => ({ date: "2026-12-28", day: "Monday", week: 4, deload: false, time: "20 min", place: "Full YMCA", energy: "Normal", note: "", done: [], plan: {}, bonus: [], log: [], catalog, ...o });
const lift = (id, x = {}) => ({ id, dose: "3 × 8–10", rest_s: 60, ...x });
const answer = blocks => ({ title: "Short <b>lift</b>", why: "Because.", blocks });
const block = (items, minutes = 10, kind = "l") => ({ title: "Lift", minutes, kind, items });

assert.deepEqual([...allowed(req()).keys()].filter(k => ["trap", "backext", "c_1", "myo_bowl"].includes(k)), [], "spine-unsafe and daily items are never offered");
assert.ok(!allowed(req({ place: "Weights only" })).has("threes"));
assert.ok(!allowed(req({ place: "Court only" })).has("split"));
assert.ok(!allowed(req({ place: "Home" })).has("csrow"));
assert.equal(armPain(req({ note: "left elbow is sore" })), 4);
assert.ok(!allowed(req({ note: "arm pain today" })).has("bench"));
assert.ok(!allowed(req({ log: [{ date: "2026-12-27", notes: { p: 7 } }] })).has("threes"), "high logged arm pain: no shooting");

let r = toPlan(answer([block([lift("trap"), lift("made_up"), lift("split", { priority: true }), lift("csrow"), { id: "heavy", dose: "heavy ball jump shots" }])]), req({ time: "60 min" }));
assert.deepEqual(r.plan.blocks.flatMap(b => b.items.map(i => i[0])), ["split", "csrow"]);
assert.deepEqual(r.plan.blocks[0].items[0], ["split", "3 × 8–10", "60 s", [60, 0, 1], 1]);
assert.equal(r.plan.t, "Short blift/b");
r = toPlan(answer([block([lift("split"), lift("csrow")]), block([{ id: "threes", dose: "10 min" }], 10, "b")]), req());
assert.ok(!r.plan.blocks.some(b => b.items.some(i => i[0] === "threes")), "never lifting and ball together");
assert.match(toPlan(answer([block([lift("split")]), block([lift("csrow")])]), req({ energy: "Low" })).plan.blocks[0].items[0][1], /^2 ×/);
const long = answer([block([lift("split", { priority: true }), lift("csrow", { priority: true })], 15), block([lift("bench"), { id: "w_ankle", dose: "20 min" }], 2)]);
assert.ok(toPlan(long, req()).over, "a block cannot claim less time than its timers need");
r = toPlan(long, req(), { trim: true });
assert.ok(!r.over && r.plan.blocks.reduce((a, b) => a + b.min, 0) <= 20, "trimmed to the cap");

// server: strangers are refused, the right user gets a checked plan
const env = { SUPABASE_URL: "https://sb.test", SUPABASE_ANON_KEY: "anon", COACH_USER_IDS: "me", GEMINI_API_KEY: "made-up" };
let serve, modelCalls = 0, asked;
globalThis.Deno = { env: { get: k => env[k] }, serve: f => { serve = f } };
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, o) => {
  if (String(url).includes("/auth/v1/user")) return o.headers.Authorization === "Bearer stranger" ? Response.json({ id: "them" }) : o.headers.Authorization.startsWith("Bearer x.") ? Response.json({ id: "me" }) : new Response("", { status: 401 });
  modelCalls++;
  asked = { url: String(url), ...JSON.parse(o.body).generationConfig };
  return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(answer([block([lift("trap"), lift("split"), lift("csrow")])])) }] } }] });
};
await import("./supabase/functions/baseline-coach/index.ts");
const call = (auth, origin = "http://localhost:5178", body = req(), method = "POST") => serve(new Request("https://f.test", { method, headers: { origin, ...(auth ? { authorization: auth } : {}) }, body: method === "POST" ? JSON.stringify(body) : undefined }));
assert.equal((await call(null)).status, 401);
assert.equal((await call("Bearer junk")).status, 401);
assert.equal((await call("Bearer stranger")).status, 403);
assert.equal((await call("Bearer x.a.b", "https://evil.example")).status, 403);
assert.equal((await call(null, "http://localhost:5178", null, "OPTIONS")).status, 204);
assert.equal((await call("Bearer x.a.b", undefined, req({ time: "3 hours" }))).status, 400);
assert.equal(modelCalls, 0, "no model call for a refused request");

// app: ask -> preview -> use for today -> back to normal plan, weekly plan untouched
const T = ctx.t;
let sent;
ctx.fetch = async (url, o) => { sent = JSON.parse(o.body); return serve(new Request(url, { method: "POST", headers: { origin: "http://localhost:5178", authorization: o.headers.Authorization }, body: o.body })) };
T.signIn();
const plan = JSON.stringify(st.plan), log = JSON.stringify(st.log), done = JSON.stringify(st.done);
T.coach.q = "made-up note"; T.coach.time = "30 min";
await T.coachBuild();
assert.equal(T.coach.msg, "");
assert.match(asked.url, /models\/gemini-helium:generateContent$/);
assert.equal(asked.thinkingConfig.thinkingLevel, "high");
assert.equal(sent.note, "made-up note");
assert.ok(sent.catalog.length > 100 && sent.log.some(d => d.sets?.split), "catalog and raw sets are sent");
assert.ok(!st.day?.["2026-12-28"], "nothing saved until Use for today");
T.coachUse();
assert.equal(st.day["2026-12-28"].blocks[0].items[0][0], "split");
T.coachBack("2026-12-28");
assert.ok(!st.day["2026-12-28"]);
assert.equal(JSON.stringify(st.plan), plan);
assert.equal(JSON.stringify(st.log), log);
assert.deepEqual(JSON.parse(JSON.stringify(Object.keys(st.done).map(k => k.split(":")[2]).sort())), JSON.parse(done) && Object.keys(JSON.parse(done)).map(k => k.split(":")[2]).sort(), "checkmarks survive use + undo");
globalThis.fetch = realFetch;
console.log("ok");
