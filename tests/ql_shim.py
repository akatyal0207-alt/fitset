"""v2.1.0 test shim for the pre-2.1 suites. Home became a launchpad and Quick log moved to its own screen (#log).
Old tests drive Quick log controls straight from Home; before any *action* on a Quick-log control that is hidden
on the launchpad, this opens the Quick log screen first (exactly what a user now does with one tap on "Quick log").
Visibility checks (is_visible / count) are NOT patched, so tests still see the real layout."""
import re
from playwright.sync_api import Page, Locator
JS = """(sel) => { const L = window.__liftlog; if (!L || !L.openQuickLog || !L.nav) return 'no';
  let el = null; try { el = document.querySelector(sel); } catch (e) { return 'no'; }
  const pad = document.querySelector('#view-home .logpad'); if (!el || !pad || !pad.contains(el) || pad.offsetParent) return 'no';
  const wo = document.getElementById('workout'); if (wo && !wo.classList.contains('hidden') && wo.innerHTML) return 'no';
  if (L.nav.view !== 'home') return 'wait';
  L.openQuickLog(); return 'open'; }"""
# v2.4.0: Quick log is a drawer over Home; app-bar controls (units, theme) sit behind it, so close it first like a user would
LP = re.compile(r'#(hero|start-workout|week-strip|dash|empty-workout|quick-anyway|nudge|backup-banner|unit-quick|theme-btn|focus)(?![\w-])|\[data-peek-plan\]')
JS_HOME = """() => { const L = window.__liftlog; if (!L || !L.nav || L.nav.view !== 'log') return false;
  const wo = document.getElementById('workout'); if (wo && !wo.classList.contains('hidden') && wo.innerHTML) return false; L.goHome(); return true; }"""
def _sel_ok(sel): return isinstance(sel, str) and not re.search(r'^(xpath|text|internal|nth)[=:]|:has-text|:text', sel.split(' >> ')[0])
def _css(sel): return sel.split(' >> ')[0].replace(':visible', '')
def _ensure(page, sel):
    if isinstance(sel, str) and LP.search(sel):
        try:
            if page.evaluate(JS_HOME):
                page.wait_for_function("window.__liftlog.nav.view === 'home' && !document.querySelector('#view-home.log-mode')", timeout=3000); page.wait_for_timeout(150)
        except Exception: pass
    if _sel_ok(sel):
        try:
            for _ in range(20):
                r = page.evaluate(JS, _css(sel))
                if r == 'no': break
                if r == 'open':   # wait for the Quick log screen, then re-check (a pending goHome() may still land)
                    try: page.wait_for_function("window.__liftlog.nav.view === 'log' && !!document.querySelector('#view-home .logpad').offsetParent", timeout=2000)
                    except Exception: pass
                    page.wait_for_timeout(150)
                else: page.wait_for_timeout(50)
        except Exception: pass
def _wrap_page(name):
    orig = getattr(Page, name)
    def f(self, selector, *a, **k): _ensure(self, selector); return orig(self, selector, *a, **k)
    setattr(Page, name, f)
for n in ('click', 'fill', 'press', 'type', 'check', 'inner_text', 'text_content', 'input_value', 'select_option', 'focus', 'tap', 'dblclick', 'dispatch_event', 'wait_for_selector', 'get_attribute', 'hover', 'inner_html'):
    if hasattr(Page, n): _wrap_page(n)
def _wrap_loc(name):
    orig = getattr(Locator, name)
    def f(self, *a, **k):
        sel = getattr(getattr(self, '_impl_obj', None), '_selector', '')
        _ensure(self.page, sel)
        return orig(self, *a, **k)
    setattr(Locator, name, f)
for n in ('click', 'fill', 'press', 'type', 'check', 'inner_text', 'text_content', 'input_value', 'select_option', 'focus', 'tap', 'dblclick', 'dispatch_event', 'scroll_into_view_if_needed', 'bounding_box', 'screenshot', 'wait_for', 'get_attribute', 'hover', 'inner_html', 'press_sequentially'):
    if hasattr(Locator, n): _wrap_loc(n)
