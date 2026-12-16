"""Lift Log v3.1.1: new app icon / PWA install. Manifest + icon sizes + apple tags + service worker
precache, Settings "Add to Home Screen", Home install card (dismissible), how-to sheet, no overflow,
storage keys unchanged. Serve app/ on :8931 first."""
import json, os, urllib.request
from datetime import datetime
from pathlib import Path
from PIL import Image
from io import BytesIO
from llhelp import *
from playwright.sync_api import sync_playwright

EXP = os.environ.get('LL_EXPECT', '3.1.1')
WED = utc_ms(datetime(2026, 11, 18, 18, 0))
SH = SHOTS + 'v311/'; os.makedirs(SH, exist_ok=True)
APP = Path('/workspace/gym-app/app')
SMALL = (360, 780)
ICONS = {
    'icon-16.png': (16, 16), 'icon-32.png': (32, 32), 'icon-48.png': (48, 48), 'icon-96.png': (96, 96),
    'icon-192.png': (192, 192), 'icon-512.png': (512, 512),
    'icon-maskable-192.png': (192, 192), 'icon-maskable-512.png': (512, 512),
    'apple-touch-icon.png': (180, 180), 'apple-touch-icon-167.png': (167, 167),
    'apple-touch-icon-152.png': (152, 152), 'apple-touch-icon-120.png': (120, 120),
}

def hist(name, **st):
    path = f'/tmp/v311-{name}.json'
    make_history(path, end=datetime(2026, 11, 17), weeks=3, extra_settings=st)
    return path

def tab(pg, t):
    pg.click(f'.tabs [data-tab="{t}"]'); pg.wait_for_timeout(260)

def shot(pg, name, full=False):
    hide_toast(pg); pg.wait_for_timeout(200); pg.screenshot(path=SH + name, full_page=full)

def app_bytes():
    total = 0
    for root, dirs, files in os.walk(APP):
        dirs[:] = [d for d in dirs if d not in ('.git',)]
        for f in files:
            total += os.path.getsize(os.path.join(root, f))
    return total

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')

    # ===== 1. Manifest, icons, apple tags, service worker, size =====
    m = json.loads(urllib.request.urlopen(BASE + 'manifest.webmanifest').read())
    check(m.get('name') == 'FitSet' and m.get('short_name') == 'FitSet', f'manifest name/short_name: {m.get("name")!r} / {m.get("short_name")!r}')
    check(m.get('display') == 'standalone' and m.get('start_url') in ('./', '/', './index.html') and m.get('scope') in ('./', '/'), f'display/start/scope: {m.get("display")} {m.get("start_url")} {m.get("scope")}')
    check(m.get('theme_color') and m.get('background_color'), f'theme/background colors: {m.get("theme_color")} {m.get("background_color")}')
    srcs = {i['src']: i.get('purpose') for i in m['icons']}
    check(srcs.get('icons/icon-192.png') == 'any' and srcs.get('icons/icon-512.png') == 'any', f'any icons: {srcs}')
    check(srcs.get('icons/icon-maskable-192.png') == 'maskable' and srcs.get('icons/icon-maskable-512.png') == 'maskable', f'maskable icons: {srcs}')
    for name, size in ICONS.items():
        raw = urllib.request.urlopen(BASE + 'icons/' + name).read()
        im = Image.open(BytesIO(raw))
        check(im.size == size, f'{name} is {im.size}, expected {size}')
        if 'maskable' in name or name.startswith('apple-touch'):
            check(im.mode in ('RGB', 'RGBA') and (im.mode == 'RGB' or im.getextrema()[-1][0] == 255), f'{name} is opaque ({im.mode})')
    ico = urllib.request.urlopen(BASE + 'icons/favicon.ico').read()
    check(len(ico) > 100 and Image.open(BytesIO(ico)).format == 'ICO', 'favicon.ico is a valid ICO')
    same = open(APP / 'icons/icon-512.png', 'rb').read() == open('/workspace/gym-app/logo/fitset/icon-512.png', 'rb').read()
    check(same, 'app icon-512 matches the FitSet logo master')
    sw = open(APP / 'sw.js').read()
    check(f"const VERSION = 'liftlog-v{EXP}'" in sw, f'service worker cache name is liftlog-v{EXP}')
    for f in ['icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-192.png', 'icons/icon-maskable-512.png',
              'icons/apple-touch-icon.png', 'icons/favicon.ico', 'icons/icon-32.png', 'icons/shortcut-start.png']:
        check(f"'{f}'" in sw, f'service worker precaches {f}')
    check(f"const VERSION = 'liftlog-v{EXP}'" in sw and "const VERSION = 'liftlog-v3.1.0'" not in sw and "const VERSION = 'liftlog-v1.0.3'" not in sw, 'old cache names are not the current VERSION')
    size = app_bytes()
    check(size < 22 * 1048576, f'app size {size/1048576:.2f} MiB is under 22 MiB')
    print(f'app size: {size/1048576:.2f} MiB')

    ctx, pg, ca = open_page(b, COVER, WED, hist('meta', gender='m', accent='navy', look_asked=True))
    check(pg.evaluate('window.__liftlog.version') == EXP, f'app version is {EXP}')
    tags = pg.evaluate("""() => ({
      capable: document.querySelector('meta[name=apple-mobile-web-app-capable]')?.content,
      title: document.querySelector('meta[name=apple-mobile-web-app-title]')?.content,
      manifest: document.querySelector('link[rel=manifest]')?.href,
      apple: [...document.querySelectorAll('link[rel=apple-touch-icon]')].map(l => l.getAttribute('href')),
      favicon: [...document.querySelectorAll('link[rel~=icon]')].map(l => l.getAttribute('href')),
      catcher: typeof window.__llInstall === 'object'
    })""")
    check(tags['capable'] == 'yes' and tags['title'] == 'FitSet', f'apple-mobile-web-app tags: {tags}')
    check('icons/apple-touch-icon.png' in tags['apple'] and 'icons/favicon.ico' in tags['favicon'], f'icon links: {tags}')
    check(tags['catcher'] is True, 'early beforeinstallprompt catcher is present')
    check(pg.evaluate("(() => { const i = document.querySelector('.brand-ic.logo img'); return i && i.complete && i.naturalWidth > 0; })()"), 'logo shows in the app bar')
    keys = pg.evaluate("Object.keys(localStorage)")
    check('liftlog.v1' in keys, f'existing storage key liftlog.v1 is still used: {keys}')
    check(not ca, f'no console errors (meta): {ca[:3]}')
    ctx.close()

    # ===== 2. Home install card + Settings row + how-to sheet, 360 and cover =====
    for size, tag in ((SMALL, '360'), (COVER, 'cover')):
        ctx, pg, ca = open_page(b, size, WED, hist(tag, gender='f', accent='rose', look_asked=True))
        card = pg.locator('#install-card')
        check(card.is_visible(), f'{tag}: Home install card is visible after onboarding')
        check('Add FitSet to your Home Screen' in card.inner_text(), f'{tag}: install card copy')
        add = card.locator('[data-install=add]')
        later = card.locator('[data-install=later]')
        check(add.count() == 1 and later.count() == 1, f'{tag}: Add and Not now buttons')
        for sel, label in (('[data-install=add]', 'Add'), ('[data-install=later]', 'Not now')):
            bb = card.locator(sel).bounding_box()
            check(bb and bb['height'] >= 47.5, f'{tag}: {label} button is at least 48px ({(bb or {}).get("height")})')
        overflow = pg.evaluate("document.scrollingElement.scrollWidth <= innerWidth + 1")
        check(overflow, f'{tag}: no horizontal overflow with install card')
        # Start CTA still at the top, unmissable
        cta = pg.locator('.hero .primary, #hero .primary, [data-start], .cta-start').first
        # hero contains the start button; fall back to text
        if pg.locator('#hero').count():
            ht = pg.inner_text('#hero')
            check("Start today’s workout" in ht or "Start today's workout" in ht, f'{tag}: Start today’s workout still on Home')
        shot(pg, f'01-home-install-{tag}.png')
        # dismiss
        later.click(); pg.wait_for_timeout(250)
        check(not card.is_visible(), f'{tag}: Not now hides the Home install card')
        check(pg.evaluate("window.__liftlog.db.settings.install_dismissed === true"), f'{tag}: install_dismissed is saved')
        # Settings row still available
        tab(pg, 'settings')
        row = pg.locator('#install-row')
        check(row.is_visible() and 'Add to Home Screen' in row.inner_text(), f'{tag}: Settings has Add to Home Screen')
        btn = pg.locator('#install-btn')
        check(btn.is_visible() and btn.inner_text().strip() == 'Add', f'{tag}: Settings Add button')
        bb = btn.bounding_box()
        check(bb and bb['height'] >= 47.5, f'{tag}: Settings Add is at least 48px ({(bb or {}).get("height")})')
        shot(pg, f'02-settings-install-{tag}.png')
        btn.click(); pg.wait_for_timeout(350)
        sheet = pg.locator('#sheet:not(.hidden)')
        check(sheet.count() and 'Add to Home Screen' in pg.inner_text('#sheet-title'), f'{tag}: Add opens the how-to sheet')
        body = pg.inner_text('#sheet-inner')
        check('Home Screen' in body and ('Share' in body or 'Install app' in body or 'Add to Home screen' in body), f'{tag}: how-to explains the steps')
        check(pg.evaluate("(() => { const s = document.getElementById('sheet-inner'); return s.scrollWidth <= s.clientWidth + 1; })()"), f'{tag}: how-to sheet has no horizontal overflow')
        shot(pg, f'03-install-help-{tag}.png')
        pg.locator('#sheet-back').click(); pg.wait_for_timeout(250)
        check(pg.locator('#sheet.hidden').count() or not pg.locator('#sheet:not(.hidden)').is_visible(), f'{tag}: how-to sheet closes')
        check(not ca, f'{tag}: no console errors: {ca[:3]}')
        ctx.close()

    # ===== 3. Fresh onboard: card appears after setup, not during =====
    ctx, pg, ca = open_page(b, COVER, WED, None, fresh_onboard=True)
    # after onboard the card should appear (onboarded true, not dismissed)
    pg.wait_for_timeout(200)
    vis = pg.locator('#install-card').is_visible()
    check(vis, 'install card appears on Home after a fresh setup')
    shot(pg, '04-home-after-onboard.png')
    check(not ca, f'no console errors (onboard): {ca[:3]}')
    ctx.close(); b.close()

finish('e2e_v311')
