# Lift Log v2.3.0 (gym tracker PWA)

Static PWA in `app/` (plain HTML/CSS/JS, no build). Data is stored on the phone (IndexedDB, with a localStorage mirror/fallback). No backend, no accounts, no external libraries or fonts.

- Live (v1.0.3, free public link): https://lift-log.deed.page/ (deed.page free plan; it adds a small badge bottom-right, the app leaves room for it)

- Run locally: `cd app && python3 -m http.server 8931`, then open http://127.0.0.1:8931
- Unit tests (parser, fuzzy match, Epley, trend, streak, CSV, plans, plates, overload, v0.4 voice/plates/set types/quota/backup/timers, v1.0 supersets/nudge/e1RM/effort/CSV/heatmap/shortcuts/repeat/storage pick/snapshots/import validate+merge, v1.0.1 set counts/completed sessions/lossless units/library search/baselines/persist timeout): `node --test tests/core.test.js`
- End-to-end + screenshots (Playwright + Chrome): serve on :8931, then `python3 tests/e2e.py` (core flows) and `python3 tests/e2e_v040.py` (v0.4.0 features, screenshots 50–55) and `python3 tests/e2e_v100.py` (v1.0.0: real v0.4.0/v0.3.1 → v1 upgrade, IndexedDB + fallback, all pillars, offline, shortcuts, UI, screenshots 60–69) and `python3 tests/e2e_v101.py` (v1.0.1: the 4 polish items + 16 fixes, incl. backup/snapshot round trips and 4 time zones, screenshots 70–72) and `python3 tests/e2e_v102.py` (v1.0.2: set times in 5 zones incl. Vancouver/Los Angeles/Denver/UTC−8, Nov + Jul, the Time zone setting, snapshots in the backup: download + share sheet, Replace/Merge, no nesting; screenshots 73–74) and `python3 tests/e2e_v103.py` (v1.0.3: gym-session usability fixes at 360/412/884 px: Log set never hidden by the rest bar, live volume after edits, gym-name search, first-day baselines, Continue training, snapshot counts, tap targets, no mid-workout backup banner)
- All tests: `bash tests/run_all.sh` (sets `LL_EXPECT` from app.js). Version-aware scripts read `LL_EXPECT` (default `1.0.3`): `robust_test.py`, `upgrade_test.py`, `live_upgrade.py [old_dir]` (set `LL_FRIDAY=1` on any weekday so its Arms-day check is meaningful); `upgrade_test.py` takes `--now <ms>` (use a training day)
- Deploy to deed.page (token in `~/.config/deed-page/token`, never print it): the site is ~9 MB, over the 4 MB per-request cap, so publish in parts:
  1. core + thumbnails (replaces the site): `tar -C app --exclude=images/exercises-lg -czf /tmp/p1.tgz . && curl -sS -T /tmp/p1.tgz "https://deed.page/v1/sites?slug=lift-log" -H "Authorization: Bearer $(cat ~/.config/deed-page/token)"`
  2. large viewer images, merged in chunks under 4 MB with `-H "X-Merge: 1"` (see `deploy.sh`).
  Or just run `bash deploy.sh`.
- Deploy zip: `lift-log-app.zip` (also works on Netlify Drop or any static host)
- Update an anonymous/claimed deploy: `npx netlify-cli deploy --dir=app --no-build --prod` (after `netlify login` / link)
- When you change files, bump the version in 3 places: `VERSION` in `app/sw.js`, `VERSION` in `app/app.js`, and `V` + every `?v=` in `app/index.html` (they must match; the boot guard compares them).
- Update safety (v0.3.1): the service worker is network-first (revalidated) for HTML/JS/CSS and cache-first only for images; install bypasses the HTTP cache (`cache: 'reload'`); skipWaiting + clients.claim, old caches deleted on activate, page reloads once on controller change. An inline boot guard in `index.html` detects a failed start or old code (version mismatch), silently clears the SW + caches once (workouts in localStorage are kept), and otherwise shows a "Reset & reload" screen. Settings → App version → Check for updates.
- Upgrade tests: `python3 tests/swserver.py 8940 app &` then `python3 tests/upgrade_test.py 8940 /tmp/u /workspace/gym-app-v0.3.1-backup app --data v02 --wait 70000`; startup tests: `python3 tests/robust_test.py`; live: `python3 tests/live_upgrade.py`.
- Source zip: `lift-log-v1.0.3-source.zip` (app, tests, README, SPEC, deploy.sh). Backups of older versions: `/workspace/gym-app-v1.0.2-backup/`, `/workspace/gym-app-v1.0.1-backup/`, `/workspace/gym-app-v1.0.0-backup/`, `/workspace/gym-app-v0.4.0-backup/`, `/workspace/gym-app-v0.3.1-backup/`.

## What’s new in v2.5.0 (Nov 25, 2026). Pass 2: gym-floor workout, summary, coach. NOT deployed yet
- **Now strip** above the bottom bar of every workout: “Set 2 of 3 · last 190×9 · then Romanian Deadlift”, the target (195 lb × 6) in big type and one big **✓ Log set** (logs that row with all the usual rules: PRs, rest timer, supersets, “enter a weight first”). When an exercise is done it shows **Up next** with sets × reps; the Next button names the next exercise and only turns primary once the sets are done.
- **Big steppers on phones**: each set row is two lines (Set · Last · ✓, then 52×56 px weight and reps −/+). In v2.4 the weight box was 0 px wide at 360 px. Bigger rest presets, Add/Remove set, exercise dots, top buttons; Quick log −/+ 52 px, Copy last and rest-bar buttons 48 px.
- **Coach explains itself**: “Why: Completed all 8 target reps on every set last session, so increase by 5 lb.” (kg users get kg steps). One tap **Use**, **Edit** (sheet with big −/+ to set your own target for the sets left) or **Same as last time**; ✕ dismisses (Show suggestion brings it back). Style shown as Off / Careful / Normal / Faster.
- **Summary**: new PRs and muscles trained now sit right under duration / sets / volume / PRs.
- Storage keys, data shapes and backups unchanged (the running workout only gains `coachEdit`). Tests: tests/e2e_v250.py, tests/core_v250.test.js.

## What’s new in v2.4.0 (Nov 25, 2026). Pass 1: Home redesign. NOT deployed yet
- **Home is a decision-driven launchpad**, top to bottom: Today’s workout with one big **Start today’s workout** button (Empty workout as a quiet secondary) → **Quick log any exercise** bar → **Previous workout** card → **Weekly goal + streak** → **Focus next** (the coach’s target for today’s next lifts, muscles that got less work this week; looks ahead to the next training day on rest days; a starter tip for new users).
- **Quick log is a bottom drawer** over Home (1 tap). ✕, the dimmed area, Esc and phone Back close it; the tab bar and rest timer stay on top. Everything inside works as before (chips, search, superset, plates/warm-up, set types, RPE/RIR, voice, notes, Today’s sets, today’s plan).
- Fixes: weekly ring and lift charts now use the theme colour (they were always emerald); duplicate `rg` gradient id; hero chips/“Empty workout” wrapping at 360 px; week day dots wrapping at 360 px; tap targets under 48 px (library filter chips, Form buttons, current-exercise button); “dashboard → log” action scrolled to a hidden field.
- No storage keys, data shapes or backup format changed. Tests: new tests/e2e_v240.py.

## What’s new in v2.3.0 (Nov 24–25, 2026). Live since Nov 25, ~12:50 AM PST (deed.page v64)
- **Your look.** Setup's last step asks Female / Male / Prefer not to say (live colour preview). Settings → App → *You* changes it; *Colour theme* lets anyone pick any of 5 themes. Existing users keep Classic and get a one-time Home card (Female / Male / Not now).
- **Themes** (each dark + light, `data-accent` on `<html>`): Classic (emerald, default/neutral), Navy Gold + Royal Blue (male defaults: Navy Gold), Rose Violet + Orchid (female default: Rose Violet). Browser bar colour follows the theme.
- **Gender-matched pictures:** one consistent AI-generated woman (`images/exercises-f/`, 65 exercises) and man (`images/exercises-m/`, 66 exercises); 61 of the 80 most-used strength lifts (`gen/top80.tsv`) have both, same logo-free black outfit with a rose (her) / gold (him) wristband, light grey studio, black plates, grey frames; start + end frame, WebP 480×320 (~4 KB each, 1.8 MB total). Everything else falls back to the original pictures (also if a file is missing). Not precached; the service worker caches them on first view (IMG_CACHE) and the app warms the chosen set in the background. More exercises: add pairs to `gen/pair/` (see HANDOFF-PROGRESS), run `tools/gen_gender_pics.py`.
- Settings fields added: `gender` ('m'|'f'|'x'|null), `accent` (null = Classic), `look_asked`. Storage keys and backup schema (5) unchanged; old backups import.
- Picture pipeline: `gen/ref/{female,male}-v2.jpg` + `gen/comp/<Image>.jpg` (original start over end, from `tools/gen_order.js`, popularity order in `gen/order.tsv`) → one 9:16 two-panel image per exercise per model in `gen/pair/` (`tools/pair_import.py`) → `tools/gen_gender_pics.py` (split, fit 3:2, WebP q50; rewrites the GPICS list in plan.js).
- Tests: `tests/core_v230.test.js`, `tests/e2e_v230.py` (cover, unfolded, desktop). Screenshots: `screenshots/v230/`.

## What’s new in v2.2.0 (Nov 18, 2026). Live since Nov 18, ~11:14 PM MST (deed.page v55)
Still free, works offline, no account. Your data stays on your phone. Old backups import as before; new fields are only added.
1. **Automatic backups.** The Backups card is now at the top of Settings. It shows how safe your data is. It saves an automatic backup after every workout and before imports and restores, keeps them 14 days, and has one-tap restore. On Chrome it can auto-save a backup file to a folder you choose. Reminders: every workout, weekly (default) or monthly.
2. **Switch from Strong or Hevy.** Settings → Data → Import CSV. You see a preview first, can match their exercise names to Lift Log's, and pick kg/lb for Strong. Duplicates are skipped and nothing is overwritten. Importing the same file twice adds nothing.
3. **370 exercises.** 272 more from the free-exercise-db, each with two pictures that animate. Pictures load only when you need them. New filters: kettlebell, band, EZ bar, stretches, jumps, Olympic lifts.
4. **Training blocks.** Plan → Train in blocks: Beginner Linear, 5/3/1, Hypertrophy or Strength Peak. Each runs for several weeks with deload weeks and weights worked out as a % of your 1RM. Today's sets fill in for you, the “+” set means as many reps as you can, and you can repeat a week or move on. When a block ends you can start the next one with heavier maxes.
5. **14 ready programs** (was 6), for beginners to advanced lifters, including dumbbell-only and no-equipment options. You can filter by level or home, and some programs suggest a matching block.
6. **Starting-weight helper.** For a lift you have never done, it suggests a starting weight from your body weight and experience. It is clearly labelled as an estimate.
7. **All exercises at once.** On the unfolded phone or a computer, the workout shows every exercise and set in a list next to the one you are doing. Tap a set to log it. The cover screen still shows one exercise at a time. The list button at the top switches views, and the app remembers your choice for each screen.
8. **Move to a new phone.** Settings → Data shows a QR code that opens Lift Log on the other phone, plus “Save backup to send”, so you can import it there. Nothing is uploaded.
- **Hosting.** The app is 16.9 MB. The large pictures are now 720 px, which looks the same. That leaves about 8 MB free under deed.page's 25 MB limit. deploy.sh stops before uploading if the app goes over 24 MB. To use your own domain, upload the `app/` folder to any static host (HTTPS). Data belongs to each web address, so move it with backup → import (see Move to a new phone).

## What’s new in v2.1.0 (Nov 18, 2026). Live since Nov 18 (deed.page v47)
Six UI changes, so the app is faster for beginners and experts:
- **Home is a 3-second launchpad.** It has three things: the Today’s Workout card (name, exercise count, est. minutes, **Start today’s workout** plus **Empty workout** / **Quick log**), the weekly goal ring with the streak and 7 day checks, and a **Previous workout** snapshot (date, volume, top 3 lifts by volume). While a workout runs, the card turns into a green **Resume workout** banner.
- **Quick log is its own screen** (`#log`). Open it from the Home button, the empty workout, or the workout ••• menu. Phone back returns Home. The button shows “Quick log · N sets today” when you already logged.
- **Exercise set cards**, laid out as Set | Previous | Weight | Reps | ✓.
  - Tap the set badge to cycle 1 → **W** (amber) → **F** (red) → **D** (purple).
  - Tap a Previous value to copy it, or use **Copy all**.
  - Weight and reps have 48 px −/+ steppers (±5 lb / ±2.5 kg, ±1 rep).
  - A ticked set turns green, buzzes and starts the rest timer.
- **Inline PRs.** If a ticked set beats your best estimated 1RM or your heaviest weight, its ✓ turns into a gold **★ PR** badge right away. The “New PR!” burst still fires.
- **Rest dock** above the workout’s bottom bar: a small ring, the time, 60/90/120 presets, **−15s · +30s · Pause · Skip**. Tap the time to open the big timer. It is timestamp-based, so it stays accurate when the phone sleeps. Quick log’s rest bar now adds +30s as well.
- **Exercise ••• menu.**
  - **Smart swap** ranks swaps with the same main muscle and movement pattern first, then asks: **Swap for this workout only** or **Replace in plan/routine permanently**. History stays with the original exercise.
  - **+ Warm-up sets** (heavy barbell lifts) scales with the weight. Near the bar: none. Light: bar×8. Medium: 50%×8, 75%×3. Heavy (≥3× the bar): bar×10, 50%×8, 70%×4, 85%×2. All weights are rounded to plates you can load.
- **Progress sub-tabs: Overview · Body · Muscles.**
  - Body: weight trend line, body weight, measurements, daily check-in (moved from Settings).
  - Muscles: body map and muscle balance (moved from Plan). The main muscle counts as 1 set and helper muscles as ½.
  - Settings now holds preferences and backups only.
- **Finish summary** shows 4 numbers: Duration, Working sets (+ warm-ups), Total volume with % vs your last similar workout, and PRs.
- **Empty workout**: start a blank workout and add exercises as you go. Recent exercises are one tap away.
- **Start Routine** now opens the full-screen workout, the same as Start today’s workout. The routine queue is still shown in Quick log.
- Data: no new storage keys and no schema change. Only an optional `ramp` label is added on in-progress warm-up rows. Old backups import unchanged.

## What’s new in v2.0.0 (Nov 18, 2026). Live since Nov 18 (deed.page v34–v40; final v40)
Still free, local-only, no accounts, no AI service. Audit + competitor comparison: `specs/v2-audit.md`.
1. **Home dashboard** under Today’s workout: quick actions (Quick log, New routine, Body weight, Progress), a Last workout card (sets, volume, time, top sets with PR trophies; tap to open) and a 30-day Progress card (workouts vs the 30 days before, new records, est. 1RM trend of your top lifts, body weight).
2. **Workout logging**: ⋯ menu per exercise: Replace (good swaps for the same muscles + search), Skip for today, Move earlier/later, Add an exercise, Remove from today, Rep range. Changes apply to today only; the plan and history are untouched. Drop sets (D) next to W and F (workout and Quick Log). “− Remove set”.
3. **Previous comparison**: each ticked set shows ▲ / = / ▼ against the same set last time (est. 1RM); recap compares volume and sets with the last similar workout and shows this week’s count.
4. **Rest timer**: +30 s in the workout and full-screen timer, and a custom length (e.g. 2:30).
5. **Progress tab** (was History; the History lists are still there underneath): 7D / 30D / 90D / 6M / 1Y / All, workouts, sets, volume, per week; weekly workouts and volume charts; records (est. 1RM, heaviest, reps); body weight line + measurements. Lift pages show 4 all-time records and a 6M range.
6. **Library**: 98 exercises (43 new, public-domain photos from free-exercise-db), filters for equipment (incl. Home), type and level, favourites, level/type/rep range and alternatives in each exercise.
7. **Progression coach** (optional, Settings → Progression coach: Off / Careful / Normal / Faster): explains itself (“Last workout you did 3 sets at 60 kg for 10, 10, 10 reps. You could try 62.5 kg next time.”), uses your rep range (per exercise, editable), barbell plate steps, holds after very hard sets (RPE 9.5+/0 RIR), suggests repeating after 2+ weeks off and a lighter session after two weak ones. One tap uses it, or “Same as last time”. Not medical advice.
8. **Programs** (Plan tab): Full Body 3, Upper/Lower 4, Push/Pull/Legs, 5-day split, Beginner, Home. Use as the weekly plan (snapshot first) or add as routines. **Build my program**: goal, experience, days, time, equipment, focus → a program made by simple rules on the phone.
9. **Muscle balance** under the muscle map: sets per muscle this week, 4-week trend, average, and what got less this week. Forearms are now their own group. No recovery/readiness claims.
10. **Recap**: a one-line headline and the comparison above; finished workouts keep their name.
Settings → Weekly goal is a 1–7 picker (default 3, saved values kept; the Home ring and streak use it; onboarding no longer overwrites it). Progression coach is Normal unless you chose otherwise.
Fixes: Settings → My exercises used the browser’s confirm popup (blocked in home-screen apps) → in-app dialog; your own exercises can be given a main muscle so they count in the muscle map; forearm moves no longer count as biceps.
Data: still schema 5, every key kept. New optional fields: `settings.prog_style`, `settings.favs`, `settings.gen`, `settings.program`, `exercises[].rep_range`, `exercises[].muscle`, `sessions[].title`, set `kind: "drop"`, `meta.workout.custom/skip/coach`, plan days may carry `focus`/`recovery`. Older backups load unchanged. Tests: `node --test tests/core_v200.test.js`, `python3 tests/e2e_v200.py` (screenshots in screenshots/v200/).
Deploy note: thumbnails grew to ~3.6 MB, so `deploy.sh` now uploads code first and all images in merged chunks (worked Nov 18: 1 code upload + 6 merged image chunks).

## What’s new in v1.1.0 (Nov 18, 2026). Live since Nov 18 (deed.page v33)
Ady's 8-feature spec (SPEC.md, "v1.1.0 spec"):
1. **Last-session cue + Target**: Quick Log shows "Last time: 205 lb × 6 @ RPE 9" (with RPE/RIR when tracked), Copy last (now copies the effort too), and "Target: 205 lb × 7 or 210 lb × 6" based on your best set last session. Tap a target to pre-fill it. It's hidden when the green "Ready to progress" badge is showing.
2. **Rest per exercise**: Settings → Rest timer is the default (90 s). If you change the timer during a rest (±15 s or a 60/90/120 preset), that exercise keeps the new length. Quick Log has a "Rest" pill to pick one, and Settings lists exercises with their own rest and has "Use default for all".
3. **Link Superset** toggle in Quick Log: the current exercise becomes A1, the next one you pick is A2 (Add takes it up to A4). Logging A1 loads A2 with no rest, and the rest timer starts after the last one in the round. Supersets from your plan still take priority.
4. **Plates / Warm-up** button next to Weight: a barbell diagram using your bar (45/35/25/15 lb, 20/15/10/7 kg, or a custom weight) and the plates you have (default 45, 25, 10, 5, 2.5 lb / 20, 15, 10, 5, 2.5, 1.25 kg; 35 lb and 25 kg can be switched on). One tap queues 3 warm-ups (50% × 10, 70% × 6, 85% × 3, rounded to weights you can load, tagged W). Each one loads after you log the last, then your work set comes back. In a workout it adds 3 W rows before your work sets.
5. **Routines** (Plan tab → My routines): start from Push / Pull / Legs / Upper / Lower or a blank one. Set target sets and rep ranges, reorder, add exercises from the library or your own. "Start Routine" loads the queue onto Home (hero, Today's exercises, a queue strip in Quick Log). After the target sets it moves to the next exercise, and you can tap any exercise to jump to it.
6. **Notes**: a collapsible Notes box per exercise in Quick Log (also in the workout screen and the exercise library window). The library window now opens with the step-by-step instructions showing.
7. **Finish Workout**: a big button at the bottom of Today's sets opens a recap with time, working sets vs warm-ups, volume (working sets only), muscle groups with working sets, new PRs, and **Copy / Share Summary** (share sheet on phones, clipboard otherwise).
8. **Settings → Body**: waist/chest/arms/thighs (in or cm) with a trend vs the last entry and since the first, sparklines, and a history you can delete from (with Undo). Daily check-in toggles (Protein goal hit, Creatine taken, Hydration goal) plus a 7-day grid.
Extras: the workout screen reopens if the app reloads mid-workout. A brand-new custom exercise is confirmed with an Undo toast. Settings switches are bigger. The first working set is pre-filled from last time (as before).
Data: still schema 5, and every old key is kept. New optional fields: `routines`, `measurements`, `checkins`, `exercises[].rest`, `exercises[].note`, `settings.bar_lb/bar_kg/plates_lb/plates_kg/meas_unit`, `meta.qlss`, `meta.wuq`. Backups carry them, Merge combines them, and older backups load unchanged. Tests: `node --test tests/core.test.js tests/core_v110.test.js`, `python3 tests/e2e_v110.py` (screenshots in screenshots/v110/).

## What’s new in v1.0.4 (Nov 17, 2026)

1. **“Leave workout?” on back.** The phone’s back gesture or the Back arrow in workout mode now opens an in-app sheet (no `window.confirm`) that says plainly what is saved: “Your progress is saved. 4 sets + 1 warm-up are stored on this phone” or “Nothing is logged yet. Only sets you tick ✓ are saved”. It also says the clock keeps running and unticked rows are only targets. Buttons: **Keep training**, **Leave · keep it running**, **Finish workout now** (or **End workout** when nothing is logged). The Home button skips the question and shows “Workout still running · 3 sets saved” with **Resume**.
2. **Tap-to-expand lift charts with pinch zoom.** Tap a lift chart (or **Expand · pinch to zoom**) for a full-screen chart: pinch or −/+ to zoom the time range, drag to move, double-tap or **Show all** to reset, tap a point to see that day’s sets. Metric tabs work there too. The phone back gesture closes it.
3. **PR alerts open the chart.** The PR toast (“🏆 PR! … · View chart ›”), the “New PR!” burst (now tappable for 2.6 s) and each PR in the workout summary open that lift’s chart on e1RM with the PR ringed in gold, a “New PR” banner and its session highlighted. In workout mode the chart opens on top of the workout, so Back returns to it.
4. **New logo.** Champion Gold (flexing arm, rising bars, arrow) as the app icon (any + maskable 192/512), favicon (ico/16/32), Apple touch icons (180/167/152/120), in the app bar and on the Flex Card / share image. The service worker precaches them; cache is `liftlog-v1.0.4`.
5. The last three `window.confirm` calls (Delete session, Repeat over an active workout, Finish with nothing ticked) are in-app sheets now.

Tests: `python3 tests/e2e_v104.py` (104 checks at 412 px Fold7 cover and 884 px unfolded; screenshots in `screenshots/v110/01–04`). `bash tests/run_all.sh` runs every suite. Older tests that expected Back to close the workout silently now pick “Leave · keep it running” (marked `v1.0.4`). `e2e_v100.py` reads the version from `LL_EXPECT`.

## What’s new in v1.0.3 (Nov 14, 2026)

Fixes from a simulated 1–2 hour gym session (fresh phone + a phone with 3 weeks of history; 360, 412 and 884 px wide, touch):
1. **Log set never hidden.** On narrow phones (360 px) the rest-timer bar could cover the whole Log set button; the page now scrolls it clear even when it is fully covered or pushed down. "Log set" no longer wraps onto two lines.
2. **No backup banner popping in mid-workout.** The reminder used to appear above the logger right after a set, pushing Log set off screen. On Home it now waits until the workout is finished (Settings still shows it).
3. **Live volume after fixing a typo.** Editing a done set (e.g. 1040 → 104) now updates the workout header volume right away.
4. **Gym names in search.** "cable fly", "hip thrust", "rdl", "ohp", "military press", "hamstring curl", "db row", "skullcrusher" and more find the right library exercise ("hamstring curl" used to suggest Hammer Curl).
5. **Day one is a baseline, not a PR.** A second set in your first-ever session no longer shows "🏆 PR!" / "NEW PR" while the summary says "baseline".
6. **After Finish, Home says "Finished today · Continue training"** instead of "Start workout" (which restarted a 0:00 clock on top of the day's volume).
7. **Snapshot counts match History:** "2 sets + 1 warm-up" instead of counting warm-ups as sets.
8. **Bigger tap targets:** the toast Undo button (was 34×20 px) and the workout progress dots (were 6 px tall). Chart PR legend no longer crowds the top axis label. Body-weight dates use the app's date format.

## What’s new in v1.0.2 (Nov 14, 2026)

1. **Times one hour ahead (root cause + fix).** The app had no fixed offset: every set is stored in universal time (ISO, `Z`) and shown with the browser’s own local time. The hour came from the **time-zone rules**: British Columbia stopped changing clocks in 2026, and tz database 2026b+ (and the ICU inside current Chrome, e.g. Chrome 156) put `America/Vancouver` on **UTC−7 all year from Nov 1, 2026** (“MST”/“Pacific Daylight Time”). A browser using those rules shows 9:14 AM PST as 10:14 AM, while a phone, OS or other app with older rules still shows PST (UTC−8). The CSV used the same browser rules, so it said 10:12 for 17:12Z. Fixes:
   - New **Settings → Time zone** row: shows the zone and offset the app uses and the current time (“should match your phone’s clock”), plus a note when the browser is on the new BC rules. **Change** lets you pick Automatic (default), Pacific (US rules), Always UTC−8, Always UTC−7, Mountain, Central or Eastern. The choice only changes how times are shown (screen + CSV); stored data never changes.
   - All set times, snapshot times and CSV date/time columns go through one helper (`Core.localParts`): device zone via plain `Date` getters, or the chosen zone. No ISO/UTC slicing for local time.
   - Stored data needed no migration: every version stored `logged_at` / `started_at` as UTC ISO strings.
2. **Snapshots in the full backup.** The backup file (download and share sheet) now has a `snapshots` list: the 3 newest, each `{ id, at, reason, workouts, sets, data }`. Snapshots never contain nested snapshots, and a `snapshots` key is never kept inside the data, so backups can’t grow recursively. Import validates each one (id, date, data checked like a backup; damaged ones are skipped and listed) and shows “N snapshots in the backup”. **Replace:** the backup’s snapshots replace this phone’s, keeping the “Before import” safety copy as the newest (so 2 from the backup + the safety copy). Older backups without snapshots leave the phone’s snapshots alone. **Merge:** union de-duplicated by id and by content, newest 3 kept.

Limits: the app can’t read the phone’s status-bar clock, only the browser’s zone rules, so when the two disagree you pick the matching option once in Settings → Time zone. With a chosen zone, day boundaries (which day a set counts for, streaks, the calendar) still follow the device; only sets logged between midnight and 1 AM could differ. Only 3 snapshots are kept, so on Replace or Merge the “Before import” safety copy takes one of the 3 slots.

## What’s new in v1.0.1 (Nov 14, 2026)

Polish:
1. **Instant Settings status.** "Storage protection" and "Stored in" resolve on page load (also offline). `persisted()` has a 1.5 s timeout fallback, and both rows re-render every time Settings opens.
2. **Lock-screen rest timer.** While a rest runs with sound on, a looped inaudible Web Audio buffer keeps the page's audio alive and the end chime is scheduled on the audio clock. It uses an "ambient" audio session so music keeps playing, and stops when the timer ends or is cancelled. Timing still comes from `Date.now()`.
3. **Complete backups/snapshots.** Backup, import (Merge/Replace, validated) and the 3 snapshots carry history, custom exercises, body weight, the active split plan and settings. Merge keeps your settings and fills in only the missing ones. Round-trip tests cover this.
4. **Offline picture fallback.** A JS error listener (CSP-safe, no inline handlers) hides broken images and shows the exercise name + "Offline" instead, also for images rendered later. It retries when the connection returns.

Fixes:
1. Snapshot **Restore** works, with an in-app "Are you sure?" (no more `window.confirm`, which some home-screen apps suppress).
2. The snapshot list loads reliably (reads IndexedDB and the local copy, reconnects a stale database, shows "Loading…" and retries once).
3. Quick-log search includes the full built-in library ("bench" finds Barbell Bench Press etc.).
4. Rest timer: Pause/Resume and −15 s; tapping the bar opens a full-screen timer.
5. History counts only completed workouts (finished, or a past day with a working set); an unfinished one is noted separately.
6. The first time you log an exercise, it records a baseline instead of "No PRs today".
7. Times use the device's local time (no manual offsets anywhere); tested in UTC-7 (no DST), Los Angeles (summer and winter) and Berlin on the DST change day.
8. Editing a logged set updates the Reps/Weight boxes.
9. "Same again" copies the last working set and skips warm-ups.
10. "Goal & level" opens a small picker instead of the 4-step setup.
11. Rest bar, toasts and banners no longer cover Log set or the bottom nav (two-row bar; toasts move to the top while resting).
12. "Not yet protected" storage shows a working **Enable protection** button.
13. Removed the false "This browser is blocking storage" warning (shown when only IndexedDB hiccuped while the local copy was fine).
14. **Erase everything** asks first, says a snapshot is saved, and saves it before erasing.
15. Set counts read the same everywhere: "3 sets + 1 warm-up".
16. lb → kg → lb is lossless (135 stays 135).

Limits: iOS can still suspend a locked page, and the ambient keep-alive respects the silent switch, so the lock-screen timer and chime can't be guaranteed there. `persist()` is granted by the browser's own rules. Data, schema (5) and the service-worker strategy are unchanged; v1.0.0 data upgrades as is.

## What’s new in v1.0.0 (Nov 13, 2026)

Code comments mark each part as `PILLAR 1` … `PILLAR 6`. Still 100% free, no accounts, local-only, no frameworks.

1. **Speed.** Link exercises into a **superset** (2) or **circuit** (3+) from the day editor (link button between exercises); linked cards get a coloured left border and an "A1 / A2" badge. Logging a set auto-advances to the next exercise in the group and the **rest timer only starts after the round**. Tap any logged set for a **quick-action tray**: ± weight, ± reps, Duplicate, Edit, Delete (with an **Undo** toast); swipe left or press Delete on a focused set also deletes with Undo. Each exercise group has a 1-tap **Same** button. A past session has **Repeat This Workout**, which loads its exercises, set counts and exact weights × reps into today.
2. **Data.** Backups go to the **share sheet** as a `.json` file when `navigator.canShare({files})` is true (cancel does not count as a backup), otherwise they download. **Rolling snapshots** (newest 3, stored in IndexedDB): once a day, and automatically before import, restore, deleting a session or exercise, and erase. Settings → Snapshots lists them with 1-tap restore (asks first, and snapshots the current data before restoring).
3. **Analytics.** Lift charts have tabs: **Max Weight / e1RM** (Epley, working sets only) **/ Session Volume**, keyboard arrow navigation. Optional **RPE 6–10 or RIR 0–4** pills (Settings → Effort, default off), stored on the set, shown as "@8" / "2 RIR", written to CSV as trailing `rpe,rir` columns and kept in JSON. A green **progress nudge** ("Ready to progress: Try 125 lb × 8 or 120 lb × 13") appears when every working set last time hit the top of the rep range (default 8–12); tap to pre-fill.
4. **Visuals.** The Plan tab has a front/back **SVG body heatmap** of this week’s working sets (5-step legend, a text label per muscle). Library items open an **exercise detail** sheet: primary and secondary muscles, equipment, 3 form cues, picture (tap for the big viewer) and the full how-to folded underneath.
5. **Rest timer, offline, shortcuts.** Optional **lock-screen rest timer** (Settings, default off) via the Media Session API: title "Rest 1:23", exercise name, position state, +30 s (seek forward) and Skip (next track); a silent looped audio clip only starts after a tap. The service worker precaches the whole shell and all thumbnails, big pictures are cache-first at runtime, code stays network-first with a 4 s timeout, so offline boot is instant. Manifest **shortcuts**: Start Workout, View Plan, Export Backup (`?action=start|plan|backup`, also `#start` etc.).
6. **Storage + import.** **IndexedDB is the primary store** (tiny promise wrapper, `store.js`); the in-memory state stays synchronous and every save is mirrored to localStorage. First run on v1 does a **one-time verified migration** (written, read back, compared) and never deletes the localStorage copy. No IndexedDB (or it hangs) → the app runs from localStorage. A per-save revision number decides which copy is newer at startup. **Import** is validated first and previews "Found N workouts, M sets — Merge or Replace?" with Cancel; damaged rows are listed and skipped; a snapshot is taken first; Merge dedupes by id (same-name exercises and same-day sessions join yours).

**UI refresh (ideas from the IRONPULSE reference, rebuilt in our own CSS/JS, no CDN/fonts):** premium near-black theme with emerald accent and amber for streaks/PRs (light theme adapted, WCAG AA), sticky glass header with bolt brand, streak pill and a 1-tap lb/kg toggle, glassy bottom nav, a hero card for today (title, exercise count, est. minutes, big Start button, today’s-sets ring), 24 px cards, pill buttons, pop-in sheets, a pulsing **NEW PR** badge, live session volume in workout mode, rest presets 60/90/120 s, and an end-of-workout **Flex Card** (volume, sets, PRs, duration, streak) that shares a rendered PNG + text, or copies the text to the clipboard. All numbers are your real data.

Data: schema 4 → 5 adds optional fields only (`set.rpe`, `set.rir`, plan `superset`, `meta.rev`, `settings.effort`, `settings.lockscreen`). v0.4.0 and v0.3.1 data upgrade in place.

Limits: sharing files needs iOS Safari 15+ / Chrome Android (otherwise download). The lock-screen timer is opt-in, may pause your music, and iOS support for Media Session controls is limited. Manifest shortcuts don’t exist on iOS. Export Backup from a shortcut needs one tap (browsers require a gesture). The localStorage mirror is capped at ~5 MB by browsers (IndexedDB keeps working beyond that). Exercise facts live in `plan.js`. The Flex Card PNG needs canvas + file sharing; otherwise text is shared or copied.

## What’s new in v0.4.0 (Nov 13, 2026)

Code comments mark each part as `UPGRADE 1` … `UPGRADE 5`.

1. **Storage safeguards.** After the first logged set or settings change of a session, the app checks `navigator.storage.persisted()` and, if needed, calls `persist()` (at most weekly, since Firefox shows a prompt). Settings → Data shows "Storage protection". Every localStorage write goes through `Core.safeWrite` (try/catch). On `QuotaExceededError` the app keeps working in memory and shows a toast with a **Back up** button (the app has no IndexedDB). A **backup reminder** banner on Home and Settings appears every 20 workouts or 30 days since the last export (30 days needs at least one new workout). It has 1-click **Download backup** and **Remind me later** (snoozes 3 days).
2. **Timers.** The rest timer stores its end timestamp (`meta.rest.end`). Remaining time is `end − Date.now()`, so it stays right through throttling, a locked screen or a reload. `setInterval` only repaints. The workout clock is `Date.now() − started_at`. **Screen Wake Lock** is held during an active workout and while a rest timer runs. It is re-requested on `visibilitychange` and released on finish or discard. A **Web Audio chime** (two synthesized notes, no files) plays at 0:00 with the vibration. The AudioContext is unlocked on the first tap. There is a guard against double firing, and no stale chime if the tab was frozen for more than 15 s. Settings has a "Chime when rest ends" toggle.
3. **Voice ("Tap or Speak").** The app checks for `SpeechRecognition`/`webkitSpeechRecognition`. If neither exists, the mic is shown but `aria-disabled` with the tooltip "Voice logging isn't supported in this browser", and tapping it explains why. The live transcript shows while you speak. A **confirmation pill** (e.g. "Bench Press · 185 lb × 8") with **Confirm / Edit / ✕** appears before anything is saved. There is no auto-save any more. Edit pre-fills the Quick Log fields. Exercise names are fuzzy-matched to your exercises first, then to the library. "warm up" and "to failure" are understood.
4. **Gym floor.** **Last time: 185 lb × 8** shows in Quick Log (last working set) with a **Copy last** button that pre-fills weight and reps. A **plate calculator** button sits next to the weight. It shows plates per side for a 45 lb bar (45/35/25/10/5/2.5) or a 20 kg bar (25/20/15/10/5/2.5/1.25), with a barbell picture, the per-side list, any remainder plus the closest loadable weight, and "Use this weight". The **set type** can be Normal / Warm-up (W) / Failure (F) in Quick Log, the edit sheet and workout mode (tap the set number). Warm-ups are excluded from volume, the weekly muscle heatmap, 1RM charts and PRs. Failure sets count as working sets. W/F badges show in history. `set_type` is appended as the last CSV column, and JSON backups carry `kind`. Old backups without it restore as normal sets. Also fixed: the weight number was clipped ("18" for 185) on phones under ~420px.
5. **index.html.** Meta description, Open Graph (`og:title`, `og:description`, `og:type`, `og:url`, `og:image`), a Twitter card, a canonical link and a styled `<noscript>` message.

Data: schema 3 → 4 adds optional fields only (`meta.backup`, `meta.persist`, `meta.rest`, `settings.sound`, `set.kind = 'failure'`). v0.3.1 data upgrades in place and nothing is removed. The service worker logic is unchanged (version bump only).

Limits: Wake Lock needs iOS 16.4+ (Safari; it works in a Home Screen app from iOS 18.4) and Chrome 84+. Without it the app works, but the screen may sleep. iOS Safari has no Web Speech recognition in most versions, and in-app WebViews usually lack it, so the mic shows as disabled there. iOS may only play the chime after a tap in the current session, and the hardware silent switch mutes it. `persist()` is granted by the browser's own rules (Chrome: installed or frequently used sites; Safari: Home Screen apps). Exporting backups is still the only real safety net.

## What’s new in v0.3

- **Redesign:** premium dark theme (light theme too) with an orange-pink accent, hero card for today’s workout (day, muscles, exercises, sets, est. minutes, big Start workout), weekly progress ring, streak flame, today/tomorrow peek, big image cards, muscle chips, inline SVG icons, smooth animations. Responsive: phone (390px) and Z Fold inner screen (~900px, 2 columns).
- **Back + Home everywhere:** every sub-screen, sheet and overlay has a Back button (top-left) and a Home button; the phone back gesture closes the top view instead of leaving the app (history.pushState/popstate). Bottom nav: Home, Plan, History, Settings.
- **Tap to enlarge:** tap any exercise picture for a full-screen viewer with the 800px originals from free-exercise-db, smooth start/end animation, play/pause, speed (½×, 1×, 2×), Start/End frames, pinch or double-tap zoom, swipe down / back / Close to exit, and sets × reps + form cues + mistakes.
- **Workout mode:** step through each exercise with a big picture, set rows (weight/reps steppers + checkbox), last session’s numbers and an overload tip, auto rest timer with a ring countdown (−15/+15/Skip) that says what is next, up-next preview, minimise with back and resume later, finish summary with PRs, per-exercise breakdown and confetti. Haptic buzz on set done (can be turned off).
- **Onboarding:** goal, days per week (3–7), experience, units. Existing v0.2 users skip it (data migrates in place; same localStorage key).
- Friendlier empty states, exercise library filter chips, plan day detail with swap as a sub-page.

## What’s in v0.2

- **Weekly plan:** choose 3, 4, 5 (default), 6 or 7 training days on first open or in Settings. The Log screen shows today’s workout (name, sets × reps, form images). Saturday/Sunday are rest on the 5-day plan; the 7-day plan adds Saturday full body and Sunday active recovery.
- **Form:** each exercise has start/end photos (bundled from the public-domain [free-exercise-db](https://github.com/yuhonas/free-exercise-db), Unlicense) that alternate like a GIF, plus 3–4 form cues, common mistakes, and target muscles. Tap **Form** to read them. A **Watch** button appears only if a YouTube link is saved on that exercise (`videos` field — add links later).
- **Swap exercises** on the Plan tab. Changes stay on the phone.
- **Trainer tools** kept off the main path: rest timer (auto-starts after a set, with vibrate/chime), last-session numbers and overload tips, plate calculator, warm-up set calculator, supersets on arm day, workout duration + finish summary, weekly muscle heatmap, history calendar, PR celebration, body-weight log, JSON backup (CSV export still there).

## Add to home screen
- Android (Chrome): open the link, then tap ⋮ and choose "Add to Home screen" / "Install app".
- iPhone (Safari): open the link, tap Share, then "Add to Home Screen". Open it from the icon.

## v3.0.0
Dark / Light / System theme; colour theme follows Female/Male unless you choose your own ("Match my look" to go back). Text size Standard / Large. WCAG AA text contrast in all 10 theme combinations. Progress shows exact date ranges, units on every number, honest notes for short data; Muscles shows main-muscle sets (1 each) vs helper sets (½ each). The on-screen keyboard never covers the field you're typing in or Log set.

## v3.1.0
Exercise Library: instant search plus combinable filters (primary muscle, equipment, type, level, movement category, favourites), "Clear all" and a live result count. Technique guide in every exercise sheet (library, workout "Form", Quick Log ⓘ): demonstration matching your Female/Male setting, primary/secondary muscles, equipment, starting position, step-by-step, common mistakes and safety. 91 full guides in app/guides.js (lazy-loaded, precached offline); your own exercises get a basic safe-form guide plus your notes.
