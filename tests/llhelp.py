"""Shared helpers for the v1.0.4+ Playwright tests (Galaxy Z Fold7 cover + unfolded viewports). Serve app/ on :8931 first."""
import json, os, random, sys, uuid
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
BASE = os.environ.get('LL_BASE', 'http://127.0.0.1:8931/')
SHOTS = '/workspace/gym-app/screenshots/'
COVER = (412, 915)    # Galaxy Z Fold7 cover screen (CSS px)
UNFOLD = (884, 980)   # Galaxy Z Fold7 inner screen (CSS px)
errs, ok = [], []
def check(c, m): (ok if c else errs).append(m); print(('PASS ' if c else 'FAIL ') + m, flush=True)
def watch(pg, bag):
    pg.on('console', lambda m: m.type == 'error' and bag.append(f'{m.type}: {m.text}'))
    pg.on('pageerror', lambda e: bag.append(f'pageerror: {e}'))
def utc_ms(local, tz='America/Vancouver'): return int(local.replace(tzinfo=ZoneInfo(tz)).timestamp() * 1000)
def clock_at(ms): return """(() => { const R = Date, off = %d - R.now(); class D extends R { constructor(...a) { if (!a.length) super(R.now() + off); else super(...a); } static now() { return R.now() + off; } } window.Date = D; })();""" % ms
def new_ctx(b, size=COVER, now=None, scripts=(), tz='America/Vancouver', **extra):
    ctx = b.new_context(viewport={'width': size[0], 'height': size[1]}, device_scale_factor=2, is_mobile=True, has_touch=True, accept_downloads=True, timezone_id=tz, **extra)
    if now: ctx.add_init_script(clock_at(now))
    for s in scripts: ctx.add_init_script(s)
    return ctx
def dismiss_splash(pg, instant=True):
    """v3.3.3: drop the intro overlay so existing tests are not blocked or delayed 1.5 s."""
    try:
        pg.evaluate("inst => { try { if (window.__llHideSplash) window.__llHideSplash(!!inst); const s=document.getElementById('splash'); if (s) s.remove(); } catch (e) {} }", instant)
    except Exception:
        pass
def ready(pg):
    pg.wait_for_function('window.__liftlog && !window.__llBooting', timeout=10000)
    dismiss_splash(pg)

def hide_toast(pg): pg.evaluate("document.getElementById('toast').classList.add('hidden')")
def hide_all(pg):
    pg.evaluate("document.getElementById('toast').classList.add('hidden'); const l = document.querySelector('[data-backup-later]'); if (l) l.click();"); pg.wait_for_timeout(120); hide_toast(pg)
def onboard(pg):
    pg.wait_for_selector('#onboard:not(.hidden)')
    pg.click('#onboard [data-goal="muscle"]'); pg.click('#ob-next'); pg.click('#onboard [data-days="5"]'); pg.click('#ob-next')
    pg.click('#onboard [data-level="intermediate"]'); pg.click('#ob-next'); pg.click('#onboard [data-unit="lb"]'); pg.click('#ob-next')
    pg.wait_for_selector('#onboard', state='hidden'); pg.wait_for_function('history.state && history.state.d === 0'); hide_toast(pg)
MEM = lambda pg: pg.evaluate('JSON.parse(JSON.stringify(window.__liftlog.db))')
def skip_rest(pg):
    if pg.locator('#rest-skip').is_visible(): pg.click('#rest-skip')
def ql(pg):
    """v2.1.0: Quick log lives on its own screen (Home is a launchpad). Open it if it isn't showing."""
    if not pg.locator('#new-ex').is_visible(): pg.evaluate("window.__liftlog.openQuickLog()"); pg.wait_for_timeout(120)
def pick(pg, name):
    ql(pg); pg.fill('#new-ex', name); pg.press('#new-ex', 'Enter'); pg.wait_for_timeout(150); hide_toast(pg)
def log(pg, wt, r, kind=''):
    ql(pg); pg.click(f'#set-type [data-k="{kind}"]'); pg.fill('#weight', str(wt)); pg.fill('#reps', str(r)); pg.click('#log-btn'); pg.wait_for_timeout(150)
def make_history(path, end=datetime(2026, 11, 13), weeks=3, extra_settings=None, schema=5):
    """Mon-Fri sessions on the default 5-day plan, like a real v1.0.3 phone (3 working sets, rising 5 lb a week)."""
    random.seed(3); tz = ZoneInfo('America/Vancouver')
    plan = {1: [('barbell-bench-press', 'Barbell Bench Press', 135), ('incline-dumbbell-press', 'Incline Dumbbell Press', 45)],
            2: [('barbell-row', 'Bent-Over Barbell Row', 115)], 3: [('barbell-squat', 'Barbell Squat', 185)], 4: [('overhead-press', 'Standing Overhead Press', 85)],
            5: [('close-grip-bench', 'Close-Grip Bench Press', 115), ('incline-dumbbell-curl', 'Incline Dumbbell Curl', 20)]}
    st = {'unit': 'lb', 'plan_days': 5, 'plan_chosen': True, 'goal': 'muscle', 'level': 'intermediate', 'onboarded': True, 'rest_secs': 90}
    st.update(extra_settings or {})
    db = {'v': 1, 'schema': schema, 'exercises': [], 'sessions': [], 'sets': [], 'bodyweight': [{'date': '2026-11-02', 'weight': 182, 'unit': 'lb'}], 'planCustom': {}, 'settings': st, 'meta': {'rev': 300}}
    start = end - timedelta(days=7 * weeks - 3); d = datetime(start.year, start.month, start.day, tzinfo=tz)
    while d.date() <= end.date():
        dow = (d.weekday() + 1) % 7; wk = (d.date() - start.date()).days // 7
        if dow in plan:
            t = d.replace(hour=18); sid = str(uuid.uuid4())
            db['sessions'].append({'id': sid, 'day': d.strftime('%Y-%m-%d'), 'started_at': t.astimezone(timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')})
            for eid, name, base in plan[dow]:
                if not any(e['id'] == eid for e in db['exercises']): db['exercises'].append({'id': eid, 'name': name, 'created_at': '2026-10-20T01:00:00.000Z', 'library': True})
                t += timedelta(minutes=2); db['sets'].append({'id': str(uuid.uuid4()), 'session_id': sid, 'exercise_id': eid, 'weight': round(base * 0.5), 'unit': 'lb', 'reps': 10, 'kind': 'warmup', 'logged_at': t.astimezone(timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')})
                for k in range(3):
                    t += timedelta(minutes=2); db['sets'].append({'id': str(uuid.uuid4()), 'session_id': sid, 'exercise_id': eid, 'weight': base + 5 * wk, 'unit': 'lb', 'reps': 10 - k, 'logged_at': t.astimezone(timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')})
            db['sessions'][-1]['ended_at'] = (t + timedelta(minutes=3)).astimezone(timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')
        d += timedelta(days=1)
    json.dump(db, open(path, 'w')); return db
def seed_history(ctx, path):
    ctx.add_init_script("if (!localStorage.getItem('liftlog.v1')) localStorage.setItem('liftlog.v1', " + json.dumps(open(path).read()) + ");")
def open_page(b, size=COVER, now=None, hist=None, fresh_onboard=False, scripts=()):
    ctx = new_ctx(b, size=size, now=now, scripts=scripts)
    if hist: seed_history(ctx, hist)
    pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE, wait_until='networkidle'); ready(pg)
    if fresh_onboard: onboard(pg)
    else: hide_all(pg)
    return ctx, pg, ca
def pinch(pg, sel, spread_from, spread_to, steps=6):
    """Synthetic 2-finger pinch on an element (PointerEvents), horizontal around its centre."""
    pg.evaluate("""([sel, a, z, n]) => { const el = document.querySelector(sel), r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const ev = (type, id, x) => el.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: cy, bubbles: true, pointerType: 'touch', isPrimary: id === 1 }));
      ev('pointerdown', 1, cx - a / 2); ev('pointerdown', 2, cx + a / 2);
      for (let i = 1; i <= n; i++) { const d = a + (z - a) * i / n; ev('pointermove', 1, cx - d / 2); ev('pointermove', 2, cx + d / 2); }
      ev('pointerup', 1, cx - z / 2); ev('pointerup', 2, cx + z / 2); }""", [sel, spread_from, spread_to, steps])
def drag(pg, sel, dx):
    pg.evaluate("""([sel, dx]) => { const el = document.querySelector(sel), r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const ev = (type, x) => el.dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: x, clientY: cy, bubbles: true, pointerType: 'touch', isPrimary: true }));
      ev('pointerdown', cx); for (let i = 1; i <= 6; i++) ev('pointermove', cx + dx * i / 6); ev('pointerup', cx + dx); }""", [sel, dx])
def tap_at(pg, sel, x_frac, times=1):
    pg.evaluate("""([sel, f, n]) => { const el = document.querySelector(sel), r = el.getBoundingClientRect(), x = r.left + r.width * f, y = r.top + r.height / 2;
      for (let i = 0; i < n; i++) { el.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9, clientX: x, clientY: y, bubbles: true, pointerType: 'touch', isPrimary: true }));
        el.dispatchEvent(new PointerEvent('pointerup', { pointerId: 9, clientX: x, clientY: y, bubbles: true, pointerType: 'touch', isPrimary: true })); } }""", [sel, x_frac, times])
def finish(name):
    print(f'\n{name}: {len(ok)} passed, {len(errs)} failed')
    for e in errs: print('  FAIL', e)
    sys.exit(1 if errs else 0)
