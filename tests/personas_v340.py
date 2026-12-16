"""Stage 4: simulated persona walkthroughs against the real local app (not live users).
About 100 scripted people, aged 12–70, with mixed goals. Logs confusion counts.
Serve app/ on :8931 first."""
import json, os, random
from collections import Counter
from datetime import datetime
from llhelp import *
from playwright.sync_api import sync_playwright

SH = os.environ.get('LL_PERSONA_SHOTS', '/workspace/gym-app/screens/v341/')
os.makedirs(SH, exist_ok=True)
OUT = os.path.join(SH, 'persona-log.json')
WED = utc_ms(datetime(2026, 11, 18, 18, 0))
SAT = utc_ms(datetime(2026, 11, 21, 18, 0))
SMALL = (360, 780)

AGES = list(range(12, 18)) + list(range(18, 30)) + list(range(30, 45)) + list(range(45, 61)) + list(range(61, 71))
GOALS = ['start_exercise', 'no_equipment', 'dumbbells', 'gym_plan', 'frozen_shoulder', 'shoulder_pain', 'back_pain', 'neck_pain', 'stretch', 'rest_recover', 'log_set', 'check_progress', 'search']
EQUIP = ['none', 'dumbbells', 'gym']

def make_personas(n=100):
    random.seed(40)
    out = []
    # guarantee coverage of key stories first
    seeds = [
        (12, 'no_equipment', 'none', 'train', 'A 12-year-old with no weights wants to start'),
        (13, 'frozen_shoulder', 'none', 'train', 'A 13-year-old with a stiff shoulder looks for pain relief'),
        (14, 'rest_recover', 'none', 'rest', 'A 14-year-old on a rest day'),
        (16, 'dumbbells', 'dumbbells', 'train', 'A 16-year-old with a pair of dumbbells'),
        (18, 'start_exercise', 'none', 'train', 'An 18-year-old beginner, first open'),
        (22, 'gym_plan', 'gym', 'train', 'A 22-year-old gym-goer starting today’s plan'),
        (28, 'log_set', 'gym', 'train', 'A 28-year-old who just wants to quick-log a set'),
        (35, 'frozen_shoulder', 'gym', 'rest', 'A 35-year-old with frozen shoulder on a rest day'),
        (42, 'back_pain', 'none', 'train', 'A 42-year-old with lower back pain'),
        (47, 'search', 'gym', 'train', 'A 47-year-old who searches the library'),
        (55, 'neck_pain', 'none', 'rest', 'A 55-year-old with neck pain on a rest day'),
        (63, 'stretch', 'none', 'rest', 'A 63-year-old who wants a gentle stretch'),
        (68, 'shoulder_pain', 'none', 'train', 'A 68-year-old with shoulder pain'),
        (70, 'check_progress', 'gym', 'train', 'A 70-year-old checking progress'),
    ]
    for i, (age, goal, eq, day, why) in enumerate(seeds, 1):
        out.append({'id': i, 'age': age, 'goal': goal, 'equip': eq, 'day': day, 'why': why})
    while len(out) < n:
        age = random.choice(AGES)
        goal = random.choice(GOALS)
        eq = 'none' if goal == 'no_equipment' else ('dumbbells' if goal == 'dumbbells' else random.choice(EQUIP))
        day = 'rest' if goal == 'rest_recover' else random.choice(['train', 'train', 'rest'])
        out.append({'id': len(out)+1, 'age': age, 'goal': goal, 'equip': eq, 'day': day,
                    'why': f'Age {age}, {goal}, {eq}, {day} day'})
    return out[:n]

def new_hist():
    path = '/tmp/v340-persona.json'
    make_history(path, end=datetime(2026, 11, 17), weeks=1, extra_settings=dict(onboarded=True, look_asked=True, install_dismissed=True, gender='x'))
    db = json.load(open(path)); db['sessions']=[]; db['sets']=[]; db['exercises']=[]; json.dump(db, open(path,'w'))
    return path

def used_hist():
    path = '/tmp/v340-persona-used.json'
    make_history(path, end=datetime(2026, 11, 17), weeks=3, extra_settings=dict(onboarded=True, look_asked=True, install_dismissed=True, gender='m'))
    return path

def in_fold(pg, sel, nav=56):
    return pg.evaluate("""([sel, nav]) => { const e=document.querySelector(sel); if(!e) return false; const r=e.getBoundingClientRect(); return r.width>0 && r.bottom>80 && r.top < innerHeight-nav && r.bottom <= innerHeight-nav+8; }""", [sel, nav])

def tall_ok(pg, sel, n=48):
    bb = pg.locator(sel).first.bounding_box() if pg.locator(sel).count() else None
    return bool(bb) and bb['height'] >= n-0.5

def sideways(pg):
    return not pg.evaluate("document.scrollingElement.scrollWidth <= innerWidth + 1")

def run_persona(pg, person, conf):
    """Return list of confusion tags for this simulated walkthrough."""
    issues = []
    goal, day = person['goal'], person['day']
    if sideways(pg):
        issues.append('page_sideways_scroll')
    # Everyone should see a clear primary or the four tiles
    if day == 'train':
        if not pg.locator('#start-workout').is_visible():
            issues.append('missing_start_on_training_day')
        elif not tall_ok(pg, '#start-workout', 56):
            issues.append('start_button_too_small')
        if not in_fold(pg, '[data-start-path="bodyweight"]'):
            issues.append('bodyweight_not_on_first_screen')
        if not in_fold(pg, '[data-start-path="pain"]'):
            issues.append('pain_relief_not_on_first_screen')
        if person['age'] <= 16 and person['equip'] == 'none' and not in_fold(pg, '[data-start-path="bodyweight"]'):
            issues.append('young_beginner_misses_bodyweight')
    else:
        if not pg.locator('#home-mobility').is_visible():
            issues.append('rest_day_missing_ease_stiffness')
        elif not in_fold(pg, '#home-mobility'):
            issues.append('ease_stiffness_not_on_first_screen')
        if not pg.locator('#empty-workout').is_visible():
            issues.append('empty_workout_missing')

    # Goal-specific path
    try:
        if goal in ('no_equipment', 'start_exercise') and person['equip'] == 'none':
            pg.locator('[data-start-path="bodyweight"]').scroll_into_view_if_needed()
            pg.click('[data-start-path="bodyweight"]', timeout=4000)
            pg.wait_for_selector('#path-start', timeout=4000)
            if 'no weights' not in pg.inner_text('#path-body').lower() and 'bodyweight' not in pg.inner_text('#path-title').lower():
                issues.append('bodyweight_preview_unclear')
            if not tall_ok(pg, '#path-start', 56):
                issues.append('bodyweight_start_too_small')
        elif goal == 'dumbbells':
            pg.click('[data-start-path="dumbbell"]', timeout=4000)
            pg.wait_for_selector('#path-start', timeout=4000)
            if 'dumbbell' not in pg.inner_text('#path-title').lower():
                issues.append('dumbbell_preview_unclear')
        elif goal in ('frozen_shoulder', 'shoulder_pain', 'back_pain', 'neck_pain'):
            want = {'frozen_shoulder': 'Frozen shoulder', 'shoulder_pain': 'Shoulder pain', 'back_pain': 'Lower back', 'neck_pain': 'Neck pain'}[goal]
            if day == 'rest' and pg.locator('#home-mobility').is_visible() and goal != 'frozen_shoulder':
                # rest hero is a valid entry into mobility; pain tile is more specific for frozen shoulder
                pg.locator('[data-start-path="pain"]').scroll_into_view_if_needed()
            pg.locator('[data-start-path="pain"]').scroll_into_view_if_needed()
            pg.click('[data-start-path="pain"]', timeout=4000)
            pg.wait_for_selector('#mob-help', timeout=4000)
            chips = [c.strip() for c in pg.locator('#mob-help .chip').all_inner_texts()]
            if want not in chips:
                issues.append('problem_chip_missing:' + want)
            else:
                pg.locator('#mob-help .chip').filter(has_text=want).click(timeout=4000)
                pg.wait_for_selector('#mob-start', timeout=4000)
                if want.lower() not in pg.inner_text('#mob-title').lower() and want.split()[0].lower() not in pg.inner_text('#mob-title').lower():
                    # Lower back / Neck pain map to routine names Lower back / Neck & tech neck
                    title = pg.inner_text('#mob-title').lower()
                    ok = (goal == 'back_pain' and 'lower back' in title) or (goal == 'neck_pain' and 'neck' in title) or (goal == 'shoulder_pain' and 'frozen' in title) or (goal == 'frozen_shoulder' and 'frozen' in title)
                    if not ok:
                        issues.append('chip_opened_wrong_routine:' + title)
                if not tall_ok(pg, '#mob-start', 56):
                    issues.append('routine_start_too_small')
            if sideways(pg):
                issues.append('mobility_sideways_scroll')
        elif goal in ('stretch', 'rest_recover'):
            if day == 'rest' and pg.locator('#home-mobility').is_visible():
                pg.click('#home-mobility', timeout=4000)
            else:
                pg.locator('[data-start-path="stretch"]').scroll_into_view_if_needed()
                pg.click('[data-start-path="stretch"]', timeout=4000)
            pg.wait_for_selector('#mob-body .mob-tile', timeout=4000)
            if pg.locator('#mob-body .mob-tile').count() != 7:
                issues.append('missing_routines')
        elif goal == 'gym_plan':
            if day == 'train':
                pg.click('#start-workout', timeout=4000)
                pg.wait_for_timeout(400)
                if not (pg.locator('#workout:not(.hidden)').count() or pg.evaluate("!!(window.__liftlog.db.meta && window.__liftlog.db.meta.workout)")):
                    issues.append('start_did_not_open_workout')
        elif goal == 'log_set':
            if pg.locator('#quick-anyway').count():
                if not in_fold(pg, '#quick-anyway'):
                    issues.append('quick_log_below_fold')  # not always confusion, just noted
                pg.locator('#quick-anyway').scroll_into_view_if_needed()
                pg.click('#quick-anyway', timeout=4000)
                pg.wait_for_selector('#ql-drawer, #new-ex', timeout=4000)
                if not pg.locator('#new-ex').is_visible():
                    issues.append('quick_log_did_not_open')
            else:
                issues.append('quick_log_missing')
        elif goal == 'check_progress':
            pg.click('.tabs [data-tab="history"]', timeout=4000)
            pg.wait_for_timeout(300)
            if not pg.locator('#view-history.active, #hist-stats, #prog-tabs').count():
                issues.append('progress_tab_did_not_open')
        elif goal == 'search':
            pg.click('.tabs [data-tab="plan"]', timeout=4000)
            pg.wait_for_selector('#lib-search', timeout=4000)
            pg.locator('#lib-search').scroll_into_view_if_needed()
            pg.fill('#lib-search', 'frozen shoulder')
            pg.wait_for_timeout(250)
            ids = pg.locator('#lib-list .lib-item').evaluate_all('els => els.map(e => e.dataset.lib)')
            if 'pendulum-swings' not in ids:
                issues.append('search_missed_frozen_shoulder')
        # units and theme still present on Home when we start there
    except Exception as e:
        issues.append('walkthrough_error:' + type(e).__name__)
    return issues

def main():
    personas = make_personas(100)
    conf = Counter()
    rows = []
    hist_new, hist_used = new_hist(), used_hist()
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
        for i, person in enumerate(personas):
            now = SAT if person['day'] == 'rest' else WED
            hist = hist_used if person['goal'] in ('gym_plan', 'log_set', 'check_progress', 'search') else hist_new
            ctx, pg, ca = open_page(b, SMALL, now, hist)
            hide_all(pg)
            pg.evaluate('window.scrollTo(0,0)')
            pg.wait_for_timeout(80)
            issues = run_persona(pg, person, conf)
            for tag in issues:
                conf[tag] += 1
            rows.append({**person, 'issues': issues})
            if i == 0:
                hide_toast(pg)
                pg.screenshot(path=SH + '16-persona-01-fold-360.png')
            ctx.close()
            if (i+1) % 20 == 0:
                print(f'... {i+1}/100, issues so far {sum(conf.values())}')
        b.close()
    summary = {'simulated': True, 'n': len(personas), 'with_issues': sum(1 for r in rows if r['issues']),
               'counts': conf.most_common(), 'rows': rows}
    json.dump(summary, open(OUT, 'w'), indent=2)
    print('\nSIMULATED PERSONAS', summary['n'], 'with at least one issue', summary['with_issues'])
    for k,v in conf.most_common():
        print(f'  {v:3d}  {k}')
    open(SH + 'persona-summary.txt','w').write(
        'Simulated users only (Playwright walkthroughs), not real people.\n'
        + f'{summary["n"]} personas, {summary["with_issues"]} had at least one issue.\n'
        + '\n'.join(f'{v}\t{k}' for k,v in conf.most_common())
    )

if __name__ == '__main__':
    main()
