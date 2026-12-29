// node test.mjs — old logs load untouched, set ticks keep the saved shape, and Coach obeys the training rules.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import vm from "node:vm";

const app = readFileSync(new URL("index.html", import.meta.url), "utf8")
  .split("<script data-app>")[1].split("</script>")[0]
  .replace(/\}\s*$/, "globalThis.t={st,S,sess,tickSet,setType,addSet,lastFor,coachLog,dayDone,combine,coach,coachBuild,coachUse,coachBack,coachRequest,saveCard:typeof saveCard==='function'?saveCard:null,resetCard:typeof resetCard==='function'?resetCard:null,signIn:()=>{au={at:'x.eyJzdWIiOiJtZSJ9.y',rt:'r',exp:4e12,m:1}}};}");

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
const rules = await import("./supabase/functions/baseline-coach/rules.mjs"), { toPlan, allowed, armPain } = rules;
const failed = [], check = async (name, fn) => { try { await fn() } catch (e) { failed.push(name + ": " + e.message.split("\n")[0]) } };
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

// ---- Upgrade: safety fixes, pre-computed signals, editable goals/context, Neon defaults
const cat2 = [...catalog, ["bstance", "B-stance RDL", "Hips + core"], ["c_2", "Single-leg light RDL", "My exercises"], ["c_3", "Barbell RDL", "My exercises"], ["c_4", "Heavy B-stance RDL", "My exercises"], ["c_5", "Romanian deadlift", "My exercises"],
  ["goblet", "Goblet squat or leg press", "Lift"], ["pulldown", "Lat pulldown", "Lift"], ["incline", "Incline dumbbell press", "Lift"], ["hamseat", "Seated hamstring curl", "Lift"], ["b_mikan", "Regular + reverse Mikan", "Finishing"], ["live", "Live 1v1 / pickup", "Skill"]];
const req2 = (o = {}) => req({ catalog: cat2, ...o });

await check("1 spine filter", () => {
  const ok = allowed(req2());
  assert.ok(ok.has("bstance") && ok.has("c_2"), "light B-stance / single-leg RDL allowed");
  for (const id of ["trap", "backext", "c_1", "c_3", "c_4", "c_5"]) assert.ok(!ok.has(id), id + " stays blocked");
  const r = toPlan(answer([block([lift("bstance", { dose: "3 × 8 heavy barbell" }), lift("split"), lift("csrow")])]), req2({ time: "60 min" }));
  assert.ok(!r.plan.blocks[0].items.some(i => i[0] === "bstance"), "a heavy dose never gets through");
});

await check("2 ball warm-up before lifting", () => {
  const warm = block([{ id: "threes", dose: "6 min" }, { id: "b_mikan", dose: "6 min" }], 12, "w");
  const lifts = block([lift("split"), lift("csrow"), lift("bench")], 30);
  const ids = (r, o) => toPlan(r, req2({ time: "60 min", ...o })).plan.blocks.flatMap(b => b.items.map(i => i[0]));
  assert.deepEqual(ids(answer([warm, lifts])), ["threes", "b_mikan", "split", "csrow", "bench"]);
  for (const o of [{ time: "45 min" }, { place: "Weights only" }, { day: "Saturday" }]) assert.ok(!ids(answer([warm, lifts]), o).includes("threes"), JSON.stringify(o));
  assert.ok(!ids(answer([lifts, warm])).includes("threes"), "after lifting is not a warm-up");
  assert.ok(!ids(answer([block(warm.items, 25, "b"), lifts])).includes("threes"), "a long ball block is a full session");
  const two = [{ date: "2026-12-26", done: ["Slot and wing threes", "Regular + reverse Mikan"] }, { date: "2026-12-23", done: ["Live 1v1 / pickup"] }];
  assert.ok(!ids(answer([warm, lifts]), { log: two }).includes("threes"), "ball target already met");
});

await check("3 computeSignals", () => {
  const s = (w, r, n = 3) => Array.from({ length: n }, () => [w, r, "", true]);
  const day = (date, done, o = {}) => ({ date, done, ...o });
  const log = [
    day("2026-12-07", ["Dumbbell split squat"], { sets: { split: s("25", "8") } }),
    day("2026-12-12", ["Dumbbell split squat"], { sets: { split: s("25", "8") } }),
    day("2026-12-18", ["Slot and wing threes", "Regular + reverse Mikan"]),
    day("2026-12-20", ["Lat pulldown"], { skippedFromPlan: ["Seated hamstring curl"] }),
    day("2026-12-23", ["Slot and wing threes", "Regular + reverse Mikan"]),
    day("2026-12-25", ["Goblet squat or leg press", "Lat pulldown", "Dumbbell bench press"]),
    day("2026-12-27", ["Dumbbell split squat", "Chest-supported dumbbell row", "Incline dumbbell press"], { skippedFromPlan: ["Seated hamstring curl"], notes: { f: "hard", e: 2, p: 1 }, sets: { split: s("25", "8"), csrow: [["40", "12", "f", true]], incline: s("30", "10") } }),
  ];
  const plan = { 1: { blocks: [{ items: [["split", "3 × 8–10 per side", 0, 0, 1], ["csrow", "3 × 10–12", 0, 0, 1], ["incline", "3 × 8–10"], ["hamseat", "3 × 10–12"]] }] } };
  const g = rules.computeSignals(req2({ log, plan, note: "tight hips", deload: true }));
  assert.equal(g.tier1_today.athleteNote, "tight hips");
  assert.equal(g.tier1_today.timeCapMinutes, 20);
  const two = g.tier2_recovery_72h, three = g.tier3_balance_14d, four = Object.fromEntries(g.tier4_progression_28d.map(x => [x.lift, x.state]));
  assert.ok(two.musclesLast48h.includes("back") && two.musclesLast48h.includes("quads/glutes"));
  assert.deepEqual(two.howItWent, [{ daysAgo: 1, rating: "Too hard" }]);
  assert.deepEqual(two.energy1to5, [{ daysAgo: 1, energy: 2 }]);
  assert.equal(two.highEffortSets, 1);
  assert.equal(two.deloadWeek, true);
  assert.equal(two.biometrics, null);
  assert.deepEqual([three.liftDays7, three.ballDays7, three.daysSinceLowerPull, three.daysSinceSquatPush, three.daysSinceBall], [2, 1, 1, 3, 5]);
  assert.ok(three.missedMainOrStarred10d.includes("Seated hamstring curl") && !three.missedMainOrStarred10d.includes("Chest-supported dumbbell row"));
  assert.equal(four["Dumbbell split squat"], "stalled");
  assert.equal(four["Incline dumbbell press"], "ready_to_progress");
  assert.equal(four["Seated hamstring curl"], "avoided");
  const q = rules.prompt(req2({ log, plan, goals: "made-up goal <b>" + "x".repeat(5000), context: "made-up context" }));
  assert.ok(q.indexOf("tier1_today") < q.indexOf("log_sets"), "signals sit above the raw log");
  assert.ok(q.includes("made-up goal b") && q.includes("made-up context") && q.length < 20000, "profile text is sent, cleaned and capped");
});

await check("4 goals and context", async () => {
  assert.ok(T.saveCard && T.resetCard, "no save/reset for the Profile cards");
  const keep = JSON.stringify([st.log, st.done, st.notes]);
  T.saveCard("goals", "made-up goals"); T.saveCard("context", "made-up context");
  assert.equal(JSON.parse(store.pb1).goals, "made-up goals");
  assert.equal(JSON.parse(store.pb1).context, "made-up context");
  assert.equal(JSON.stringify([st.log, st.done, st.notes]), keep, "logs untouched");
  const merged = T.combine({ log: st.log }, JSON.parse(store.pb1));
  assert.equal(merged.goals, "made-up goals");
  assert.equal(T.combine(JSON.parse(store.pb1), { log: {} }).context, "made-up context", "a copy without it keeps ours");
  const again = { ...ctx, document: any(), window: any() }; again.globalThis = again;
  vm.runInNewContext(app, again);
  assert.equal(again.t.st.goals, "made-up goals", "survives a reload");
  assert.equal(T.coachRequest().context, "made-up context");
  T.resetCard("goals"); T.resetCard("context");
  assert.ok(!("goals" in st) && !("context" in st));
  assert.match(T.coachRequest().goals, /Durability/);
  assert.match(T.coachRequest().context, /slant board/);
});

await check("5 Neon at medium or higher", async () => {
  for (const [set, want] of [[undefined, "medium"], ["low", "medium"], ["high", "high"], ["XHIGH", "xhigh"]]) {
    env.GEMINI_THINKING = set;
    assert.equal((await call("Bearer x.a.b")).status, 200);
    assert.match(asked.url, /models\/gemini-4-neon:generateContent$/);
    assert.equal(asked.thinkingConfig.thinkingLevel, want, String(set));
  }
});

await check("6 New Year holiday overrides", () => {
  assert.ok(T.S[4] && T.S[4].note.includes("closes at 12:00 PM"), "Thu Dec 31 keeps Home neck with NYE noon-close note");
  assert.equal(T.S[5], undefined, "Fri Jan 1 has no gym session");
  assert.equal(T.sess(5).t, "Rest day", "Fri Jan 1 is Rest day");
  assert.ok(T.S[6] && /^Lift B/.test(T.S[6].t) && T.S[6].note.includes("moved here from Friday"), "Sat Jan 2 gets Lift B moved from Friday");
});

globalThis.fetch = realFetch;
if (failed.length) { console.log("FAILED\n" + failed.join("\n")); process.exit(1) }
console.log("ok");
