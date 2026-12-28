// node test.mjs — old logs load untouched, and set ticks / types / removals keep the saved shape.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import vm from "node:vm";

const app = readFileSync(new URL("index.html", import.meta.url), "utf8")
  .split("<script data-app>")[1].split("</script>")[0]
  .replace(/\}\s*$/, "globalThis.t={st,tickSet,setType,addSet,lastFor,coachLog,dayDone,combine};}");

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
  URLSearchParams, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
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
console.log("ok");
