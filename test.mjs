// node test.mjs — old logs load untouched, set ticks keep the saved shape, and Coach obeys the training rules.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import vm from "node:vm";

const app = readFileSync(new URL("index.html", import.meta.url), "utf8")
  .split("<script data-app>")[1].split("</script>")[0]
  .replace(/\}\s*$/, "globalThis.t={st,D,S,S0,BONUS,FAMILIAR,isVisibleEx,libList,pickRows,profileMain,HIPS,spec,exHTML,logMain,workoutMain,find,openDay,toggleMute,isBallSess,isLiftSess,hipDay,cue,startS,sessHasWork,dropWorkout,askDrop,dockUpd,CO_PACKS,CO_DRILLS,co,coPick,calloutSheet,startCallout,stopCallout,openDetail,detPage,setAc:x=>{ac=x},setSel:v=>{sel=v},setView:v=>{view=v},sess,tickSet,setType,addSet,lastFor,coachLog,dayDone,combine,coach,coachBuild,coachUse,coachBack,coachRequest,setPref,setPrefNote,gh,saveCard:typeof saveCard==='function'?saveCard:null,resetCard:typeof resetCard==='function'?resetCard:null,signIn:()=>{au={at:'x.eyJzdWIiOiJtZSJ9.y',rt:'r',exp:4e12,m:1}}};}");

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
  const pickReply = { pick: "lift_a", title: "Short <b>lift</b>", why: "Because.", swaps: [{ replace: "csrow", with: "trap" }], doseEdits: [], drop: [], add: [] };
  return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(pickReply) }] } }] });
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
assert.ok(sent.catalog.length >= 45 && sent.catalog.length <= 80 && sent.log.some(d => d.sets?.split), "Fundamentals catalog and raw sets are sent");
assert.ok(!st.day?.["2026-12-28"], "nothing saved until Use for today");
T.coachUse();
assert.ok(st.day["2026-12-28"].blocks.flatMap(b => b.items.map(i => i[0])).includes("split"));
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

await check("2 strict separation: no ball warm-up on lift days", () => {
  const warm = block([{ id: "threes", dose: "6 min" }, { id: "b_mikan", dose: "6 min" }], 12, "w");
  const lifts = block([lift("split"), lift("csrow"), lift("bench")], 30);
  const ids = (r, o) => toPlan(r, req2({ time: "60 min", ...o })).plan.blocks.flatMap(b => b.items.map(i => i[0]));
  for (const o of [{}, { time: "45 min" }, { place: "Weights only" }, { day: "Saturday" }]) {
    const out = ids(answer([warm, lifts]), o);
    assert.ok(!out.includes("threes") && !out.includes("b_mikan"), "no court items allowed alongside lifts: " + JSON.stringify(o));
    assert.ok(out.includes("split"), "lifts preserved");
  }
  const ballMain = block([{ id: "threes", dose: "10 min" }, { id: "b_mikan", dose: "10 min" }, { id: "live", dose: "15 min" }], 35, "b");
  const withLegs = ids(answer([ballMain, block([lift("bstance"), lift("split")], 15, "l")]), { time: "60 min" });
  assert.ok(!withLegs.includes("bstance") && !withLegs.includes("split"), "no leg lifts allowed alongside basketball");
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

await check("7 Pick & Tweak", () => {
  const fullReq = JSON.parse(JSON.stringify(T.coachRequest()));
  const cands = rules.buildCandidates({ ...fullReq, time: "60 min", place: "Full YMCA", energy: "Normal", prefs: { split: { r: 2, n: "favorite opener" }, csrow: { r: -1, n: "boring today" } } });
  assert.ok(cands.length >= 3, "multiple candidates built for Full YMCA");
  assert.ok(cands.some(c => c.id === "lift_a") && cands.some(c => c.id === "ball_a"));
  const painCands = rules.buildCandidates({ ...fullReq, time: "45 min", place: "Full YMCA", energy: "Normal", note: "arm pain today" });
  assert.ok(painCands.some(c => c.id === "lower_arm_sparing"), "arm pain adds arm-sparing lower candidate");
  const homeCands = rules.buildCandidates({ ...fullReq, time: "20 min", place: "Home", energy: "Normal" });
  assert.ok(homeCands.length >= 2 && homeCands.every(c => c.min <= 20), "home candidates fit 20 min cap");

  // Compact prompt stays well under 8,000 chars even with a full 28-day log + 140-item catalog
  const log28 = Array.from({ length: 28 }, (_, i) => ({
    date: `2026-12-${String(Math.max(1, 28 - i)).padStart(2, "0")}`,
    done: ["Dumbbell split squat", "Chest-supported dumbbell row", "Incline dumbbell press"],
    sets: { split: [["25", "8", "", 1], ["25", "8", "", 1], ["25", "8", "", 1]] },
    notes: { t: "solid workout ".repeat(4), e: 4, f: "right" },
  }));
  const pp = rules.pickPrompt({ ...fullReq, time: "60 min", log: log28, prefs: { split: { r: 2 }, csrow: { r: -1, n: "meh" } } }, cands);
  assert.ok(pp.length < 8000, `pickPrompt too large: ${pp.length}`);
  assert.ok(pp.includes("split:") && pp.includes("[fav]") && pp.includes("[dislike]"), "preference tags appear inline");

  // applyPick blocks spine-unsafe swaps, ignores legacy ballWarmup, blocks legs on ball days, and preserves why up to 520 chars
  const longWhy = "Tier 3 balance drives today's pick because you have 2 lift days and 0 ball days in 7 days. " + "Every signal is green and balanced. ".repeat(9) + "Final sentence stays intact.";
  const picked = rules.applyPick({
    pick: "lift_a", title: "Lift A tweaked", why: longWhy, ballWarmup: true,
    swaps: [{ replace: "csrow", with: "trap" }, { replace: "incline", with: "legpress", dose: "3 × 10" }, { replace: "hamseat", with: "b_mikan" }],
    doseEdits: [{ id: "split", dose: "3 × 9 per side" }],
    drop: ["wipe"],
    add: [{ id: "pallof", dose: "2 × 10 per side" }, { id: "threes", dose: "10 min" }],
  }, { ...fullReq, time: "60 min", place: "Full YMCA", day: "Monday", log: [] }, cands);
  const allIds = picked.plan.blocks.flatMap(b => b.items.map(i => i[0]));
  assert.ok(!allIds.includes("trap"), "spine-unsafe swap blocked");
  assert.ok(allIds.includes("csrow"), "original kept when swap rejected");
  assert.ok(allIds.includes("legpress") && !allIds.includes("incline"), "valid swap applied");
  assert.ok(!allIds.includes("b_mikan") && !allIds.includes("threes"), "no basketball items ever added to lift day");
  assert.ok(!allIds.includes("wipe"), "drop applied");
  assert.notEqual(picked.plan.blocks[0].t, "Easy court warm-up", "no ball warm-up prepended");
  assert.ok(picked.plan.blocks.reduce((a, b) => a + b.min, 0) <= 60, "total minutes <= cap");
  assert.ok(picked.plan.why.length > 320 && picked.plan.why.endsWith("."), "why does not truncate mid-word at 320 chars");
  assert.ok(!picked.over && !picked.thin);

  // Basketball candidate blocks any leg/lift/jump swaps or additions
  const ballPick = rules.applyPick({
    pick: "ball_a", title: "Ball A tweaked", why: "Court balance.",
    swaps: [{ replace: "b_mikan", with: "split" }, { replace: "h_hang", with: "bstance" }],
    add: [{ id: "thrust", dose: "3 × 10" }, { id: "boxjump", dose: "4 × 5" }],
  }, { ...fullReq, time: "90 min", place: "Full YMCA", day: "Wednesday", log: [] }, cands);
  const ballIds = ballPick.plan.blocks.flatMap(b => b.items.map(i => i[0]));
  for (const leg of ["split", "bstance", "thrust", "boxjump"]) assert.ok(!ballIds.includes(leg), `${leg} blocked on ball day`);
});

await check("8 Exercise preferences", () => {
  T.setPref("split", 2);
  T.setPrefNote("split", "love starting with this <b>move</b>");
  T.setPref("csrow", -1);
  T.setPrefNote("csrow", "feels boring lately");
  T.setPref("bench", -2);
  assert.equal(JSON.parse(store.pb1).prefs.split.r, 2);
  assert.equal(JSON.parse(store.pb1).prefs.split.n, "love starting with this bmove/b");
  assert.equal(T.combine({ log: st.log }, JSON.parse(store.pb1)).prefs.csrow.r, -1);
  assert.equal(T.coachRequest().prefs.bench.r, -2);

  const gNorm = rules.computeSignals(req2({ energy: "Normal", prefs: st.prefs }));
  assert.equal(gNorm.preferences.favorites[0].id, "split");
  assert.equal(gNorm.preferences.dislikes[0].note, "feels boring lately");
  assert.equal(gNorm.preferences.strongDislikes[0].id, "bench");
  assert.equal(gNorm.preferences.maxDislikedToday, 2);
  assert.equal(rules.computeSignals(req2({ energy: "Low", prefs: st.prefs })).preferences.maxDislikedToday, 1);
  assert.equal(rules.computeSignals(req2({ energy: "High", prefs: st.prefs })).preferences.maxDislikedToday, 3);
  assert.equal(rules.computeSignals(req2({ energy: "High", biometrics: { flag: "low_sleep" }, prefs: st.prefs })).preferences.maxDislikedToday, 1);

  T.setPref("bench", -2); // toggle off
  assert.ok(!("bench" in (st.prefs || {})), "toggling rating off removes empty entry");
  T.setPref("split", 2); T.setPrefNote("split", ""); T.setPref("csrow", -1); T.setPrefNote("csrow", "");
  assert.ok(!("split" in (st.prefs || {})) && !("csrow" in (st.prefs || {})));
});

await check("9 Google Health v4 parser", async () => {
  const ghMod = await import("./supabase/functions/_shared/google-health.mjs");
  const urls = ghMod.buildHealthUrls("2026-12-29");
  assert.ok(urls.sleep.includes("/dataTypes/sleep/dataPoints:reconcile"));
  assert.ok(decodeURIComponent(urls.sleep).includes('sleep.interval.civil_end_time >= "2026-12-22" AND sleep.interval.civil_end_time < "2026-12-30"'));
  assert.ok(urls.hrv.includes("/dataTypes/daily-heart-rate-variability/dataPoints"));
  assert.ok(decodeURIComponent(urls.rhr).includes("daily_resting_heart_rate.date >="));

  const s = ghMod.summarizeHealth({
    today: "2026-12-29",
    sleepJson: { dataPoints: [
      { sleep: { metadata: { mainSleep: true }, interval: { civilEndTime: "2026-12-29T07:00:00" }, minutesAsleep: "360", sleepSummary: { stageSummaries: [{ type: "DEEP", minutes: "55" }, { type: "REM", minutes: "80" }] } } },
      { sleep: { metadata: { mainSleep: true }, interval: { civilEndTime: "2026-12-28T07:00:00" }, minutesAsleep: "460" } },
      { sleep: { metadata: { mainSleep: false }, interval: { civilEndTime: "2026-12-28T15:00:00" }, minutesAsleep: "30" } },
    ] },
    hrvJson: { dataPoints: [
      { dailyHeartRateVariability: { date: { year: 2026, month: 12, day: 29 }, averageHeartRateVariabilityMilliseconds: 32 } },
      { dailyHeartRateVariability: { date: { year: 2026, month: 12, day: 28 }, averageHeartRateVariabilityMilliseconds: 45 } },
      { dailyHeartRateVariability: { date: { year: 2026, month: 12, day: 27 }, averageHeartRateVariabilityMilliseconds: 46 } },
    ] },
    rhrJson: { dataPoints: [
      { dailyRestingHeartRate: { date: { year: 2026, month: 12, day: 29 }, beatsPerMinute: "66" } },
      { dailyRestingHeartRate: { date: { year: 2026, month: 12, day: 28 }, beatsPerMinute: "59" } },
      { dailyRestingHeartRate: { date: { year: 2026, month: 12, day: 27 }, beatsPerMinute: "60" } },
    ] },
  });
  assert.equal(s.lastNightSleepHrs, 6);
  assert.equal(s.lastNightDeepMin, 55);
  assert.equal(s.lastNightRemMin, 80);
  assert.equal(s.counts.sleep, 2, "nap excluded");
  assert.equal(s.latestHrvMs, 32);
  assert.equal(s.latestRhrBpm, 66);
  assert.ok(s.flag.includes("low_sleep") && s.flag.includes("low_hrv") && s.flag.includes("high_rhr"));
  assert.equal(ghMod.summarizeHealth({ sleepJson: {}, hrvJson: {}, rhrJson: {} }), null);
});

await check("10 Coach error messages", async () => {
  ctx.navigator.onLine = true;
  ctx.fetch = async () => { const e = new Error("timeout"); e.name = "TimeoutError"; throw e };
  await T.coachBuild();
  assert.match(T.coach.msg, /took too long/i);

  ctx.fetch = async () => { throw new TypeError("Failed to fetch") };
  await T.coachBuild();
  assert.match(T.coach.msg, /Connection dropped/i);

  ctx.navigator.onLine = false;
  await T.coachBuild();
  assert.match(T.coach.msg, /Offline/i);
  ctx.navigator.onLine = true;
});

await check("11 Myofunctional removed cleanly", () => {
  assert.equal(Object.keys(T.D).filter(id => id.startsWith("myo_")).length, 0, "no myo_ entries in D");
  assert.equal(Object.values(T.D).filter(v => /myofunctional/i.test(v.c)).length, 0, "no Myofunctional category");
  const wm = T.workoutMain();
  assert.ok(wm.includes("Every day (2)"), "Every day shows 2 items");
  assert.ok(!/myofunctional/i.test(wm), "no Myofunctional in workoutMain");
  T.setSel(2); T.setView("log");
  const lm = T.logMain();
  assert.ok(!/myofunctional/i.test(lm), "no Myofunctional in logMain");
  st.done["2026-12-20:m:myo_bowl"] = true;
  assert.equal(dayDone("2026-12-20"), false, "legacy :m: checkmark does not count as a gym day");
  delete st.done["2026-12-20:m:myo_bowl"];
});

await check("12 Multi-set & single-target rows", () => {
  // Multi-set timed / reps / breath items
  assert.deepEqual(plain(T.spec("rkc", "3 × 20–30 s")), { mode: "sets", n: 3, each: "20–30 s" });
  assert.deepEqual(plain(T.spec("carry", "3 × 30 s per side")), { mode: "sets", n: 3, each: "30 s per side" });
  assert.deepEqual(plain(T.spec("hang", "2 × 30–45 s")), { mode: "sets", n: 2, each: "30–45 s" });
  assert.deepEqual(plain(T.spec("couch", "2 × 45–60 s per side")), { mode: "sets", n: 2, each: "45–60 s per side" });
  assert.deepEqual(plain(T.spec("hip9090", "2–3 × 5 breaths")), { mode: "sets", n: 2, each: "5 breaths" });
  assert.deepEqual(plain(T.spec("wallslide", "2 × 8")), { mode: "sets", n: 2, each: "8 reps" });

  // Multi-set weighted items (including Hips + core weighted moves and Neck)
  assert.equal(T.spec("deadbug", "3 × 6–8 per side").mode, "weight");
  assert.equal(T.spec("thrust", "3 × 8–12, 2 s hold").mode, "weight");
  assert.equal(T.spec("bstance", "3 × 8–10 per side").mode, "weight");
  assert.equal(T.spec("n_ext", "A · 2 × 15–20").mode, "weight");

  // Single-target items
  for (const [id, dose] of [["cool", "5 min"], ["habreath", "5 breaths"], ["w_band", "8 + 1 × 10"], ["retreat", "6 min · 40s on / 20s off × 6"]]) {
    assert.equal(T.spec(id, dose), null, `${id} should be single-target`);
  }

  // Rendered RKC plank HTML has 3 checkboxes and per-set target (not "3 × 20–30 s" inside a row)
  const rkcHtml = T.exHTML(["rkc", "3 × 20–30 s"], "2026-12-29", "h");
  assert.equal((rkcHtml.match(/data-ck="2026-12-29:h:rkc\|/g) || []).length, 3, "3 set checkboxes for RKC plank");
  assert.ok(!rkcHtml.includes("<span>3 × 20–30 s</span>"), "row target must not repeat 3 ×");
  assert.equal((rkcHtml.match(/<span>20–30 s<\/span>/g) || []).length, 3, "each row shows 20–30 s");

  // Single-target HTML uses tg1 with no bogus Set 1 column
  const coolHtml = T.exHTML(["cool", "5 min"], "2026-12-30", "4");
  assert.ok(coolHtml.includes("grid tg1"), "single-target uses tg1");
  assert.ok(!coolHtml.includes("<span>Set</span>") && !coolHtml.includes('<span class="sn">1</span>'), "no Set 1 header/cell");

  // Ticking RKC plank sets updates done accurately and never marks a rest day as a gym day
  const rk = "2026-12-26:h:rkc";
  tickSet(rk, 0);
  assert.ok(!st.done[rk], "1/3 sets does not complete RKC plank");
  assert.equal(dayDone("2026-12-26"), false, "partial Hips + core log does not count as gym day");
  tickSet(rk, 1); tickSet(rk, 2);
  assert.ok(st.done[rk], "3/3 sets completes RKC plank");
  assert.equal(dayDone("2026-12-26"), false, "full Hips + core log still does not count as gym day");
  delete st.done[rk]; delete st.log["2026-12-26"];
});

await check("13 Cooldown always after Hips + core", () => {
  // Wed Ball A (Cooldown), Sun Ball B (Cooldown), Mon Lift A (Buffer), Sat/Fri Lift B (Buffer)
  for (const [dw, tail] of [[3, "Cooldown"], [0, "Cooldown"], [1, "Buffer"], [6, "Buffer"]]) {
    T.setSel(dw); T.setView("log");
    const lm = T.logMain();
    const hIdx = lm.indexOf('id="bh"');
    const cIdx = lm.indexOf(`<h2>${tail}`);
    assert.ok(hIdx > 0 && cIdx > 0 && hIdx < cIdx, `day ${dw}: Hips + core (${hIdx}) must come before ${tail} (${cIdx})`);
  }

  // Coach home_neck_mob splits walk into trailing Cooldown walk block
  const fullReq = JSON.parse(JSON.stringify(T.coachRequest()));
  const homeCands = rules.buildCandidates({ ...fullReq, time: "60 min", place: "Home", energy: "Normal" });
  const neck = homeCands.find(c => c.id === "home_neck_mob");
  assert.ok(neck, "home_neck_mob candidate exists");
  assert.equal(neck.blocks[neck.blocks.length - 1].t, "Cooldown walk", "walk sits in final Cooldown walk block");
  assert.ok(neck.blocks[neck.blocks.length - 1].items.some(it => it[0] === "walk"));

  // applyPick adding "cool" places it in the trailing Cooldown block
  const ymcaCands = rules.buildCandidates({ ...fullReq, time: "60 min", place: "Full YMCA", energy: "Normal" });
  const picked = rules.applyPick({ pick: "lift_a", title: "Lift A + cool", why: "Test.", add: [{ id: "cool", dose: "5 min" }] }, { ...fullReq, time: "60 min", place: "Full YMCA" }, ymcaCands);
  const lastBlk = picked.plan.blocks[picked.plan.blocks.length - 1];
  assert.ok(/cool|buffer|walk/i.test(lastBlk.t) && lastBlk.items.some(it => it[0] === "cool"), "added cool sits in final cooldown block");

  // Render Tuesday with home_neck_mob override: Hips + core appears before Cooldown walk
  st.day = st.day || {};
  st.day["2026-12-29"] = neck;
  T.setSel(2); T.setView("log");
  const lm = T.logMain();
  assert.ok(lm.indexOf('id="bh"') > 0 && lm.indexOf('id="bh"') < lm.indexOf("<h2>Cooldown walk"), "Tuesday Coach plan: Hips + core before Cooldown walk");
  delete st.day["2026-12-29"];
});

await check("14 UI leg/ball separation, mute toggle & QA polish", () => {
  // Monday normally has Lift A; overriding Monday with Ball A must hide leg hip thrust / B-stance RDL
  const thrust = T.HIPS.find(it => it[0] === "thrust"), bstance = T.HIPS.find(it => it[0] === "bstance");
  assert.ok(T.hipDay(thrust, 1) && T.hipDay(bstance, 1), "Lift A weekday shows hip thrust and B-stance RDL");
  st.day = st.day || {};
  st.day["2026-12-28"] = T.S0[3]; // override Mon with Ball A
  assert.ok(!T.hipDay(thrust, 1) && !T.hipDay(bstance, 1), "Coach Basketball override hides leg lifts from Hips + core");
  delete st.day["2026-12-28"];

  // Ball B cleanup and Wed court label
  assert.ok(!T.S0[0].blocks.some(b => b.k === "l"), "Ball B has zero lift-kind blocks");
  assert.ok(!/late legs/i.test(JSON.stringify(T.S0[0])), "Ball B removes Late legs label");
  assert.equal(T.S0[3].court, "Gym A or B", "Wed Ball A specifies court");

  // App-wide mute toggle persists in pb1 and silences Web Audio oscillators
  let oscCalls = 0;
  T.setAc({ currentTime: 0, destination: {}, createOscillator: () => { oscCalls++; return { frequency: {}, type: "", connect: () => ({ connect: () => {} }), start() {}, stop() {} } }, createGain: () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: () => ({}) }) });
  T.toggleMute();
  assert.equal(JSON.parse(store.pb1).mute, true, "mute persists in pb1");
  T.cue("go");
  assert.equal(oscCalls, 0, "muted cue creates zero oscillators");
  T.toggleMute();
  assert.equal(JSON.parse(store.pb1).mute, false, "unmute persists in pb1");
  T.cue("go");
  assert.ok(oscCalls > 0, "unmuted cue plays oscillators");

  // ★ 20-min only toggle updates card duration copy
  st.so = true;
  const wm = T.workoutMain();
  assert.ok(wm.includes("~20 min · ★ only"), "20-min filter updates card duration");
  st.so = false;
});

await check("15 Cancel / delete running workout", () => {
  // (a) empty Quick workout cancels in 1 tap via askDrop() and removes empty override
  const k = "2026-12-28";
  const prevLog = st.log[k], prevNotes = st.notes[k], prevDone = Object.entries(st.done).filter(([d]) => d.startsWith(k + ":"));
  delete st.log[k]; delete st.notes[k]; prevDone.forEach(([d]) => delete st.done[d]);
  st.day = st.day || {};
  st.day[k] = { t: "Quick workout", court: "", note: "", blocks: [{ t: "Workout", min: 45, k: "l", items: [] }] };
  T.setSel(1); T.setView("log");
  T.startS(true);
  assert.ok(st.sess && !T.sessHasWork(st.sess), "empty Quick workout has no work");
  T.askDrop();
  assert.equal(st.sess, undefined, "1-tap cancel clears st.sess");
  assert.equal(st.day[k], undefined, "empty Quick workout override removed");

  // (b) running workout with logged sets + Wake-up + Hips+core checks
  T.setSel(1); T.setView("log");
  T.startS(true);
  st.done[k + ":1:split"] = true;
  st.done[k + ":w:wake_light"] = true;
  st.done[k + ":h:habreath"] = true;
  st.log[k] = { split: [["25", "8", null, 1], ["25", "8", null, 1]] };
  st.notes[k] = { d: 1200, t: "keep my text note" };
  assert.ok(T.sessHasWork(st.sess), "logged sets count as work");

  // keep mode stops timer and keeps logs/checks
  T.dropWorkout("keep");
  assert.equal(st.sess, undefined, "keep clears st.sess");
  assert.ok(st.done[k + ":1:split"] && st.log[k]?.split, "keep preserves workout checks and sets");

  // wipe mode clears workout checks, workout logs, and notes.d while preserving :w: and :h:
  T.setSel(1); T.setView("log");
  T.startS(true);
  T.dropWorkout("wipe");
  assert.equal(st.sess, undefined, "wipe clears st.sess");
  assert.equal(st.done[k + ":1:split"], undefined, "wipe removes workout checkmark");
  assert.equal(st.log[k]?.split, undefined, "wipe removes workout sets");
  assert.equal(st.notes[k]?.d, undefined, "wipe removes workout duration");
  assert.equal(st.notes[k]?.t, "keep my text note", "wipe preserves user text note");
  assert.equal(st.done[k + ":w:wake_light"], true, "wipe preserves Wake-up check");
  assert.equal(st.done[k + ":h:habreath"], true, "wipe preserves Hips+core check");

  // clean up and restore prior test keys
  delete st.done[k + ":w:wake_light"];
  delete st.done[k + ":h:habreath"];
  if (prevLog) st.log[k] = prevLog; else delete st.log[k];
  if (prevNotes) st.notes[k] = prevNotes; else delete st.notes[k];
  prevDone.forEach(([d, v]) => { st.done[d] = v; });
});

await check("16 Random Callout trainer & offline Adam audio", async () => {
  const { statSync } = await import("node:fs");
  const words = ["red", "blue", "green", "yellow", "left", "right", "stop", "back", "one", "two", "three", "four", "ready", "go", "rest", "done"];
  assert.deepEqual(Object.keys(T.CO_PACKS).sort(), ["colors", "dirs", "nums"]);
  assert.ok(T.CO_DRILLS.rr_attack && T.CO_DRILLS.rr_call);

  // coPick: 500 draws never repeat 3x in a row, hit all 4 items, allow occasional 2x
  const items = T.CO_PACKS.colors.items, hist = [], seen = new Set();
  let twos = 0;
  for (let i = 0; i < 500; i++) {
    const pick = T.coPick(items, hist);
    seen.add(pick.id);
    if (hist.length >= 2 && hist[hist.length - 1] === pick.id && hist[hist.length - 2] === pick.id) {
      assert.fail("coPick repeated 3x in a row: " + pick.id);
    }
    if (hist.length >= 1 && hist[hist.length - 1] === pick.id) twos++;
    hist.push(pick.id);
  }
  assert.equal(seen.size, 4, "all 4 colors picked");
  assert.ok(twos > 0, "allows occasional 2x repeat");

  // Entry points rendered properly
  const wm = T.workoutMain();
  assert.ok(wm.includes("Empty Workout") && wm.includes("Random Callout") && wm.includes('data-callout="open"'));
  const atkHtml = T.exHTML(["rr_attack", "8 min · 40s on / 20s off × 8", 0, [40, 20, 8], 1], "2027-01-03", "2");
  const callHtml = T.exHTML(["rr_call", "5 min · 30s on / 30s off × 5", 0, [30, 30, 5], 1], "2026-12-30", "1");
  assert.ok(atkHtml.includes('data-callout="rr_attack"'), "rr_attack launches Random Callout");
  assert.ok(callHtml.includes('data-callout="rr_call"'), "rr_call launches Random Callout");
  T.openDetail("rr_attack");
  assert.ok(T.detPage().includes("Open Random Callout") && T.detPage().includes('data-callout="rr_attack"'));

  // All 16 MP3s exist (> 1 KB) and sw.js bumps to pb-v37 precaching all 16
  for (const w of words) {
    const sz = statSync(new URL(`audio/${w}.mp3`, import.meta.url)).size;
    assert.ok(sz > 1000, `audio/${w}.mp3 too small: ${sz}`);
  }
  const sw = readFileSync(new URL("sw.js", import.meta.url), "utf8");
  const verM = sw.match(/const V = 'pb-v(\d+)'/);
  assert.ok(verM && Number(verM[1]) >= 37, "sw.js must be pb-v37 or newer");
  for (const w of words) assert.ok(sw.includes(`'audio/${w}.mp3'`), `sw.js missing audio/${w}.mp3`);

  // Lifecycle: startCallout + stopCallout clean up without errors
  T.calloutSheet("rr_attack");
  assert.equal(T.co.pack, "colors");
  assert.equal(T.co.fmt, "40-20-8");
  T.startCallout();
  assert.equal(T.co.on, true);
  assert.equal(T.co.phase, "lead");
  T.stopCallout();
  assert.equal(T.co.on, false);
  assert.equal(T.co.phase, "idle");
});

await check("17 Fundamentals-only roster & Coach enforcement", () => {
  const F = T.FAMILIAR;
  // Every default weekday & bonus item must be in FAMILIAR
  for (const [dw, s] of Object.entries(T.S0)) {
    for (const b of s.blocks) for (const it of b.items) {
      assert.ok(F.has(it[0]), `S0[${dw}] item ${it[0]} not in FAMILIAR`);
    }
  }
  for (const b of T.BONUS) {
    for (const it of b.items) {
      assert.ok(F.has(it[0]), `BONUS ${b.t} item ${it[0]} not in FAMILIAR`);
    }
  }

  // Unfamiliar drills hidden by default in libList() & coachRequest().catalog
  const hidden = ["zb_cal", "zb_full", "h_swivel", "patrick", "copen", "tennis", "boxjump", "b_sfsh", "tired_fin", "midclus"];
  const lib = T.libList();
  const catIds = new Set(T.coachRequest().catalog.map(x => x[0]));
  for (const id of hidden) {
    assert.ok(!catIds.has(id), `${id} should be hidden from Coach catalog`);
    assert.ok(!lib.includes(`data-ex="${id}"`), `${id} should be hidden from libList`);
  }

  // Core fundamentals remain visible
  const core = ["split", "goblet", "bench", "ohp", "arms", "w_form", "ft_shoot", "threes", "elbow12", "otd_shoot", "heavy", "fczig", "h_walk", "retreat", "h_hang", "b_mikan", "layup_drive", "b_upunder", "prohop", "jab", "rip", "rr_call", "rr_attack", "live"];
  for (const id of core) {
    assert.ok(catIds.has(id), `${id} must remain in Coach catalog`);
    assert.ok(lib.includes(`data-ex="${id}"`), `${id} must remain in libList`);
  }

  // Coach buildCandidates & applyPick strictly stay inside FAMILIAR even if model tries to swap unfamiliar drills
  const fullReq = JSON.parse(JSON.stringify(T.coachRequest()));
  for (const place of ["Full YMCA", "Weights only", "Court only", "Home"]) {
    const cands = rules.buildCandidates({ ...fullReq, time: "60 min", place, energy: "Normal" });
    for (const c of cands) {
      for (const b of c.blocks) for (const it of b.items) {
        assert.ok(F.has(it[0]), `Candidate ${c.id} (${place}) leaked non-familiar ${it[0]}`);
      }
      const picked = rules.applyPick({
        pick: c.id, title: "Test", why: "Test.",
        swaps: [{ replace: c.blocks[0].items[0][0], with: "zb_cal" }, { replace: c.blocks[0].items[0][0], with: "patrick" }],
        add: [{ id: "copen", dose: "2 × 20 s" }],
      }, { ...fullReq, time: "60 min", place, energy: "Normal" }, cands);
      for (const b of picked.plan.blocks) for (const it of b.items) {
        assert.ok(F.has(it[0]), `applyPick (${place}) leaked non-familiar ${it[0]}`);
      }
    }
  }

  // Toggling st.allEx = true restores full >100 library; old logged exercises stay resolvable
  st.log["2026-12-25"] = { xm_towel: [["", "8", null, 1]] };
  assert.match(JSON.stringify(coachLog()), /Towel pulldown, face down/);
  delete st.log["2026-12-25"];
  st.allEx = true;
  assert.ok(T.coachRequest().catalog.length > 100, "full library restores >100 items");
  assert.ok(T.libList().includes('data-ex="patrick"'), "full library reveals Patrick step");
  st.allEx = false;
  assert.ok(!T.libList().includes('data-ex="patrick"'), "toggling back hides Patrick step");
});

globalThis.fetch = realFetch;
if (failed.length) { console.log("FAILED\n" + failed.join("\n")); process.exit(1) }
console.log("ok");
