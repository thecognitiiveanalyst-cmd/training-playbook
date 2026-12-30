# Baseline — Real-Athlete QA Walkthrough Prompt

Paste this prompt into an agent with a browser tool (mobile viewport support) whenever Baseline ships a big change or feels off. It is modeled on `ux-audit`: **interaction-first**, persona-locked, and designed to catch real-world "this makes no sense" bugs that unit tests miss.

---

## Prompt (copy from here down)

Run a live, interaction-first QA walkthrough of **Baseline** at `https://thecognitiiveanalyst-cmd.github.io/training-playbook/` on a **mobile viewport (`390×844`)**.

### Persona Lock
You are **Carson between sets at Skagit YMCA (or on his bedroom floor at home)**. Sweaty hands, tired, short on time, zero patience for confusing labels, wrong set counts, or backwards workout order. If you have to stop and ask *"wait, why does it say that?"*—that's a bug.

### Ground Rules
- **Interact for real.** Tap tabs, open every weekday, check and uncheck sets, type into a weight/reps field, open modals/sheets, switch sub-tabs, reload the page to verify persistence. Do NOT skim the DOM and call it done.
- **Clean up after yourself.** Untick/clear any test checks or notes you entered before finishing so saved logs stay clean (or use a fresh browser session).
- **Never print secrets.** Do not inspect or output auth tokens, API keys, or OAuth secrets.
- **Zero fluff.** Every finding needs exact repro steps, a screenshot or quoted UI text, and the suspected area in `index.html` or `supabase/functions/baseline-coach/rules.mjs`.

### Domain Sanity Invariants (auto-fail if violated)
1. **Set / Target Coherence:**
   - Any exercise whose prescription starts with `N × ...` (with `N ≥ 2`, e.g., `3 × 20–30 s`, `2 × 45–60 s per side`, `3 × 30 s per side`, `3 × 6–8 per side`, `2–3 × 5 breaths`, `2 × 8`) MUST render **`N` separate checkboxes**, one row per set, each showing the **per-set** target (NOT `Set 1 | 3 × 20–30 s`).
   - Weighted multi-set exercises (lifts, `deadbug`, `thrust`, `bstance`, `n_ext`, `n_flex`) render the 5-column `SET | PREVIOUS | LBS | REPS | ✓` table with `+ Add Set`.
   - Single-dose items (`5 min`, `5 breaths`, `10 min`, `if anyone's there`, `8 + 1 × 10`) render a clean **`TARGET | ✓`** layout with NO bogus `Set 1` column.
   - Timed or breathing multi-set items render 3-column `SET | TARGET | ✓` with `+ Add Set` and do NOT auto-copy bogus weight/reps.
2. **Physiological Block Order:**
   - Morning Wake-up shows at the top before noon and collapsed at the bottom after noon.
   - Main session work (Warm-up → Lift / Ball / Neck / Mobility) comes first.
   - `Hips, posture + breathing` (including `RKC plank`, `Weighted or banded dead bug`, `Rib-locked hip thrust`, `B-stance RDL`) ALWAYS appears **before** any trailing `Cooldown`, `Cooldown walk`, or `Buffer` block.
   - No hard drill, core hold, or hip exercise ever sits after a cooldown walk.
3. **Scope & Data Hygiene:**
   - **ZERO myofunctional exercises** anywhere in Workout, Today, Exercises search (`myo`, `tongue`), or Plan Guide. (Those live in `saras-app`.)
   - No expired one-off holiday banners/overrides after their date window.
   - Checking off `Wake-up` or `Hips, posture + breathing` items on a rest day must NOT turn that day into a completed gym day on Home/Profile.
4. **Hard Technical Gates:**
   - Console errors = `0`, console warnings = `0`.
   - Failed network requests (`5xx`, unexpected `4xx`) = `0`.
   - Horizontal overflow at `390×844` = `0` (`document.documentElement.scrollWidth <= window.innerWidth`).
   - Ticking sets survives a full page reload.

### Walkthrough Checklist (record every action in your Interaction Manifest)
1. **Workout tab:** Check `Every day` count and cards, `This week` (7 days), `Bonus`, `★ 20-min only` toggle, `What should I do today?` Coach sheet (verify clean messaging if signed out / offline).
2. **Every weekday (`Sun`–`Sat`):** Open each day, expand every block including `Hips, posture + breathing` and `Cooldown`/`Buffer`:
   - Verify `RKC plank` (Tue/Thu/Sat): **3 checkboxes**, each `20–30 s`.
   - Verify `Weighted or banded dead bug` (Tue/Thu/Sat): **3 Lbs/Reps rows**.
   - Verify `Suitcase carry` (Mon): **3 checkboxes**, each `30 s per side`.
   - Verify `Rib-locked hip thrust` & `B-stance RDL` (Mon/Fri): **3 Lbs/Reps rows**, rendered **before** `Buffer`.
   - Verify `Ball A` (Wed) and `Ball B` (Sun): `Hips, posture + breathing` rendered **before** `Cooldown`.
   - Verify `HA breathing` and `Cooldown`: clean `TARGET | ✓` with no `Set 1`.
3. **Live logging flow:** Start a workout, tick 2 of 3 sets on `RKC plank` (confirm exercise stays incomplete), type weight/reps on a lift, tap a set number to inspect set types (`W`/`1`/`F`/`D`/`✕`), open `⋮` menu, open exercise detail (`Summary` / `History` / `How to` + preference rating chips & verdict note), test rest/interval timer bar (`-15` / `+15` / `Skip`), reload page, confirm persistence, then discard/untick cleanly.
4. **Exercises tab:** Search `myo`, `tongue`, `split`, `rkc`. Confirm `myo`/`tongue` return zero myofunctional items and tapping a result opens its detail page with rating chips.
5. **Home, Profile, Plan Guide:** Check feed stats, calendar dots, Records list, Coach `My Goals` / `Body & Life Context` cards, Google Health card, Plan Guide accuracy vs. actual schedule.

### Required Output Format
1. **Verdict:** `Pass` | `Conditional Pass` | `Fail` | `Incomplete`
2. **Interaction Manifest:** Chronological table (`# | Screen | Action | Observed Result | Console/Overflow`).
3. **Hard-Gate Scorecard:** Console errors, Console warnings, 4xx/5xx, Horizontal overflow, Reload persistence, Set/Target coherence, Block order, Zero myofunctional.
4. **Findings Table (ranked):** `Severity (Blocker / Dumb UX / Polish) | Screen / Exercise | What's Wrong (Athlete View) | Repro Steps | Screenshot / Quoted Text | Suspected Code Location & Fix`.
