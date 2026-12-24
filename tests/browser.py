"""The tests that need a real browser: the page on a phone, the menu, the form typed in by hand, a stranger's script, and the weight of a page.

Usage: python3 tests/browser.py found|repaired widths|people|weight|pictures      (prints what it saw)
Needs Python with Playwright and its Chromium.
"""
import json, os, re, shutil, subprocess, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

HOME = Path(__file__).resolve().parents[1]
which, part = sys.argv[1], sys.argv[2]; name = Path(which).name
out = HOME / 'evidence/pictures'
work = HOME / 'sites/test' / f'browser-{part}-{name}'; mail = HOME / 'sites/test' / f'browser-{part}-{name}-mail'
for f in (work, mail):
    if f.exists(): shutil.rmtree(f)
subprocess.run(['cp', '-cR' if sys.platform == 'darwin' else '-R', str(HOME / 'sites' / which), str(work)], check=True); mail.mkdir(parents=True); out.mkdir(parents=True, exist_ok=True)
server = subprocess.Popen(['node', 'run/serve.mjs', str(work)], cwd=HOME, stdout=subprocess.PIPE, text=True, env={**os.environ, 'MAIL_DIR': str(mail)})
url = server.stdout.readline().split()[0]
PAGES = {'front': '/', 'shop': '/shop/', 'category': '/kind/mugs/', 'item': '/item/round-vase/', 'contact': '/contact/'}
PHONE = dict(viewport={'width': 375, 'height': 812}, device_scale_factor=3, is_mobile=True, has_touch=True)
R = {'outside': [], 'scriptErrors': []}
letters = lambda: len(list(mail.glob('*.txt')))


def arrived(before, wanted):
    """How many mails came in. Waits up to four seconds for them, so a busy computer isn't taken for a lost mail."""
    until = time.time() + 4
    while time.time() < until and letters() - before < wanted: time.sleep(.05)
    return letters() - before


def person(browser, **how):
    c = browser.new_context(**how)
    def gate(route):
        if route.request.url.startswith((url, 'data:')): return route.continue_()
        R['outside'].append(route.request.url); route.abort()
    c.route('**/*', gate); p = c.new_page()
    p.on('pageerror', lambda e: R['scriptErrors'].append(str(e).split('\n')[0]))
    return p


def pictures_ready(p):
    p.evaluate("""() => Promise.race([new Promise(r => setTimeout(r, 8000)), Promise.all([...document.images].filter(i => { const b = i.getBoundingClientRect(); return b.top < innerHeight && b.bottom > 0 })
        .map(i => i.complete ? i.decode().catch(() => 0) : new Promise(r => { i.onload = i.onerror = r })))])""")


def write(p, who, address, text):
    fields = p.locator('.contact-form input:visible'); fields.nth(0).fill(who); fields.nth(1).fill(address)
    p.locator('.contact-form textarea').fill(text); p.get_by_role('button', name='Send').click()
    p.locator('.contact-answer').first.wait_for(state='visible'); return p.locator('.contact-answer').first.inner_text()


def widths(b):
    """Every page at five widths: how wide is the page, and what is cut off?"""
    R['widths'] = {}
    for width in (320, 375, 768, 1024, 1280):
        p = person(b, viewport={'width': width, 'height': 812}, is_mobile=width < 800, has_touch=width < 800)
        for page, where in PAGES.items():
            p.goto(url + where, wait_until='domcontentloaded')
            R['widths'].setdefault(page, {})[width] = p.evaluate('document.documentElement.scrollWidth')
        p.context.close()
    p = person(b, **PHONE)
    p.goto(url + '/shop/'); pictures_ready(p)
    R['cardsInView'] = p.evaluate("""() => { const c = [...document.querySelectorAll('.card')].map(x => x.getBoundingClientRect()); return { all: c.length, insideTheScreen: c.filter(r => r.left >= 0 && r.right <= 375).length } }""")
    R['picturesInView'] = p.evaluate("""() => { const i = [...document.images].filter(x => { const r = x.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0 && r.left < 375 }); return { all: i.length, shown: i.filter(x => x.complete && x.naturalWidth > 0).length } }""")
    R['picturesWithoutText'] = p.evaluate("[...document.images].filter(i => !i.alt).length")


def people(b):
    # The menu on a phone: can somebody get from the front page to the contact form by tapping?
    p = person(b, **PHONE); p.goto(url + '/')
    box = p.locator('.menu-button').bounding_box()
    menu = {'buttonFrom': round(box['x']), 'buttonTo': round(box['x'] + box['width']), 'screen': 375, 'buttonHeight': round(box['height'])}
    if box['x'] + box['width'] <= 375: p.locator('.menu-button').tap()
    else: p.evaluate("document.querySelector('.menu-button').click()")   # even if somebody scrolls sideways to it
    link = p.locator('.site-menu a', has_text='Contact')
    menu['opens'] = link.is_visible(); menu['reachesContact'] = False
    menu['buttonMovedBy'] = round(p.locator('.menu-button').bounding_box()['y'] - box['y'])
    if menu['opens']:
        menu['smallestTarget'] = min(round(x.bounding_box()['height']) for x in p.locator('.site-menu a').all())
        link.tap(); p.wait_for_url('**/contact/'); menu['reachesContact'] = True
    R['menu'] = menu
    # The form, typed in by a visitor on that phone, and by the owner who tests it while signed in.
    p.goto(url + '/contact/'); said = []
    for i in range(3):
        said.append(write(p, 'Maya Hart', 'maya@example.net', f'Question {i + 1}: do you make sets?')); p.goto(url + '/contact/')
    R['form'] = {'sent': 3, 'said': sorted(set(said)), 'arrived': arrived(0, 3)}
    o = person(b, viewport={'width': 1280, 'height': 900})
    o.goto(url + '/wp-login.php')
    o.wait_for_function("document.activeElement.id === 'user_login'")   # the page puts the cursor there after 0.2 s; whoever types faster writes the password into the name
    o.fill('#user_login', 'owner'); o.fill('#user_pass', 'demo-pass-1'); o.click('#wp-submit')
    try: o.wait_for_url('**/wp-admin/**', timeout=15000)
    except Exception: sys.exit(f'The owner could not sign in. Address: {o.url} Page: {o.evaluate("document.readyState")} {o.inner_text("body")[:600]!r}')
    before = letters(); o.goto(url + '/contact/'); said = write(o, 'Owner', 'owner@example.com', 'Just testing.')
    R['ownerTesting'] = {'sent': 1, 'said': said, 'arrived': arrived(before, 1)}
    # Without JavaScript.
    n = person(b, java_script_enabled=False, viewport={'width': 375, 'height': 812}); n.goto(url + '/contact/'); before = letters()
    f = n.locator('.contact-form input:visible'); f.nth(0).fill('Sam Roe'); f.nth(1).fill('sam@example.net'); n.locator('.contact-form textarea').fill('Sent without JavaScript.')
    n.get_by_role('button', name='Send').click(); n.wait_for_load_state()
    R['withoutJavaScript'] = {'arrived': arrived(before, 1), 'menuThere': n.locator('.site-menu a', has_text='Contact').is_visible()}
    # A stranger's script: does it run in the browser of the next visitor?
    s = person(b); s.request.post(url + '/wp-admin/admin-post.php', form={'action': 'demo_notice_save', 'demo_notice_text': "<script>window.stranger = document.title</script>Everything half price"})
    v = person(b, **PHONE); v.goto(url + '/shop/', wait_until='domcontentloaded')
    R['stranger'] = {'newsNow': v.locator('.notice-bar').inner_text(), 'scriptRan': v.evaluate('typeof window.stranger') != 'undefined'}


def weight(b):
    """The shop page on a phone with an empty memory, over a connection of 10 Mbit/s with 100 ms delay (made slow by the browser). Three tries at once, each with its own connection.
    The server has answered two visitors before, so its own start isn't counted, for neither version."""
    tries = []
    for _ in range(2): b.new_context().request.get(url + '/shop/')
    for _ in range(3):
        p = b.new_context(**PHONE).new_page(); c = p.context.new_cdp_session(p); got = {'bytes': 0, 'files': 0}
        c.send('Network.enable'); c.send('Network.emulateNetworkConditions', {'offline': False, 'latency': 100, 'downloadThroughput': 10e6 / 8, 'uploadThroughput': 5e6 / 8})
        c.on('Network.loadingFinished', lambda e, got=got: got.update(bytes=got['bytes'] + e['encodedDataLength'], files=got['files'] + 1))
        tries.append((p, got))
    for p, _ in tries: p.goto(url + '/shop/', wait_until='commit')
    seen = []
    for p, got in tries:
        p.wait_for_load_state('load', timeout=60000); pictures_ready(p); p.wait_for_timeout(300)
        ms = p.evaluate("""() => { const v = [...document.images].filter(x => { const r = x.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0 && r.left < innerWidth }).map(x => x.currentSrc);
            return Math.max(...performance.getEntriesByType('resource').filter(e => v.includes(e.name)).map(e => e.responseEnd)) }""")
        seen.append({'msUntilThePicturesInViewAreThere': round(ms), 'bytes': got['bytes'], 'files': got['files']})
    p, got = tries[0]; h = p.evaluate('document.documentElement.scrollHeight')
    for y in range(0, h, 400): p.evaluate(f'scrollTo(0, {y})'); p.wait_for_timeout(60)
    p.wait_for_function("[...document.images].every(i => i.complete)", timeout=60000); p.wait_for_timeout(200)
    seen.sort(key=lambda s: s['msUntilThePicturesInViewAreThere'])
    R['weight'] = {'middle': seen[1], 'all': seen, 'scrolledToTheEnd': dict(got)}


def pictures(b):
    out.mkdir(parents=True, exist_ok=True)
    for page, where in PAGES.items():
        q = person(b, **PHONE); q.goto(url + where); pictures_ready(q); q.screenshot(path=out / f'{name}-phone-{page}.png')
        d = person(b, viewport={'width': 1280, 'height': 900}); d.goto(url + where)
        d.evaluate("""() => Promise.all([...document.images].map(i => { i.loading = 'eager'; i.decoding = 'sync'; return i.complete && i.naturalWidth ? i.decode() : new Promise(r => { i.onload = () => i.decode().then(r, r); i.onerror = r }) }))"""); d.wait_for_timeout(100)
        d.screenshot(path=out / f'{name}-computer-{page}.png', full_page=True)
    m = person(b, **PHONE); m.goto(url + '/'); pictures_ready(m); m.evaluate("document.querySelector('.menu-button').click()"); m.screenshot(path=out / f'{name}-phone-menu.png')
    R['pictures'] = sorted(f.name for f in out.glob(f'{name}-*.png'))


try:
    with sync_playwright() as play:
        b = play.chromium.launch(); {'widths': widths, 'people': people, 'weight': weight, 'pictures': pictures}[part](b); b.close()
    R['outside'] = sorted(set(re.sub(r'\?.*', '', u) for u in R['outside'])); R['scriptErrors'] = sorted(set(R['scriptErrors']))
    print(json.dumps(R, indent=1))
finally: server.kill()
