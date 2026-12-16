"""v3.3.5: record a PWA launch the way Android shows it, and measure it frame by frame.
Usage: python3 intro_record.py OUT.mp4 [URL] [--reduce] [--json OUT.json]
- Android UA, 360x780 @ dpr 3, 4x CPU throttle, display-mode: standalone emulated.
- Native splash simulated: manifest background_color + largest 'any' icon at 128dp, centred, app name near the bottom.
  Shown until the page's first non-empty paint, then fades out over 300 ms on top of the page (as Chrome does).
- Per frame: mean luminance, cyan-chevron (logo) bounding box width, splash/Home opacity from an in-page sampler."""
import sys, os, json, base64, io, shutil, subprocess, glob
from datetime import datetime
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__))
from llhelp import BASE, new_ctx, seed_history, make_history, utc_ms

UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
W, H, FPS = 360, 780, 50
args = [a for a in sys.argv[1:] if not a.startswith('--') and not a.endswith('.json')]
BROWSER = '--browser' in sys.argv  # default: installed-app (standalone) launch
OUT = args[0]; URL = args[1] if len(args) > 1 else BASE
REDUCE = '--reduce' in sys.argv
JOUT = sys.argv[sys.argv.index('--json') + 1] if '--json' in sys.argv else OUT.replace('.mp4', '.json')
APP = os.path.join(os.path.dirname(__file__), '..', 'app')
man = json.load(open(os.path.join(APP, 'manifest.webmanifest')))
BG = man['background_color']
icons = [i for i in man['icons'] if 'any' in (i.get('purpose') or 'any')]
icon = max(icons, key=lambda i: int(i['sizes'].split('x')[0]))['src']
ICON_B64 = base64.b64encode(open(os.path.join(APP, icon), 'rb').read()).decode()
NATIVE_HTML = f"""<html><body style="margin:0;background:{BG};width:{W}px;height:{H}px;overflow:hidden;font-family:Roboto,system-ui,sans-serif">
<img src="data:image/png;base64,{ICON_B64}" style="position:absolute;left:{(W-128)//2}px;top:{(H-128)//2}px;width:128px;height:128px">
<div style="position:absolute;left:0;right:0;bottom:56px;text-align:center;color:#fff;font-size:20px">{man['name']}</div></body></html>"""

STANDALONE = """(function(){var m=window.matchMedia&&window.matchMedia.bind(window);window.matchMedia=function(q){var r=m(q);if(/display-mode:\\s*standalone/.test(q))return{matches:true,media:q,onchange:null,addListener:function(){},removeListener:function(){},addEventListener:function(){},removeEventListener:function(){},dispatchEvent:function(){return false}};return r;};})();"""
SAMP = """window.__S=[];(function(){var t0=performance.now();function tick(){var s=document.getElementById('splash'),h=document.getElementById('view-home');
var lg=s&&s.querySelector('.sp-logo');var r=lg?lg.getBoundingClientRect():null;
window.__S.push({t:Math.round(performance.timeOrigin+performance.now()),sp:s?+getComputedStyle(s).opacity:-1,home:h?+getComputedStyle(h).opacity:-1,
bg:getComputedStyle(document.body||document.documentElement).backgroundColor,logoW:r?Math.round(r.width):0});
if(performance.now()-t0<4500)requestAnimationFrame(tick);}requestAnimationFrame(tick);})();"""

def lum(im):
    g = im.convert('L').resize((90, 195)); px = list(g.getdata()); return sum(px) / len(px)
def chevron_w(im):
    """width (CSS px) of cyan logo pixels in the central band: tracks the logo's on-screen size"""
    sm = im.convert('RGB').resize((W, H)); px = sm.load(); xs = []
    for y in range(H // 2 - 110, H // 2 + 40, 2):
        for x in range(40, W - 40, 2):
            r, g, b = px[x, y]
            if b > 150 and g > 120 and r < 110 and b - r > 90: xs.append(x)
    return (max(xs) - min(xs)) if len(xs) > 8 else 0

def main():
    path = '/tmp/intro-rec-hist.json'
    make_history(path, end=datetime(2026, 11, 17), weeks=1, extra_settings=dict(gender='m', look_asked=True, install_dismissed=True, onboarded=True))
    tmp = '/tmp/intro-rec'; shutil.rmtree(tmp, ignore_errors=True); os.makedirs(tmp)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
        nctx = b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=1)
        np_ = nctx.new_page(); np_.set_content(NATIVE_HTML); np_.wait_for_timeout(300)
        native = Image.open(io.BytesIO(np_.screenshot())).convert('RGB'); nctx.close()
        if BROWSER: native = Image.new('RGB', (W, H), tuple(int(BG[i:i + 2], 16) for i in (1, 3, 5)))  # a browser tab has no native splash
        native.save(os.path.join(tmp, 'native.png'))
        ctx = new_ctx(b, size=(W, H), now=utc_ms(datetime(2026, 11, 18, 18, 0)), scripts=(SAMP,) if BROWSER else (STANDALONE, SAMP), user_agent=UA, reduced_motion='reduce' if REDUCE else 'no-preference')
        seed_history(ctx, path)
        pg = ctx.new_page()
        cdp = ctx.new_cdp_session(pg)
        cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
        frames = []
        def on_frame(ev):
            frames.append((ev['metadata']['timestamp'], ev['data']))
            try: cdp.send('Page.screencastFrameAck', {'sessionId': ev['sessionId']})
            except Exception: pass
        cdp.on('Page.screencastFrame', on_frame)
        pg.goto('about:blank')
        cdp.send('Page.startScreencast', {'format': 'png', 'everyNthFrame': 1, 'maxWidth': W * 3, 'maxHeight': H * 3})
        import time; t_nav = time.time()
        pg.goto(URL, wait_until='commit')
        pg.wait_for_timeout(4200)
        S = pg.evaluate('window.__S || []')
        errs = pg.evaluate('window.__llErrors || []')
        ver = pg.evaluate('window.__liftlog && window.__liftlog.version')
        cdp.send('Page.stopScreencast'); b.close()
    # first non-empty paint = first frame that is not plain white/blank
    imgs = [(ts, Image.open(io.BytesIO(base64.b64decode(d))).convert('RGB').resize((W, H))) for ts, d in frames]
    imgs = [(ts, im) for ts, im in imgs if ts >= t_nav - 0.05]
    def blank(im): ex = im.getextrema(); return all(hi - lo < 6 for lo, hi in ex) and im.getpixel((5, 5))[0] > 200
    fp = next(i for i, (ts, im) in enumerate(imgs) if not blank(im))
    t0 = imgs[fp][0]
    # build a constant-rate timeline: 0.30 s native splash before first paint, then page frames with a 300 ms native fade on top
    lead = 0.30; total = lead + max(imgs[-1][0] - t0, (S[-1]['t'] / 1000 - t0) if S else 0)  # static scenes send few frames: run to the sampler's end
    out = os.path.join(tmp, 'f'); os.makedirs(out)
    rows = []; j = fp
    for k in range(int(total * FPS)):
        t = k / FPS - lead
        if t < 0: fr = native.copy(); pageop = 0
        else:
            while j + 1 < len(imgs) and imgs[j + 1][0] - t0 <= t: j += 1
            pf = imgs[j][1]
            a = max(0.0, 1 - t / 0.30)  # native splash fading out over the page
            fr = Image.blend(pf, native, a) if a > 0 else pf.copy()
        fr.save(os.path.join(out, '%04d.png' % k))
        # in-page sample nearest this time
        tt = t0 * 1000 + t * 1000
        s = min(S, key=lambda r: abs(r['t'] - tt)) if S and t >= 0 else None
        rows.append(dict(t=round(t, 3), lum=round(lum(fr), 2), chevW=chevron_w(fr), sp=s and s['sp'], home=s and s['home'], logoW=s and s['logoW']))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(FPS), '-i', os.path.join(out, '%04d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
                    '-movflags', '+faststart', '-crf', '20', '-vf', 'scale=360:780:flags=lanczos', OUT], check=True)
    shutil.copy(os.path.join(tmp, 'native.png'), OUT.replace('.mp4', '-native-frame.png'))
    json.dump(dict(rows=rows, samples=S, errors=errs, version=ver, first_paint_frame=fp, frames=len(imgs)), open(JOUT, 'w'))
    print('standalone', not BROWSER, 'version', ver, 'errors', errs, 'frames', len(imgs), 'out', OUT)

if __name__ == '__main__':
    main()
