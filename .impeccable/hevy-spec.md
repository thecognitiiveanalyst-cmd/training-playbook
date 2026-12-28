# Hevy reconstruction spec for Baseline (formerly Off-Arm)

Captured 2026-12-28. Every row says whether it was **observed**, **inferred** or **adapted**.

## Sources
- Hevy web app (hevy.com), signed in on a new empty account: Feed, Routines, Exercise, Profile pages; public JS bundle (theme palette).
  - The web app has no live workout logger and no rest timer (its page list has create/edit/view routine and view workout only).
  - REA's browser tools could not attach (Chrome has no debugging port), so capture used Claude in Chrome.
- Hevy iOS screens on Mobbin (user-supplied link): log workout, rest timer bar, set-type sheet, warm-up calculator, add exercise, routine hub (light and dark), profile, workout detail.

## Colour tokens (observed: Hevy theme object in the web bundle; dark mapping checked against dark iOS screenshots)
| Token | Value | Use |
|---|---|---|
| black | #000000 | dark canvas |
| greyUltraDark | #1C1C1E | header, tab bar, secondary buttons, sheets |
| greyDark | #2C2C2E | borders, inputs, unchecked box |
| greyHiperDark | #161618 | zebra rows (inferred) |
| grey | #83898F | muted text |
| greyMedium | #AEB3B7 | secondary text |
| primary | #008CFF | CTA, exercise names, active tab |
| primary600 | #1266BB | pressed CTA |
| green | #56BD23 | completed set |
| orange | #FFAE00 | W set badge |
| red | #FF4B4B | F set badge, destructive |
| primary300 | #74B3F2 | D set badge (inferred) |
| purple | #9658E2 | Superset pill and bar |

Type: Figtree (observed on web; iOS looks the same family). 15px body, 17px titles, tabular numbers.

## Screens (observed)
- **Tab bar:** Home, Workout, Profile (house, dumbbell, person). Active is blue.
- **Workout hub:** "Workout" centred title; "Quick Start" + "Start Empty Workout"; "Routines" with two half buttons; collapsible folders "▾ My Routines (n)"; routine card = bold name, "...", 2-line grey exercise list, full-width blue "Start Routine"; "Workout in Progress · Resume / Discard" strip above the tab bar.
- **Log workout:** top bar chevron-down, "Log Workout", alarm-clock icon, blue Finish; progress hairline; Duration (blue) / Volume / Sets; exercise = round thumbnail, blue name, ⋮, "Add notes here...", blue "Rest Timer: 2min 30s"; table SET / PREVIOUS / weight / REPS / ✓; completed row has green fill and green check; "+ Add Set" full-width grey; footer "+ Add Exercise" (blue), Settings, Discard Workout.
- **Set types:** bottom sheet "Select Set Type": W Warm Up, 1 Normal, F Failure, D Drop, ✕ Remove Set.
- **Rest timer:** non-blocking bottom bar, blue progress line, large 02:29, -15 / +15 / Skip (blue).
- **Add exercise:** Cancel / Add Exercise / Create; search; two filter buttons; rows = round image, name, muscle, trend icon; multi-select shows blue left bar and "Add 3 exercises".
- **Profile:** name and counts; "N hours this week" bar chart with Duration / Volume / Reps pills; Dashboard 2x2 (Statistics, Exercises, Measures, Calendar); workout cards (title, Time, Volume, Records, "4 sets Deadlift").
- **Superset:** purple "Superset" pill above each member.

## Adaptations for Off-Arm content (adapted)
| Off-Arm thing | Hevy-shell form |
|---|---|
| Weekday plan | routine cards in a "This week" folder, today first |
| Bonus workouts | "Bonus" folder of routine cards |
| Wake-up, Hips/breathing, Myofunctional | blocks inside the day's workout plus "Every day" folder |
| Non-lifting items (drills, stretches) | exercise row with TARGET + one check |
| Interval timers, guided wake-up | play button on the row; full-screen timer with breathing cue |
| Block strip + block buzz | scrollable block chips under the stats |
| Warm-up ramp | "W" hint line under the lift name (not stored as sets, so old logs keep their positions) |
| Daily "How it went" | bottom of the workout and on the Finish screen |
| Copy coach prompt | card on the Workout tab |
| Plan tab | "Plan guide" button on Profile |
| Backup sign-in | card at the top of Profile |

## Data (unchanged)
`pb1` fields kept: done, shut, log, notes, sess, q, plan, drills, day, so, pv, ts.
Additive only: log set = `[weight, reps, type?, done?]` (old `[weight, reps]` loads as-is; type `x` marks a removed set); `notes[date].d` = workout seconds.

## Not copied
Hevy's name, logo, exercise images, social feed, or any of its code.

## Behaviour choices worth knowing
- "Start Empty Workout" stands in for today's routine (same override the coach plans used); "Back to my plan" or Discard restores it.
- Android's back gesture leaves the current tab; it does not step back out of the exercise picker (close it with Cancel).
- Exercise images are initials in a circle.

## Verified 2026-12-28 (made-up data, 390x844, 360x740, 1280x800)
All 7 days and 3 bonus workouts render; rest timer starts on a set tick; old `[weight, reps]` logs load unchanged (`node test.mjs`);
backup sign-in, merge and push against a fake server; coach prompt on the clipboard; offline reload; no console errors; no sideways overflow.
Parity was judged by eye against the Mobbin screens: pixel-diff tools compare like content only.
