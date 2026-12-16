#!/usr/bin/env python3
"""Record a 2–3 minute Lift Log v2.0.0 walkthrough for ChatGPT review.
Uses a fresh Playwright context and seeded sample history only — never real user data.
"""
import json, os, sys, time, uuid
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright

BASE = os.environ.get('LL_BASE', 'http://127.0.0.1:8944/')
COVER = (412, 915)
VIDEO_SIZE = {'width': 412, 'height': 915}  # match viewport; 2x size letterboxed with dsf=2
OUT_DIR = '/tmp/liftlog-demo'
HIST = '/tmp/liftlog-demo-history.json'
SHOT_DIR = '/workspace/gym-app/screenshots/demo'
TZ = ZoneInfo('America/Vancouver')
# Monday evening so today's plan is Chest + Biceps
NOW = datetime(2026, 11, 16, 18, 20, tzinfo=TZ)
NOW_MS = int(NOW.timestamp() * 1000)

# Full 5-day plan lifts with starting working weights (lb). Isolation moves climb slower.
PLAN = {
    1: [  # Chest + Biceps
        ('barbell-bench-press', 'Barbell Bench Press', 135, 5),
        ('incline-dumbbell-press', 'Incline Dumbbell Press', 50, 5),
        ('dumbbell-fly', 'Dumbbell Fly', 25, 2.5),
        ('barbell-curl', 'Barbell Curl', 70, 5),
        ('hammer-curl', 'Hammer Curl', 30, 2.5),
    ],
    2: [  # Back + Triceps
        ('barbell-row', 'Bent-Over Barbell Row', 135, 5),
        ('lat-pulldown', 'Wide-Grip Lat Pulldown', 120, 5),
        ('seated-cable-row', 'Seated Cable Row', 120, 5),
        ('rope-pushdown', 'Rope Triceps Pushdown', 45, 2.5),
        ('skullcrusher', 'EZ-Bar Skull Crusher', 70, 5),
    ],
    3: [  # Legs
        ('barbell-squat', 'Barbell Squat', 185, 5),
        ('romanian-deadlift', 'Romanian Deadlift', 155, 5),
        ('leg-press', 'Leg Press', 270, 10),
        ('lying-leg-curl', 'Lying Leg Curl', 70, 5),
        ('standing-calf-raise', 'Standing Calf Raise', 135, 5),
    ],
    4: [  # Shoulders + Abs
        ('overhead-press', 'Standing Overhead Press', 95, 5),
        ('lateral-raise', 'Dumbbell Lateral Raise', 20, 2.5),
        ('face-pull', 'Face Pull', 40, 2.5),
        ('cable-crunch', 'Cable Crunch', 50, 5),
        ('hanging-leg-raise', 'Hanging Leg Raise', 0, 0),
    ],
    5: [  # Arms
        ('close-grip-bench', 'Close-Grip Bench Press', 115, 5),
        ('incline-dumbbell-curl', 'Incline Dumbbell Curl', 25, 2.5),
        ('skullcrusher', 'EZ-Bar Skull Crusher', 70, 5),
        ('concentration-curl', 'Concentration Curl', 25, 2.5),
        ('tricep-kickback', 'Triceps Kickback', 20, 2.5),
    ],
}

def iso(dt):
    return dt.astimezone(timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')

def make_sample_history(weeks=6, end=datetime(2026, 11, 13)):
    """A few weeks of realistic gym history for charts. Synthetic only."""
    db = {
        'v': 1, 'schema': 5,
        'exercises': [], 'sessions': [], 'sets': [],
        'bodyweight': [],
        'planCustom': {},
        'settings': {
            'unit': 'lb', 'plan_days': 5, 'plan_chosen': True,
            'goal': 'muscle', 'level': 'intermediate', 'onboarded': True,
            'rest_secs': 90, 'weekly_target': 3, 'prog_style': 'normal',
        },
        'meta': {'rev': 400},
    }
    seen = set()
    start = end - timedelta(days=7 * weeks - 3)
    d = datetime(start.year, start.month, start.day, tzinfo=TZ)
    end = datetime(end.year, end.month, end.day, tzinfo=TZ)
    bw = 184.0
    while d.date() <= end.date():
        dow = (d.weekday() + 1) % 7  # Mon=1 … Sun=0
        wk = (d.date() - start.date()).days // 7
        if dow in PLAN:
            t = d.replace(hour=18, minute=5)
            sid = str(uuid.uuid4())
            db['sessions'].append({
                'id': sid,
                'day': d.strftime('%Y-%m-%d'),
                'started_at': iso(t),
            })
            for eid, name, base, step in PLAN[dow]:
                if eid not in seen:
                    db['exercises'].append({
                        'id': eid, 'name': name,
                        'created_at': '2026-09-20T01:00:00.000Z',
                        'library': True,
                    })
                    seen.add(eid)
                # one warmup
                t += timedelta(minutes=2)
                wu = max(0, round((base + step * wk) * 0.5 * 2) / 2) if base else 0
                db['sets'].append({
                    'id': str(uuid.uuid4()), 'session_id': sid, 'exercise_id': eid,
                    'weight': wu, 'unit': 'lb', 'reps': 10, 'kind': 'warmup',
                    'logged_at': iso(t),
                })
                work = base + step * wk
                if step in (2.5,) or (work * 2) % 2:
                    work = round(work * 2) / 2
                for k in range(3):
                    t += timedelta(minutes=2)
                    reps = (8 - k) if eid in ('barbell-squat', 'overhead-press', 'barbell-deadlift') else (10 - k)
                    if eid == 'hanging-leg-raise':
                        reps = 10 - k
                    db['sets'].append({
                        'id': str(uuid.uuid4()), 'session_id': sid, 'exercise_id': eid,
                        'weight': work, 'unit': 'lb', 'reps': max(5, reps),
                        'logged_at': iso(t),
                    })
            db['sessions'][-1]['ended_at'] = iso(t + timedelta(minutes=3))
            # body-weight check-in most training days, gently trending down
            if dow in (1, 3, 5):
                bw = round((184.0 - wk * 0.6 - (0.2 if dow == 5 else 0)) * 10) / 10
                db['bodyweight'].append({'date': d.strftime('%Y-%m-%d'), 'weight': bw, 'unit': 'lb'})
        d += timedelta(days=1)
    json.dump(db, open(HIST, 'w'))
    print(f"Seeded {len(db['sessions'])} sessions, {len(db['sets'])} sets, {len(db['exercises'])} lifts → {HIST}", flush=True)
    return db

def clock_script(ms):
    return """(() => { const R = Date, off = %d - R.now();
      class D extends R { constructor(...a) { if (!a.length) super(R.now() + off); else super(...a); }
        static now() { return R.now() + off; } }
      window.Date = D; })();""" % ms

CAP_CSS = """
#demo-cap{position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:2147483647;pointer-events:none;
  background:rgba(12,12,16,.88);color:#fbbf24;font:700 13px/1.25 system-ui,-apple-system,sans-serif;
  padding:7px 14px;border-radius:999px;border:1px solid rgba(251,191,36,.4);white-space:nowrap;
  max-width:92vw;overflow:hidden;text-overflow:ellipsis;box-shadow:0 8px 22px rgba(0,0,0,.4);
  letter-spacing:.01em}
"""

def install_caption(pg):
    pg.evaluate("""([css]) => {
      if (!document.getElementById('demo-cap-style')) {
        const s = document.createElement('style'); s.id='demo-cap-style'; s.textContent=css; document.documentElement.appendChild(s);
      }
      if (!document.getElementById('demo-cap')) {
        const el = document.createElement('div'); el.id='demo-cap'; document.documentElement.appendChild(el);
      }
    }""", [CAP_CSS])

def cap(pg, text):
    install_caption(pg)
    pg.evaluate("t => { const el=document.getElementById('demo-cap'); if (el) el.textContent=t; }", text)
    print(f"  [{time.strftime('%H:%M:%S')}] {text}", flush=True)

def pause(pg, ms):
    pg.wait_for_timeout(ms)

def hide_chrome(pg):
    pg.evaluate("""() => {
      const t = document.getElementById('toast'); if (t) t.classList.add('hidden');
      const l = document.querySelector('[data-backup-later]'); if (l) l.click();
    }""")
    pg.wait_for_timeout(80)
    pg.evaluate("document.getElementById('toast') && document.getElementById('toast').classList.add('hidden')")

def scroll_to(pg, sel, container=None, ms=1100, block='center'):
    pg.evaluate("""([sel, cont, block]) => {
      const el = document.querySelector(sel); if (!el) return;
      const root = cont ? document.querySelector(cont) : null;
      if (root) {
        const top = el.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop
          - (block === 'start' ? 12 : root.clientHeight/2 - el.getBoundingClientRect().height/2);
        root.scrollTo({top, behavior:'smooth'});
      } else {
        el.scrollIntoView({behavior:'smooth', block});
      }
    }""", [sel, container, block])
    pause(pg, ms)

def slow_scroll_by(pg, dy, steps=8, step_wait=160, container=None):
    chunk = dy / steps
    for _ in range(steps):
        if container:
            pg.evaluate("([sel, d]) => { const el=document.querySelector(sel); if (el) el.scrollBy({top:d, behavior:'smooth'}); }", [container, chunk])
        else:
            pg.evaluate("d => window.scrollBy({top:d, behavior:'smooth'})", chunk)
        pause(pg, step_wait)

def close_sheet(pg):
    if pg.locator('#sheet:not(.hidden)').count() and pg.locator('#sheet:not(.hidden)').is_visible():
        pg.keyboard.press('Escape')
        pause(pg, 400)

def skip_rest(pg, show_ms=900, plus30=False):
    """Skip the in-workout rest timer if it appears. Last set of the last exercise has no rest."""
    panel = pg.locator('#wo-rest')
    try:
        panel.wait_for(state='visible', timeout=2500)
    except Exception:
        return False
    pause(pg, show_ms)
    if plus30 and pg.locator('#wo-rest #wr-plus30').count():
        pg.locator('#wo-rest #wr-plus30').click()
        pause(pg, 1400)
    pg.locator('#wo-rest #wr-skip').click()
    panel.wait_for(state='hidden', timeout=4000)
    pause(pg, 350)
    hide_chrome(pg)
    return True

def wo_name(pg):
    loc = pg.locator('#workout .wo-ex-name, #workout h2')
    return loc.first.inner_text().split('\n')[0] if loc.count() else ''

def tick_set(pg, index, show_rest=900, plus30=False):
    rows = pg.locator('#workout .set-row2')
    row = rows.nth(index)
    row.scroll_into_view_if_needed()
    pause(pg, 280)
    row.locator('[data-done]').click()
    skip_rest(pg, show_ms=show_rest, plus30=plus30)
    hide_chrome(pg)

def show_sets(pg):
    """Scroll the workout card so set rows sit above the bottom bar."""
    pg.evaluate("""() => {
      const row = document.querySelector('#workout .set-row2');
      const sc = document.querySelector('.wo-scroll');
      if (!row || !sc) return;
      const r = row.getBoundingClientRect(), s = sc.getBoundingClientRect();
      sc.scrollBy({ top: r.top - s.top - Math.min(220, s.height * 0.32), behavior: 'smooth' });
    }""")
    pause(pg, 700)

def wait_for_exercise(pg, timeout=4000):
    """After the last set, the app auto-advances. Wait for the next card."""
    pause(pg, 900)
    hide_chrome(pg)
    show_sets(pg)
    pause(pg, 500)

def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(SHOT_DIR, exist_ok=True)
    db = make_sample_history()
    t0 = time.time()
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path='/usr/bin/google-chrome',
            args=['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'],
            headless=True,
        )
        ctx = browser.new_context(
            viewport={'width': COVER[0], 'height': COVER[1]},
            device_scale_factor=2,
            is_mobile=True,
            has_touch=True,
            timezone_id='America/Vancouver',
            record_video_dir=OUT_DIR,
            record_video_size=VIDEO_SIZE,
            record_har_path=None,
        )
        ctx.add_init_script(clock_script(NOW_MS))
        ctx.add_init_script(
            "if (!localStorage.getItem('liftlog.v1')) localStorage.setItem('liftlog.v1', "
            + json.dumps(open(HIST).read()) + ");"
        )
        pg = ctx.new_page()
        errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        try:
            pg.goto(BASE, wait_until='networkidle', timeout=30000)
            pg.wait_for_function('window.__liftlog && !window.__llBooting', timeout=15000)
            hide_chrome(pg)
            install_caption(pg)
            ver = pg.evaluate('window.__liftlog.version')
            print(f"Loaded Lift Log {ver}", flush=True)

            # ===== HOME =====
            cap(pg, 'Home dashboard')
            pause(pg, 2400)
            slow_scroll_by(pg, 420, steps=7, step_wait=180)
            pause(pg, 900)
            if pg.locator('#d-last').count():
                scroll_to(pg, '#d-last', ms=1100)
                pause(pg, 2200)
            if pg.locator('#d-prog').count():
                scroll_to(pg, '#d-prog', ms=1100)
                pause(pg, 2400)
            slow_scroll_by(pg, -700, steps=6, step_wait=160)
            pause(pg, 1000)

            # ===== START WORKOUT =====
            cap(pg, 'Start today’s workout')
            pause(pg, 600)
            pg.click('#start-workout')
            pg.wait_for_selector('#workout:not(.hidden)', timeout=8000)
            pause(pg, 2000)

            # Coach + last-time cue
            cap(pg, 'Coach suggestion & last-time cue')
            if pg.locator('#wo-coach').count():
                scroll_to(pg, '#wo-coach', container='.wo-scroll', ms=800)
            pause(pg, 2600)
            if pg.locator('#coach-last').is_visible():
                pg.click('#coach-last')
                pause(pg, 2000)
            if pg.locator('#coach-use').is_visible():
                pg.click('#coach-use')
                pause(pg, 1800)

            # Plates / warm-up
            cap(pg, 'Plates & warm-up helper')
            pg.click('#wo-plates')
            pg.wait_for_selector('#pc-out', timeout=5000)
            pause(pg, 2600)
            if pg.locator('#wu-gen-box').count():
                scroll_to(pg, '#wu-gen-box', container='.sheet-body', ms=1200)
                pause(pg, 2800)
            close_sheet(pg)
            pause(pg, 500)

            # Log exercise 1 — bench — show rest timer + comparison arrow
            # After the last set of an exercise the app auto-advances, so do not also tap Next.
            cap(pg, 'Logging sets · rest timer')
            pause(pg, 400)
            show_sets(pg)
            pause(pg, 600)
            tick_set(pg, 0, show_rest=3200, plus30=True)
            # linger on the comparison arrow
            if pg.locator('#workout .set-row2 .cmp').count():
                cap(pg, 'Set comparison vs last time')
                show_sets(pg)
                scroll_to(pg, '#workout .set-row2 .cmp', container='.wo-scroll', ms=800)
                pause(pg, 2200)
            tick_set(pg, 1, show_rest=800)
            tick_set(pg, 2, show_rest=700)
            wait_for_exercise(pg)
            print('  now on:', wo_name(pg), flush=True)

            # Exercise 2 (auto-advanced from bench)
            cap(pg, 'Incline press · logging sets')
            pause(pg, 1800)
            n = pg.locator('#workout .set-row2').count()
            for i in range(min(3, n)):
                tick_set(pg, i, show_rest=650)
            wait_for_exercise(pg)
            print('  now on:', wo_name(pg), flush=True)

            # Exercise 3 + replace/skip menu briefly (before logging)
            cap(pg, 'Replace / skip menu')
            pause(pg, 400)
            pg.click('#wo-menu')
            pg.wait_for_selector('#wo-menu-sheet', timeout=5000)
            pause(pg, 3200)
            close_sheet(pg)
            pause(pg, 500)
            cap(pg, 'Dumbbell fly · logging sets')
            show_sets(pg)
            pause(pg, 1200)
            n = pg.locator('#workout .set-row2').count()
            for i in range(min(3, n)):
                tick_set(pg, i, show_rest=600)
            pause(pg, 800)
            print('  after fly:', wo_name(pg), flush=True)

            # Finish recap
            cap(pg, 'Finish workout recap')
            pg.click('#wo-finish')
            pg.wait_for_selector('#summary', timeout=8000)
            pause(pg, 2800)
            if pg.locator('#sum-cmp').count():
                scroll_to(pg, '#sum-cmp', container='.wo-scroll', ms=1100)
                pause(pg, 2200)
            slow_scroll_by(pg, 280, steps=5, step_wait=180, container='.wo-scroll')
            pause(pg, 2000)
            pg.click('#wo-done')
            pg.wait_for_selector('#workout', state='hidden', timeout=8000)
            pause(pg, 600)
            hide_chrome(pg)
            install_caption(pg)

            # Progress
            cap(pg, 'Progress · ranges & charts')
            pg.click('.tabs [data-tab="history"]')
            pause(pg, 2400)
            for r, hold in (('7d', 1200), ('90d', 1200), ('30d', 1800)):
                if pg.locator(f'#prog-range [data-r="{r}"]').count():
                    pg.click(f'#prog-range [data-r="{r}"]')
                    pause(pg, hold)
            if pg.locator('#prog-over').count():
                scroll_to(pg, '#prog-over', ms=1100)
                pause(pg, 2600)
            if pg.locator('#pg-records .pr-row').count():
                cap(pg, 'Lift records')
                scroll_to(pg, '#pg-records', ms=800)
                pause(pg, 700)
                pg.click('#pg-records .pr-row >> nth=0')
                pg.wait_for_selector('#lift-records', timeout=5000)
                pause(pg, 3000)
                if pg.locator('#lift-records').count():
                    scroll_to(pg, '#lift-records', ms=1000)
                    pause(pg, 2400)
                pg.click('#view-lift [data-back]')
                pause(pg, 700)

            # Library
            cap(pg, 'Exercise library')
            pg.click('.tabs [data-tab="plan"]')
            pause(pg, 800)
            scroll_to(pg, '#lib-filters', ms=1400, block='start')
            pause(pg, 800)
            cap(pg, 'Library filters')
            pg.select_option('#lib-filters [data-lf="equipment"]', 'dumbbell')
            pause(pg, 2200)
            pg.select_option('#lib-filters [data-lf="equipment"]', '')
            pause(pg, 700)
            cap(pg, 'Exercise detail')
            # bench may be below the fold after reset
            if pg.locator('#view-plan .lib-item[data-lib="barbell-bench-press"]').count():
                scroll_to(pg, '#view-plan .lib-item[data-lib="barbell-bench-press"]', ms=900)
                pg.click('#view-plan .lib-item[data-lib="barbell-bench-press"]')
            else:
                pg.click('#view-plan .lib-item >> nth=0')
            pg.wait_for_selector('#exd-fav, #sheet:not(.hidden)', timeout=5000)
            pause(pg, 3200)
            if pg.locator('#exd-alts').count():
                scroll_to(pg, '#exd-alts', container='.sheet-body', ms=1000)
                pause(pg, 1800)
            close_sheet(pg)
            pause(pg, 500)

            # Programs / builder
            cap(pg, 'Programs')
            scroll_to(pg, '#programs', ms=1300, block='start')
            pause(pg, 2400)
            cap(pg, 'Program builder')
            pg.click('#pg-gen')
            pg.wait_for_selector('#gen-out', timeout=5000)
            pause(pg, 2200)
            if pg.locator('[data-g="days"] [data-v="4"]').count():
                pg.click('[data-g="days"] [data-v="4"]')
                pause(pg, 2400)
            close_sheet(pg)
            pause(pg, 500)

            # Muscle balance
            cap(pg, 'Muscle balance')
            scroll_to(pg, '#muscle-balance', ms=1300, block='start')
            pause(pg, 3200)
            if pg.locator('#mb-low').count():
                scroll_to(pg, '#mb-low', ms=900)
                pause(pg, 2200)

            # Settings weekly goal
            cap(pg, 'Settings · weekly goal')
            pg.click('.tabs [data-tab="settings"]')
            pause(pg, 900)
            scroll_to(pg, '#goal-seg', ms=1200)
            pause(pg, 2200)
            # show the 1–7 picker, leave it on 3
            pg.click('#goal-seg [data-v="5"]')
            pause(pg, 1600)
            pg.click('#goal-seg [data-v="3"]')
            pause(pg, 2800)
            cap(pg, 'Lift Log 2.0 — thanks for watching')
            pause(pg, 3200)

            elapsed = time.time() - t0
            print(f"Walkthrough finished in {elapsed:.1f}s (pre-encode)", flush=True)
            if errors:
                print('Page errors:', errors[:5], flush=True)
        except Exception as e:
            pg.screenshot(path=os.path.join(SHOT_DIR, 'demo-failure.png'))
            print('FAILED:', type(e).__name__, e, flush=True)
            raise
        finally:
            vid = pg.video
            ctx.close()
            browser.close()
            path = vid.path() if vid else None
            if path:
                print('WEBM', path, flush=True)
                open('/tmp/liftlog-demo/webm-path.txt', 'w').write(str(path))
            else:
                print('NO VIDEO PATH', flush=True)
                sys.exit(2)

if __name__ == '__main__':
    main()
