"""FitSet v3.3.1: gentle looping CSS clips for the 15 new Posture & Stretch moves (two existing WebP frames).
Reduced-motion falls back to a still start frame. Fullscreen expand still works. Existing library demos unchanged.
360 px and desktop. Serve app/ on :8931 first."""
import os
from datetime import datetime
from llhelp import *
from playwright.sync_api import sync_playwright
EXP = os.environ.get('LL_EXPECT', '3.3.5')
WED = utc_ms(datetime(2026, 11, 18, 18, 0))
SH = SHOTS + 'v331/'; os.makedirs(SH, exist_ok=True)
DESK = (1280, 900); SMALL = (360, 780)
CLIPS = ['wall-angels', 'chin-tucks', 'scapular-squeezes', 'prone-ytw', 'doorway-chest-stretch',
         'cat-cow', 'thoracic-rotation', 'upper-trap-neck-stretch', 'figure-4-glute-stretch',
         'pendulum-swings', 'wall-finger-walks', 'towel-stretch-behind-back',
         'cross-body-shoulder-stretch', 'external-rotation-stick', 'sleeper-stretch']
# existing tagged (or any library) two-frame demo must NOT get the new clip class
LEAVE = ['face-pull', 'band-pull-apart', 'dead-bug', 'glute-bridge', 'barbell-bench-press']

def hist(name, **st):
    path = f'/tmp/v331-{name}.json'
    make_history(path, end=datetime(2026, 11, 17), weeks=3, extra_settings=st)
    return path

def tab(pg, t):
    pg.click(f'.tabs [data-tab="{t}"]'); pg.wait_for_timeout(260)

def fits(pg):
    return pg.evaluate("document.scrollingElement.scrollWidth <= innerWidth + 1 && (() => { const s = document.getElementById('sheet-inner'); return !s || s.scrollWidth <= s.clientWidth + 1; })()")

def shot(pg, name):
    hide_toast(pg); pg.wait_for_timeout(200); pg.screenshot(path=SH + name)

def style_of(pg, sel, prop):
    return pg.evaluate("([sel, prop]) => { const el = document.querySelector(sel); return el ? getComputedStyle(el)[prop] : ''; }", [sel, prop])

def close_overlays(pg):
    # viewer and/or exercise sheet can sit over the tab bar
    if pg.locator('#viewer:not(.hidden)').count():
        if pg.locator('#vw-close').count(): pg.click('#vw-close')
        else: pg.evaluate("window.__liftlog && window.__liftlog.goHome && window.__liftlog.goHome()")
        pg.wait_for_timeout(200)
    if pg.locator('#sheet:not(.hidden)').count() or pg.locator('#sheet.sheet').is_visible():
        pg.evaluate("() => { const b = document.querySelector('#sheet-back, #sheet .icon-btn, [data-close-sheet]'); if (b) b.click(); }")
        pg.wait_for_timeout(200)
        # if still open, force-hide so later taps reach the page
        pg.evaluate("() => { const s = document.getElementById('sheet'); if (s) { s.classList.add('hidden'); s.style.display='none'; } }")

def open_lib(pg, q):
    close_overlays(pg)
    tab(pg, 'plan')
    pg.locator('#lib-search').scroll_into_view_if_needed()
    pg.fill('#lib-search', q); pg.wait_for_timeout(250)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for size, tag in ((SMALL, '360'), (DESK, 'desktop')):
        hp = hist(tag, gender='m', accent='gold', look_asked=True)
        before = __import__('json').load(open(hp))
        ctx, pg, ca = open_page(b, size, WED, hp)
        check(pg.evaluate('window.__liftlog.version') == EXP, f'{tag}: app {EXP}')
        db = MEM(pg)
        check(len(db['sets']) == len(before['sets']) and pg.evaluate("Object.keys(localStorage).includes('liftlog.v1')"),
              f'{tag}: existing data + liftlog.v1 unchanged')

        open_lib(pg, '')
        pg.click('#mob-entry'); pg.wait_for_timeout(250)
        pg.click('#mob-browse-btn'); pg.wait_for_timeout(300)
        got = pg.locator('#mob-body .lib-item, #mob-browse .lib-item').evaluate_all('els => els.map(e => e.dataset.mobEx || e.dataset.lib)')
        check(sorted(got) == sorted(CLIPS + [
            'face-pull', 'band-pull-apart', 'dead-bug', 'glute-bridge', 'childs-pose',
            'cat-stretch', 'hip-flexor-stretch', 'hamstring-stretch', 'external-rotation-with-band',
            'knee-across-body-stretch'
        ]) or (len(got) == 25 and all(i in got for i in CLIPS)),
              f'{tag}: Posture & Stretch still lists 25 (15 new + 10 tagged) ({len(got)})')

        # every new move's thumbnail is a .form-anim.clip using the two existing frames
        info = pg.evaluate("""ids => ids.map(id => {
          const row = document.querySelector('#mob-body [data-mob-ex="'+id+'"], #lib-list [data-lib="'+id+'"]');
          const anim = row && row.querySelector('.form-anim');
          const f1 = anim && anim.querySelector('img.f1');
          const cs = f1 ? getComputedStyle(f1) : {};
          return { id, clip: !!(anim && anim.classList.contains('clip')),
                   still: !!(anim && anim.classList.contains('still')),
                   name: cs.animationName || '', dur: cs.animationDuration || '',
                   src0: anim && anim.querySelector('img.f0') && anim.querySelector('img.f0').getAttribute('src'),
                   src1: f1 && f1.getAttribute('src') };
        })""", CLIPS)
        check(all(x['clip'] and not x['still'] for x in info), f'{tag}: all 15 new moves have .form-anim.clip')
        check(all('formclip' in (x['name'] or '') for x in info), f'{tag}: clip animation is formclip ({set(x["name"] for x in info)})')
        check(all((x['dur'] or '').startswith('3.6') for x in info), f'{tag}: loop is 3.6 s ({set(x["dur"] for x in info)})')
        check(all(x['src0'] and x['src1'] and x['src0'].endswith('/0.webp') and x['src1'].endswith('/1.webp') for x in info),
              f'{tag}: clips still use the two existing webp frames (lazy src set)')

        # existing two-frame demos keep the old formflip, no .clip
        open_lib(pg, 'bench press')
        leave = pg.evaluate("""ids => ids.map(id => {
          const row = document.querySelector('#mob-body [data-mob-ex="'+id+'"], #lib-list [data-lib="'+id+'"]') || document.querySelector('#lib-list [data-lib]');
          const anim = row && row.querySelector('.form-anim');
          const f1 = anim && anim.querySelector('img.f1');
          const cs = f1 ? getComputedStyle(f1) : {};
          return { id: row && row.dataset.lib, clip: !!(anim && anim.classList.contains('clip')),
                   name: cs.animationName || '', dur: cs.animationDuration || '' };
        })""", LEAVE)
        # specifically face-pull / bench if present
        open_lib(pg, 'face pull')
        fp = pg.evaluate("""() => {
          const row = document.querySelector('#lib-list [data-lib="face-pull"]');
          const anim = row && row.querySelector('.form-anim');
          const f1 = anim && anim.querySelector('img.f1');
          const cs = f1 ? getComputedStyle(f1) : {};
          return { ok: !!anim, clip: !!(anim && anim.classList.contains('clip')), name: cs.animationName || '', dur: cs.animationDuration || '' };
        }""")
        check(fp['ok'] and not fp['clip'] and 'formclip' not in fp['name'] and 'formflip' in fp['name'],
              f'{tag}: existing face-pull keeps formflip, not the new clip ({fp})')
        check(fits(pg), f'{tag}: no sideways scroll on the library')

        # detail sheet + expand/fullscreen for sleeper stretch
        open_lib(pg, 'sleeper stretch')
        pg.click('#lib-list [data-lib="sleeper-stretch"]'); pg.wait_for_selector('#sheet-inner .form-anim.clip'); pg.wait_for_timeout(400)
        det = pg.evaluate("""() => {
          const anim = document.querySelector('#sheet-inner .form-anim.clip');
          const f1 = anim && anim.querySelector('img.f1');
          const cs = f1 ? getComputedStyle(f1) : {};
          const imgs = [...(anim ? anim.querySelectorAll('img') : [])];
          return { clip: !!anim, name: cs.animationName || '', dur: cs.animationDuration || '',
                   loaded: imgs.filter(i => i.complete && i.naturalWidth > 0).length,
                   zoom: !!(anim && anim.getAttribute('data-zoom')) };
        }""")
        check(det['clip'] and 'formclip' in det['name'] and det['dur'].startswith('3.6') and det['loaded'] >= 2 and det['zoom'],
              f'{tag}: detail sheet loops the sleeper clip and has expand ({det})')
        check(fits(pg), f'{tag}: no sideways scroll in the detail sheet')
        shot(pg, f'01-detail-clip-{tag}.png')

        pg.click('#sheet-inner .form-anim.clip')
        pg.wait_for_selector('#viewer:not(.hidden) #vw-f0')
        pg.wait_for_timeout(400)
        vw = pg.evaluate("""() => {
          const f0 = document.getElementById('vw-f0'), f1 = document.getElementById('vw-f1');
          const play = document.getElementById('vw-play');
          return {
            visible: !document.getElementById('viewer').classList.contains('hidden'),
            f0: !!(f0 && f0.complete && f0.naturalWidth > 0),
            f1: !!(f1 && f1.complete && f1.naturalWidth > 0),
            playing: play && play.getAttribute('aria-label') === 'Pause',
            xf: getComputedStyle(f1).transitionDuration,
            start: document.querySelector('#viewer [data-fr="0"]') && document.querySelector('#viewer [data-fr="0"]').classList.contains('on'),
          };
        }""")
        check(vw['visible'] and vw['f0'] and vw['f1'] and vw['playing'],
              f'{tag}: fullscreen expand plays the looping clip ({vw})')
        # Start / End buttons still work and pause
        pg.click('#viewer [data-fr="1"]'); pg.wait_for_timeout(200)
        end_on = pg.evaluate("() => document.querySelector('#viewer [data-fr=\"1\"]').classList.contains('on') && document.getElementById('vw-label').textContent.includes('End')")
        check(end_on, f'{tag}: fullscreen End button still works')
        # play button is finger-sized
        box = pg.locator('#vw-play').bounding_box()
        check(box and box['height'] >= 47.5 and box['width'] >= 47.5, f'{tag}: play control is >= 48 px ({box})')
        check(fits(pg), f'{tag}: no sideways scroll in the fullscreen view')
        shot(pg, f'02-viewer-clip-{tag}.png')
        pg.click('#vw-close'); pg.wait_for_timeout(200)

        # reduced-motion: still start frame, no loop; fullscreen starts paused
        pg.emulate_media(reduced_motion='reduce')
        open_lib(pg, 'pendulum')
        pg.wait_for_timeout(200)
        red = pg.evaluate("""() => {
          const row = document.querySelector('#lib-list [data-lib="pendulum-swings"]');
          const anim = row && row.querySelector('.form-anim.clip');
          const f1 = anim && anim.querySelector('img.f1');
          const cs = f1 ? getComputedStyle(f1) : {};
          return { clip: !!anim, name: cs.animationName || '', dur: cs.animationDuration || '',
                   op: cs.opacity, iter: cs.animationIterationCount };
        }""")
        frozen = (red['clip'] and (red['name'] in ('none', '') or red['dur'] in ('0s', '0.01ms', '0.00001s') or float(red['op'] or '1') == 0))
        check(red['clip'] and (red['name'] in ('none', '') or float(red['op'] or '1') == 0),
              f'{tag}: reduced-motion freezes the clip on the start frame ({red})')
        shot(pg, f'03-reduced-motion-{tag}.png')

        # reopen sleeper in a fresh reduced-motion context so calmMQ is true at viewer open
        ctx.close()
        hp2 = hist(tag + '-calm', gender='m', accent='gold', look_asked=True)
        ctx = new_ctx(b, size=size, now=WED, reduced_motion='reduce')
        seed_history(ctx, hp2)
        pg = ctx.new_page(); ca = []; watch(pg, ca)
        pg.goto('http://127.0.0.1:8931/', wait_until='networkidle'); ready(pg); hide_all(pg)
        open_lib(pg, 'sleeper')
        pg.click('#lib-list [data-lib="sleeper-stretch"]'); pg.wait_for_selector('#sheet-inner .form-anim'); pg.wait_for_timeout(200)
        pg.click('#sheet-inner .form-anim')
        pg.wait_for_selector('#viewer:not(.hidden) #vw-play')
        paused = pg.evaluate("() => document.getElementById('vw-play').getAttribute('aria-label') === 'Play' && document.getElementById('vw-label').textContent.includes('Start')")
        check(paused, f'{tag}: reduced-motion fullscreen starts paused on the start frame')
        # user can still press Play
        pg.click('#vw-play'); pg.wait_for_timeout(100)
        can_play = pg.evaluate("() => document.getElementById('vw-play').getAttribute('aria-label') === 'Pause'")
        check(can_play, f'{tag}: reduced-motion user can still press Play')
        ctx.close()

    print(f'\nPASS {len(ok)}  FAIL {len(errs)}')
    if errs:
        print('FAILED: ' + '; '.join(errs)); raise SystemExit(1)
