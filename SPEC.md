# Gym Tracker: Rough Spec (v0)

**Owner:** Ady (solo builder)
**Goal:** A gym log so fast and low-effort that it gets used every session. Build it for personal use first. If the core loop holds up after a few weeks of real use, consider selling it.

**One-line test:** Logging a set should take under 3 seconds, and checking "am I getting stronger?" should take one tap.

---

## 1. The core loop

Open the app, log your sets during the workout, see your progress, and get pulled back next time.

Only three features exist until that loop feels effortless.

---

## 2. Feature 1: Fast log screen

**Purpose:** Record exercise, weight, reps and sets with almost no friction.

**Must have**
- The app opens straight to the log screen. No home screen or menu first.
- **Quick-tap input**
  - Recent and frequent exercises appear as big buttons at the top.
  - Weight and reps are pre-filled from your last set of that exercise. Steppers (+/-) adjust them, and one tap on "Log set" saves.
  - "Same again" repeats the last set in one tap.
- **Voice input**
  - Hold a mic button and say something like "bench 185 for 8" or "squat 225, 5 reps, 3 sets".
  - The app parses it into exercise, weight, reps and sets, shows it for one second, and saves it. Tap to edit if it got something wrong.
  - Start with simple pattern matching for the parser. Add AI parsing only if that fails too often.
- Each set saves right away (no "save workout" step). A session starts automatically with the first set of the day.
- Undo the last set with one tap. Edit any set by tapping it.
- New exercises are added inline by typing the name. Fuzzy match to avoid duplicates like "Bench" and "bench press".
- Units are lb or kg, set once in settings.
- Works fully offline.

**Nice later (not v0)**
- A rest timer that starts on its own after each logged set.
- Apple Watch or Wear OS logging.

---

## 3. Feature 2: History and per-lift charts

**Purpose:** Answer "am I getting stronger?" at a glance.

**Must have**
- A list of exercises. Tapping one opens its chart.
- **Per-lift chart**
  - X axis: date. Y axis: the best set per session, shown as estimated 1-rep max (Epley formula: weight × (1 + reps / 30)). A toggle switches to top weight or total volume.
  - A simple trend line (linear regression over the visible range).
  - Range options: 1 month, 3 months, 1 year, all time.
  - A personal record marker on the chart.
- A session list showing the date, the exercises done and the set count. Tap one to see all its sets.

**Keep it simple:** one chart type, no dashboards, no body-part heatmaps.

---

## 4. Feature 3: Streak and "last session" nudge

**Purpose:** Pull you back without nagging.

**Must have**
- The log screen header shows "Last session: 2 days ago (Push)", or the main lifts from that session.
- A weekly streak counts the weeks where you hit your target number of sessions (default 3, adjustable). Weekly streaks are more forgiving than daily ones.
- One optional local notification: if X days pass with no session (default 3), send "It's been 3 days. Last time: bench 185×8." Only one per gap. No cloud push needed.

---

## 5. Explicitly out of scope (until the core loop feels effortless)

- Workout programs, templates and plans (5/3/1, PPL builders and so on)
- Social features: friends, feeds, sharing, leaderboards, comments
- Meal plans, calorie or macro tracking, nutrition
- Body weight and measurement tracking, progress photos
- AI coaching and workout suggestions
- Exercise video libraries and form guides
- Wearable or health app sync (Apple Health, Google Fit)
- Gamification beyond the single streak (badges, XP, levels)
- Accounts and cloud sync in v0. Local first, with export to CSV.

**Rule:** if a feature doesn't make logging faster, progress clearer or coming back easier, it waits.

---

## 6. Data model (minimal)

```
Exercise  { id, name, created_at }
Session   { id, started_at, ended_at? }        // auto-created on first set of the day
Set       { id, session_id, exercise_id, weight, reps, logged_at, note? }
Settings  { unit, weekly_target, nudge_days, nudge_enabled }
```
"Sets" in voice input like "3 sets of 8" simply creates 3 Set rows.

---

## 7. Suggested tech (solo-builder friendly)

- **App:** React Native with Expo (one codebase for iOS and Android) or a Progressive Web App (PWA) if you want to ship fastest.
- **Storage:** SQLite on the device (expo-sqlite). No backend in v0.
- **Charts:** Victory Native or react-native-gifted-charts.
- **Voice:** the phone's built-in speech-to-text plus a small regex parser.
- **Notifications:** local notifications (expo-notifications).
- **Export:** CSV export from settings, which also works as a manual backup.

---

## 8. Milestones

1. **Week 1:** Log screen with quick-tap, local storage and the session list. Use it at the gym right away.
2. **Week 2:** Per-lift chart with a trend line and personal record markers.
3. **Week 3:** Voice input, the "last session" header, the weekly streak and the nudge notification.
4. **Weeks 4–6:** Use it daily and fix every moment of friction. Track the time it takes to log a set.
5. **Then decide:** if it feels effortless and you've stuck with it, plan the product version (accounts, cloud sync, onboarding, pricing).

---

## 9. Success criteria for v0

- You log every session for 4 weeks straight without wanting to go back to notes or another app.
- Logging a set takes under 3 seconds with tap, or under 5 seconds with voice.
- Voice parses correctly at least 90% of the time for common phrasing.
- Opening a lift's chart takes one tap from the log screen.

## 10. If it becomes a product (later notes only)

- Positioning: "the fastest gym log", for people who hate bloated fitness apps.
- Likely model: a free core, with a one-time or small yearly fee for cloud sync, extra chart types and a watch app.
- Requirements by then: accounts, sync, a privacy policy, onboarding, app store listings.

## v0.3 update (Nov 13, 2026)
Redesign after owner feedback: premium dark/light theme, Back + Home on every screen (phone back gesture closes the top view), tap-to-enlarge exercise viewer (800px images, play/pause, speed, zoom), guided workout mode (set checkboxes, auto rest ring, up-next, summary with PRs + confetti), onboarding (goal, days 3–7, level, units). See README “What’s new in v0.3”.

## v0.4.0 update (Nov 13, 2026)
Reliability and gym-floor upgrade (details in README “What’s new in v0.4.0”):
- Storage: `persist()` request, quota-safe writes, and a backup reminder every 20 workouts / 30 days with 1-click JSON download.
- Timers from timestamps (no drift, survive reload), Screen Wake Lock during workouts, Web Audio chime at 0:00.
- Voice: feature-detected (disabled mic + tooltip when unsupported) and a Confirm/Edit pill before saving. This replaces the old one-second auto-save in §2.
- Quick Log: “Last time” + Copy Last, plate calculator next to the weight, Normal / Warm-up (W) / Failure (F) set types. Warm-ups don’t count toward volume, 1RM or PRs.
- Data model: `Set.kind?` ('warmup' | 'failure'); CSV gains `set_type` (last column).
- index.html: description, Open Graph, `<noscript>`.

## v1.0.0 update (Nov 13, 2026)
Six pillars (details in README “What’s new in v1.0.0”):
- Speed: supersets/circuits with rest after the round, set quick-action tray (± / duplicate / delete + Undo), Repeat This Workout.
- Data: share-sheet backups, rolling 3 snapshots (daily + before risky actions) with 1-tap restore.
- Analytics: Max Weight / e1RM / Session Volume chart tabs, optional RPE/RIR, progress nudge.
- Visuals: SVG body heatmap, exercise detail sheet.
- Offline: full precache + instant offline boot, Media Session rest timer (opt-in), manifest shortcuts.
- Storage: IndexedDB primary with verified one-time migration and localStorage mirror/fallback; validated import with Merge/Replace preview.
- UI refresh: emerald/amber premium theme, hero card, glass nav/header, NEW PR badge, live volume, rest presets, Flex Card share.
- Data model: `Set.rpe?`, `Set.rir?`, plan exercise `superset?`, `meta.rev`; CSV gains `rpe,rir` (last columns).

## v1.0.1 update (Nov 14, 2026)
Polish release (details in README “What’s new in v1.0.1”): instant storage status with a persist() timeout, Web Audio keep-alive + audio-clock chime for the lock-screen rest timer, full-scope backups/snapshots (history, custom exercises, body weight, plan, settings), offline picture placeholders. Plus 16 fixes: working snapshot Restore (in-app confirm), reliable snapshot list, library search in Quick log, rest Pause/Resume/−15 s + full view, completed-only history, first-log baselines, native local times, edit syncs inputs, "Same again" = last working set, compact Goal & level picker, overlays clear of Log set/nav, Enable protection button, no false storage warning, confirmed Erase with snapshot, consistent "N sets + M warm-up" counts, lossless lb↔kg.
- Data model unchanged (schema 5). Sets may keep the originally typed weight/unit when a unit round trip would lose precision; rest state may carry `paused`.

## v1.0.2 update (Nov 14, 2026)
- Times: root cause was tz rules, not code. BC’s 2026 permanent UTC−7 (tzdata 2026b+, current Chrome ICU) makes `America/Vancouver` show an hour later than older devices/OSes on PST. Display/CSV use one helper (device zone by default). An optional `settings.tz` (IANA zone, '' = device) lets the user match their phone clock. Settings shows a clock check.
- Backup: full backup JSON gains `snapshots: [{ id, at, reason, workouts, sets, data }]` (newest 3, no nesting). Import validates them. Replace swaps them (keeping the safety copy); Merge unions them by id/content, newest 3.
- Data model: `settings.tz` (string, optional); backup file `snapshots` (optional). Schema stays 5.

## v1.0.3 update (Nov 14, 2026)

Usability pass from a simulated full gym session (fresh + 3-week-history profiles, 360/412/884 px, touch). Fixed: Log set hidden by the rest bar at 360 px; backup banner shifting the logger mid-workout (Home waits for Finish); stale header volume after editing a done set; gym-name aliases in exercise search (`Core.EX_ALIASES`, db/bb expansion); PR only against earlier sessions (first session = baselines); "Finished today · Continue training" hero; snapshot counts split work sets and warm-ups; larger toast Undo and progress dots; chart legend spacing; body-weight date format. Schema unchanged (5). Bigger ideas are listed as suggestions, not built.

## v1.0.4 (Nov 17, 2026)
1. Back during a workout (phone gesture or Back arrow) → in-app “Leave workout?” sheet that states what is saved (logged sets) and what isn’t (unticked rows), with Keep training / Leave · keep it running / Finish workout now (End workout if nothing is logged). Home button → no question, a toast with Resume.
2. Lift chart: tap to expand to full screen; pinch / −/+ / wheel zoom on the time axis (min 4 days), drag to pan, double-tap or Show all resets, tap a point → that session’s sets. Metric tabs in the big view.
3. PR alerts (toast, burst, summary rows) open that lift’s chart (e1RM) with the PR ringed, a banner and the session row highlighted; from workout mode the big chart opens over the workout.
4. Champion Gold logo applied (manifest any + maskable, favicon, Apple touch icons, app bar, Flex Card, share PNG). SW cache `liftlog-v1.0.4`.

## v1.1.0 spec (Ady, Nov 17, 2026, 11:10 PM PT; message t206u, copied word for word)
Modify my existing Lift Log (v1.0.3) codebase directly to upgrade it into a 10/10 flagship strength and hypertrophy app. Keep everything that already works—instant zero-login startup, local-first storage, rolling daily snapshots, CSV export, JSON backup/restore, voice/tap Quick Log, RPE/RIR tracking, lock-screen rest timer, haptics, PR confetti, weekly muscle-set counters, and Lift Charts—and apply these exact upgrades to the existing app without breaking backward compatibility with saved data:

1. Inline "Previous Session" Cue & 1-Tap Copy (Home → Quick Log)
- Right inside the Quick Log card next to the Weight and Reps inputs, display the exact performance from the last session for the selected exercise (e.g., "Last: 205 lb × 6 @ RPE 9").
- Add a 1-tap "Copy Last" button to auto-fill those numbers, plus a subtle progressive overload nudge (e.g., "Target: 205 lb × 7 or 210 lb × 6") based on past performance.

2. Per-Exercise Custom Rest Timers
- Keep the global default rest timer (90s) in Settings, but save each exercise's custom rest duration automatically (e.g., 180s for heavy compounds, 60–90s for isolations). Whenever the user adjusts the rest timer during a lift, remember it for future sets and future workouts of that exercise.

3. Superset & Circuit Grouping (A1 / A2)
- Add a "Link Superset" toggle in Quick Log to pair two or more exercises (tagged A1, A2, etc.).
- Logging a set of A1 automatically switches Quick Log to A2, and triggers the rest timer only after completing the final exercise in the superset round.

4. Barbell Plate Calculator & 1-Tap Warm-Up Generator
- Add a "Plates / Warm-up" button next to the Weight input.
- Plate Calculator: Visual barbell diagram showing exact plates per side (45, 25, 10, 5, 2.5 lb or 20, 15, 10, 5, 2.5, 1.25 kg) for the entered weight, with customizable bar weight.
- Warm-Up Generator: 1-tap button that generates and queues 3 progressive warm-up sets (50% × 10, 70% × 6, 85% × 3) automatically tagged as "Warm-up".

5. Saved Routine Templates & Split Builder (Plan Tab)
- Upgrade the Plan tab so users can build, edit, and save reusable workout routines (e.g., Push, Pull, Legs, Upper, Lower) with target sets and rep ranges.
- Add a "Start Routine" button that loads that day's exercise queue onto the Home screen so the user moves seamlessly from exercise to exercise.

6. Persistent Exercise Notes & Form Cues
- Add a collapsible "Notes" box directly inside Quick Log for every exercise (e.g., "Seat height 4, pause at bottom") that persists across sessions.
- Enhance the Exercise Library modal with concise step-by-step execution cues alongside the existing exercise pictures.

7. "Finish Workout" Summary Modal
- Add a prominent "Finish Workout" button at the bottom of "Today’s sets".
- Tapping it stops the workout timer and displays a clean post-workout recap screen showing: total duration, working sets vs. warm-up sets, total working volume lifted, muscle groups trained (+working sets), all New PRs hit in the session, and a "Copy / Share Summary" button.

8. Expanded Body Measurements & Daily Habit Check-Ins (Settings → Body)
- Expand the Body section to log optional measurements (Waist, Chest, Arms, Thighs) alongside Body Weight with simple trend history.
- Add lightweight daily check-in toggles (Protein Goal Hit, Creatine Taken, Hydration) saved locally with daily logs.

Implementation Rules:
- Preserve all existing localStorage/IndexedDB keys and JSON backup schemas so current workout history is never lost.
- Keep all primary buttons at least 48px tall for fast one-handed gym use, with zero UI lag across 60+ minute workouts.
- Output the complete, updated code cleanly with no placeholders or skipped sections.


## v1.1.0 as built (Nov 18, 2026)
All 8 items in Ady's spec above are built. Where the build differs from the wording, and why:
- F1 keeps the existing words "Last time:" (older tests and muscle memory) rather than "Last:". The Target is based on your best working set from the last session (or your last set if this is the first session).
- F2 presets (60/90/120) tapped during a rest now set that exercise's rest, not the global default. With no rest running, they set the default.
- F4 default kg plates follow the spec (no 25 kg plate), so 100 kg now shows 20 + 20 per side (it used to show 25 + 15). 35 lb and 25 kg plates can be switched on.
- F3 the plan's own supersets take priority over a Quick Log link when the same exercise is in both.
- Extra "confirmation when adding a custom exercise" is a toast with Undo, not a blocking dialog, so logging stays one tap.

## v2.0.0 (Nov 18, 2026)
See README “What’s new in v2.0.0” and specs/v2-audit.md (audit, competitor gaps, priorities, what we deliberately did not build). Master prompt: specs/master-prompt-v2.txt.

## v2.3.0 update (Nov 24, 2026)
Your look: gender choice (setup step 4 + Settings) sets the default colour theme (f → Rose Violet, m → Navy Gold, x → Classic) and which picture set demonstrates exercises (exercises-f / exercises-m, 65 f / 66 m lifts, 61 of the top-80 strength lifts with both; fallback to originals). A separate Colour theme picker offers all 5 themes to everyone. Existing users: unchanged look + one-time Home card. New settings fields only; backup schema unchanged.

## v2.4.0 pass 1 (Nov 25, 2026)
Home order: #hero (CTA #start-workout, #empty-workout) → #ql-launch (#quick-anyway) → #dash (#d-last) → #week-strip → #focus (focusItems(): coachFor on today's/next day's plan lifts, max 2; muscleWeeks low muscles not in today's plan; fallbacks start/goal/progress).
Quick log = view 'log' (unchanged routing/history) rendered as #ql-drawer (fixed bottom sheet, z 50) + #ql-scrim (z 49); html.ql-open locks page scroll; .launch/.home-top/.app-bar get inert; navwrap z 52, rest-bar z 55.

## v2.5.0 pass 2 (Nov 25, 2026)
core.smartProgression results gain `why` (short reason). Workout: woNowHTML() renders #wo-now inside .wo-bar (#wo-log-next clicks the row's own ✓ via data-now-row); #wo-next shows next name, secondary while sets remain. Coach: #coach-why, #coach-edit → openCoachEdit() sheet (#ce-w/#ce-r/#ce-save), state wo.coach[id] = 'use'|'last'|'edit'|'hide', wo.coachEdit[id] = {w, r}. Phones (<600 px): set rows use grid areas "sn prev prev chk" / "w w r r", header hidden, stepper labels from data-l.

## v3.0.0 phase 3 (Nov 25, 2026)
- settings.theme: 'dark' | 'light' | 'system' (new value). settings.accent_manual (bool, new): true when the chosen colour theme differs from the look's pairing (m→navy, f→rose, not set→classic); gender switches only change the accent while it's false. settings.text_size: 'standard' | 'large' (new).
- weeklyMuscleVolume rows gain `primary` / `helper` set counts; each set counts once per muscle group (1 main, ½ helper).
- Keyboard guard: CSS var --kb + html.kb-open; viewport interactive-widget=resizes-content.

## v3.1.0 phase 4 (Nov 25, 2026)
- app/guides.js: `LiftGuides.find(id, name)` (id, then normalised name / aliases), `generic({equipment, pattern})`, `ids()`, `count()`. Guide = { s: start, st: steps, m: 2–3 mistakes, sf: safety, a: aliases }. Loaded by a script tag on idle (2.5 s after boot) or first sheet open; in sw.js SHELL.
- plan.js: `movementOf(id)` + `MOVE_LABEL` (13 categories, computed, nothing stored); `filterLibrary({ move })`.
- No storage changes. Notes for custom exercises use the existing exercise `note` field.
