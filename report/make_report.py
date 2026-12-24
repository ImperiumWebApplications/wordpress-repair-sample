"""Builds the sample report, the two portfolio pictures and the upload folders. Every number comes from the saved test runs.

Usage: python3 report/make_report.py      (after: node tests/run.mjs, node tests/control.mjs)
"""
import base64, html, io, json, re, shutil
from datetime import datetime
from pathlib import Path
import fitz
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent; EV = HERE.parent / 'evidence'
E = {f.stem: json.loads(f.read_text(encoding='utf-8')) for f in (EV / 'parts').glob('*.json')}
C = json.loads((EV / 'control.json').read_text(encoding='utf-8'))['faults']
REPAIR = json.loads((EV / 'repair.json').read_text(encoding='utf-8'))
f_, r_ = (lambda k: E[f'{k}-found']), (lambda k: E[f'{k}-repaired'])
step = lambda part, what: next(s['got'] for s in E[part]['steps'] if s['what'] == what)
done = lambda what: next(s['got'] for s in REPAIR['steps'] if s['what'] == what)

# ---- stop when the tests saw something else than the text says
assert f_('everyday')['done'] == r_('everyday')['done'] == 10 and f_('everyday')['of'] == 10
assert not [k for k in E if E[k].get('phpErrors') and not k.startswith('halfItem-found')]
W, W2 = f_('widths'), r_('widths')
assert all(v == (1180 if int(w) < 1200 else 1280) for p in W['widths'].values() for w, v in p.items()) and all(v == int(w) for p in W2['widths'].values() for w, v in p.items())
assert W['cardsInView'] == {'all': 12, 'insideTheScreen': 3} and W2['cardsInView'] == {'all': 12, 'insideTheScreen': 12} and W2['picturesInView']['all'] == W2['picturesInView']['shown']
P, P2 = f_('people'), r_('people')
assert P['menu']['buttonFrom'] > 375 and not P['menu']['opens'] and P2['menu']['opens'] and P2['menu']['reachesContact'] and P2['menu']['smallestTarget'] >= 44 and P2['menu']['buttonMovedBy'] == 0 and P['scriptErrors'] == ['$ is not a function'] and not P2['scriptErrors']
assert P['form']['arrived'] == 0 and P2['form']['arrived'] == P2['form']['sent'] == 3 and P['ownerTesting']['arrived'] == 1 and P2['withoutJavaScript'] == {'arrived': 1, 'menuThere': True}
assert P['stranger']['scriptRan'] and P['stranger']['newsNow'] == 'Everything half price' and not P2['stranger']['scriptRan']
K, K2, M = f_('contact'), r_('contact'), r_('messages')
assert K['visitor']['arrived'] == 0 and K['visitor']['answer'] == {'status': 400, 'says': '0'} and K['ownerTesting']['arrived'] == 1 and K2['visitor']['arrived'] == K2['visitor']['kept'] == 10
assert K2['mailBroken']['kept'] and K2['mailBroken']['ownerIsTold'] and K2['mailBroken']['arrived'] == 0 and K2['addedReceivers']['withMoreReceivers'] == 0
assert M['flood'] == {'sent': 25, 'mails': 20, 'kept': 25} and M['strangersReading']['saw'] == 0 and M['strangersReading']['ownerSees'] and M['tidy']['after91days'] == 'deleted' and M['tidy']['after89days'] == 'still there' and M['tidy']['planned']
S, S2 = f_('stranger'), r_('stranger')
assert S['ways']['admin-post.php']['scriptInThePage'] and S['ways']['admin-ajax.php']['scriptInThePage'] and S['ownerTrickedByAnotherSite']['changed'] and S['scriptAlreadyStored']['runs']
assert not any(w['changed'] for w in S2['ways'].values()) and S2['ownerTrickedByAnotherSite'] == {'status': 403, 'changed': False} and not S2['scriptAlreadyStored']['runs']
B, B2 = f_('backup')['found'], r_('backup')
assert B == {'files': [], 'jobs': []} and B2['differences'] == [] and B2['comparedWithTheSiteBeforeTheLoss']['filesThatDiffer'] == 0 and B2['comparedWithTheSiteBeforeTheLoss']['tablesThatDiffer'] == [] and B2['photosAfterwards'] == {'inTheShop': 12, 'there': 12}
assert B2['everydayAfterwards']['done'] == 10 and B2['messageIsBack'] and B2['insideThePublicFolder'] == 'refused' and all(B2['comparisonNotices']) and B2['restored']['ms'] < 5000 and B2['nights']['kept'] == 11
N = r_('commands')
assert N['backup']['files'] == B2['made']['files'] and N['backup']['left'] == 11 and N['backup']['notesStay'] and N['backup']['holds'] == ['database.sqlite', 'files.zip', 'list.json'] and N['backup']['oldestInDays'] < 35
assert 'the same rows and the same files' in N['restore'] and N['restoreOnePlugin'].startswith('1 file(s)') and N['frontPage'] == 200
V, V2 = f_('weight')['weight'], r_('weight')['weight']; D, D2 = f_('database'), r_('database'); T = E['speed']
H, H2 = f_('halfItem'), r_('halfItem')
assert H['errors'] == 3 and H['emptyPictures'] == 2 and H2['errors'] == 0 and H2['emptyPictures'] == 0 and W['picturesWithoutText'] == 12 and W2['picturesWithoutText'] == 0
assert step('update', 'Copy built from that backup') == {'differences': 0} and step('update', 'The hole on the copy before the update') == 'open'
assert step('update', 'The hole on the copy after the update') == step('update', 'The hole on the live site after the update') == 'closed'
assert step('update', 'Everyday tasks on the copy')['done'] == step('update', 'Everyday tasks on the live site')['done'] == step('wayback', 'Everyday tasks after the way back')['done'] == 10
assert step('wayback', 'What visitors see') == {'status': 500, 'says': 'There has been a critical error on this website.'} and step('wayback', 'What visitors see now')['status'] == 200 and step('wayback', 'A message written after the backup') == 'still there'
assert all(c['found'] and c['quietOnTheRepairedShop'] for c in C) and not [e for k in E for e in E[k].get('outside', []) if 'gravatar' not in e]
left = done('Leftovers of the removed slider'); gone = done('Unused plugins and themes')
assert left['usedBy'] == [] and left['rows'] == left['deleted'] and len(gone['plugins']) == 2 and len(gone['themes']) == 3
mb = lambda b: f'{b / 1e6:.1f} MB'; secs, secs2 = V['middle']['msUntilThePicturesInViewAreThere'] / 1000, max(t['msUntilThePicturesInViewAreThere'] for t in V2['all']) / 1000
assert secs2 < 1, secs2   # the text says: under a second

# ---- did anything move on a computer? The same five pages before and after, point by point
moved = {}
for page in ('front', 'shop', 'category', 'item', 'contact'):
    a, b = (Image.open(EV / 'pictures' / f'{w}-computer-{page}.png').convert('RGB') for w in ('found', 'repaired'))
    assert a.size == b.size, (page, a.size, b.size)
    moved[page] = 100 * ImageChops.difference(a, b).convert('L').point(lambda v: 255 if v > 24 else 0).histogram()[255] / (a.width * a.height)
print('points that differ on a computer, in percent:', {k: round(v, 3) for k, v in moved.items()})
assert max(moved.values()) < .1

e = lambda t: re.sub(r'`([^`]+)`', r'<code>\1</code>', re.sub(r'"([^"]*)"', r'“\1”', html.escape(str(t).replace("'", '’'), quote=False)))
uri = lambda im, w: (lambda o: (im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save(o, 'PNG'), 'data:image/png;base64,' + base64.b64encode(o.getvalue()).decode())[1])(io.BytesIO())
phone = lambda name, w=600, tall=2436: uri(Image.open(EV / 'pictures' / f'{name}.png').convert('RGB').crop((0, 0, 1125, tall)), w)
SEV = {'critical': 'Critical', 'high': 'High', 'medium': 'Medium'}
WHEN = datetime.fromisoformat(REPAIR['on'])

F = [
 dict(sev='critical', title='An old plugin lets strangers put their own code on every page', before='Any stranger can', after='Refused',
  where='Plugin "Demo Notice Bar", version 1.2',
  why="Anybody can change the line of news above every page, without an account. What they write runs as code in every visitor's browser, and in the owner's too. With the owner's rights it could take over the site.",
  steps=['Sign out.', 'Send the form below to the site.', 'Open the shop on a phone.'],
  proof='POST /wp-admin/admin-post.php      (signed out)\n  demo_notice_text = <script>…</script>Everything half price\n\nThe next visitor read "Everything half price", and the script ran.',
  fix='The update to version 1.3. It checks that the sender is the owner and that the form comes from the site\'s own settings page, and it prints the line as plain text.',
  now='A stranger was refused on all three ways I tried, and so was a trick through another website. Code that was stored before the update no longer runs.'),
 dict(sev='high', title='The contact form says thank you and loses the message', before='0 of 10 arrive', after='10 of 10 arrive',
  where='Plugin "Demo Contact", version 1.0',
  why="The part that sends the mail only listens to people who are signed in. Everybody else gets an error, and the page hides it behind a thank you. The owner never noticed: when the owner tests the form, the owner is signed in, and the message arrives.",
  steps=['Sign out and send a message. The page says "Thank you!".', "Look at the answer in the browser's network view: 400, an error.", 'Sign in and send it again. Now it arrives.'],
  fix='The form now works for everybody, also without JavaScript. Each message is saved in the dashboard first and mailed second. The mail comes from the shop\'s own address, and Reply goes to the visitor.',
  now=f"All 10 arrived. With the mail program switched off, the message was kept and the dashboard told the owner. {M['flood']['sent']} messages in a row made {M['flood']['mails']} mails, and all {M['flood']['kept']} were kept. Messages are deleted after 90 days."),
 dict(sev='high', title='There is no backup', before='None', after='Nightly, tested',
  where='The whole site',
  why='One bad update, one stolen password or one broken disk, and the shop can be gone for good: items, prices, photos and texts. I found no backup file, no backup plugin and no planned job. On a real site I also ask the host, because many keep copies of their own.',
  fix='A backup every night of the database, photos, theme, plugins and settings, kept outside the public folder. The newest seven stay, and four older ones, one per week.',
  now=f"I deleted the whole shop and brought it back into an empty WordPress. All {B2['comparedWithTheSiteBeforeTheLoss']['files']} files and all {B2['comparedWithTheSiteBeforeTheLoss']['tables']} tables were the same as before the loss, and the everyday tasks worked."),
 dict(sev='high', title="The shop doesn't fit on a phone, and the menu doesn't open", before='1180 pixels wide', after='Fits from 320 pixels',
  where='Theme, `style.css` and `menu.js`',
  why=f"Every page is 1180 pixels wide, and a phone shows about 375. Texts are cut off, {W['cardsInView']['insideTheScreen']} of {W['cardsInView']['all']} items are in full view, and the menu button lies outside the screen. Whoever finds it can't open the menu, because the script stops with an error: it uses `$` for jQuery, and WordPress switches that name off.",
  steps=['Open the shop on a phone, or make the browser window narrow.', 'Scroll sideways to the menu button and tap it. Nothing happens.', "Look at the browser's error list: `$ is not a function`."],
  fix='The columns now follow the width of the screen, and the menu has a small script of its own.',
  now=f"Five pages at five widths, from 320 to 1280 pixels: all of them fit. The menu leads from the front page to the contact form, and every entry is {P2['menu']['smallestTarget']} pixels high, enough for a thumb. On a computer the pages look the same as before."),
 dict(sev='medium', title=f"The shop page weighs {mb(V['middle']['bytes'])}", before=f"{secs:.0f} s to load", after='Under a second',
  where='Theme, `item-card.php`, and the table `wp_options`',
  why=f"On a phone connection of 10 Mbit/s, the first pictures are there after {secs:.0f} seconds. Each small picture is the original photo. The page also asks the database {D['queries']} times, and every visit reads {mb(left['bytes'])} that a slider left behind when it was removed.",
  fix="The theme now uses the smaller copies that WordPress had already made. The slider's leftovers are deleted, after a look whether anything still uses them. Prices and categories come from the database in one go.",
  now=f"{mb(V2['middle']['bytes'])}, and the first pictures are there in under a second on the same connection. {D2['queries']} questions to the database instead of {D['queries']}, and the server needs {T['repaired']['median']} ms for the page instead of {T['found']['median']}."),
]
SMALL = [
 ('An item without a category caused a database error, and one without a photo showed a broken picture.', 'Fixed'),
 (f"None of the {W['picturesWithoutText']} photos in the shop had a text for people who can't see them.", 'Fixed'),
 ('The mail used the address typed into the form as its sender. Many mailboxes refuse that.', 'Fixed'),
 ('Two plugins and three themes were installed but not used. They can have holes too.', 'Removed'),
]
backup, tasks = step('update', 'Backup of the live site'), list(r_('everyday')['tasks'])
UPDATE = [
 ('Backup of the live site', f"{backup['files']} files and {backup['tables']} tables"),
 ('A copy, built from that backup', 'The same, file by file and row by row. So the backup works.'),
 ('The update on the copy, 1.2 to 1.3', 'All ten everyday tasks work. The hole is closed.'),
 ('The same update on the live site', 'All ten everyday tasks work. The hole is closed.'),
 ('To practise the way back: a made-up version 1.4 that breaks the copy', 'The front page only says "There has been a critical error on this website."'),
 ('Only this plugin goes back to 1.3', 'All ten everyday tasks work again. A message that came in after the backup is still there.'),
]
CSS = (HERE / 'style.css').read_text(encoding='utf-8')
def finding(i, f):
    steps = f"<p><b>How to see it yourself.</b></p><ol>{''.join(f'<li>{e(s)}</li>' for s in f['steps'])}</ol>" if f.get('steps') else ''
    proof = f"<pre>{html.escape(f['proof'], quote=False)}</pre>" if f.get('proof') else ''
    return f'''<div class="finding"><div class="num {f['sev']}">{i}</div><div><div class="top"><h3>{e(f['title'])}</h3><span class="s {f['sev']}">{SEV[f['sev']]}</span></div>
  <p><b>Where.</b> {e(f['where'])}</p><p><b>Why it matters.</b> {e(f['why'])}</p>{steps}{proof}<p><b>The repair.</b> {e(f['fix'])}</p><p><b class="good">Tested afterwards.</b> {e(f['now'])}</p></div></div>'''
rows = ''.join(f'''<tr><td class="n">{i}</td><td>{e(f['title'])}</td><td class="s {f['sev']}">{SEV[f['sev']]}</td><td class="bad">{e(f['before'])}</td><td class="good">{e(f['after'])}</td></tr>''' for i, f in enumerate(F, 1))
DOC = f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><title>WordPress repair, sample report</title><style>{CSS}</style></head><body>
<section><h1>WordPress repair</h1><p class="sub">Sample report. Demo Pottery, a made-up shop on WordPress 7.2 and PHP 8.4. Repaired and tested on {WHEN:%-d %B %Y}.</p>
 <div class="verdict"><h2>Five problems found, repaired and tested again</h2><p>{e("On the owner's computer the shop looked fine. On a phone it was broken, visitors' messages were lost, and strangers could change every page. I made a backup before I touched anything. The look on a computer stayed the same.")}</p></div>
 <table><thead><tr><th></th><th>What was wrong, worst first</th><th>Severity</th><th>Before</th><th>After</th></tr></thead><tbody>{rows}</tbody></table>
 <p class="sub">{e('Critical means today, high this week, medium this month.')}</p>
 <p class="sub">{e('This is a demo, not client work. I built the shop with these faults in it, to show how I work.')}</p>
 <div class="phones"><div><p class="bad">On a phone, before</p><img src="{phone('found-phone-shop', tall=1600)}"></div><div><p class="good">On a phone, after</p><img src="{phone('repaired-phone-shop', tall=1600)}"></div></div></section>
<section class="new"><h2>The problems, one by one</h2>{''.join(finding(i, f) for i, f in enumerate(F, 1))}</section>
<section class="keep"><h2>Smaller things I noticed on the way</h2><table><tbody>{''.join(f'<tr><td>{e(a)}</td><td class="r good">{b}</td></tr>' for a, b in SMALL)}</tbody></table></section>
<section class="keep"><h2>The update, practised first</h2><p class="sub">{e('This is how the plugin from number 1 was updated. No step touched the live site before it had worked on the copy.')}</p>
 <table><thead><tr><th class="n"></th><th class="w">Step</th><th>What happened</th></tr></thead><tbody>{''.join(f'<tr><td class="n">{i}</td><td class="w">{e(a)}</td><td>{e(b)}</td></tr>' for i, (a, b) in enumerate(UPDATE, 1))}</tbody></table></section>
<section class="keep"><h2>Ten everyday tasks</h2><p class="sub">{e('They worked before the repair, after it, after the update and after the restore from the backup.')}</p><ol class="tasks">{''.join(f'<li>{e(t)}</li>' for t in tasks)}</ol></section>
<section class="keep"><h2>How it goes on your site</h2><ol style="margin-top:10px">{''.join(f'<li style="margin-bottom:5px">{e(t)}</li>' for t in [
  'You tell me what is wrong and which things must work. You make an account for me, so I never need your password.',
  'I make a backup and test whether it can be restored.', 'I repair a copy. You look at it on your own phone and computer.',
  'When you say yes, I repair the live site at a quiet hour and go through the everyday tasks again.', 'You get a report like this one, and you remove my account.'])}</ol></section>
<section class="keep"><h2>{e("What this demo doesn't show")}</h2><p style="margin-top:8px">{e("The shop ran only on my computer: no host, no domain, no heavy traffic, and a stand-in for the mail program that kept every message. I started the nightly backup by hand, because there was no host to do it. The database was SQLite, a single file. Hosts mostly use MySQL, where the backup works with another tool. There was no WooCommerce and no page builder such as Elementor. WordPress itself was up to date, so I practised the update with a plugin. That plugin and its hole are mine. On your site I'd compare every plugin with the public lists of known holes.")}</p></section>
<section class="keep"><h2>How it was made</h2><p style="margin-top:8px">{e(f"Everybody in this shop is made up, and the pictures are drawn by a program. I used AI coding tools to build the shop, to repair and test it, and to write this report. To check the tests themselves, I put {len(C)} faults back in, one at a time. The tests found all {len(C)}.")}</p></section></body></html>'''
(HERE / 'report.html').write_text(DOC, encoding='utf-8')

INK = ':root { --ink:#1c2825; --soft:#5a6a65; --line:#d5dcd8; --now:#a8330f; --leaf:#2f6b4f; --clay:#8f4423 } * { box-sizing:border-box; margin:0 } body { font-family:"Avenir Next",sans-serif; color:var(--ink); width:1600px; height:1200px; overflow:hidden; position:relative } h1 { font-family:Charter,Georgia,serif; font-weight:700; letter-spacing:-.015em }'
COVER = f'''<!doctype html><meta charset="utf-8"><style>{INK} body {{ background:var(--clay); color:#fff }} .words {{ position:absolute; left:96px; top:150px; width:600px }} .words h1 {{ font-size:100px; line-height:1.02 }}
 .words p {{ font-size:40px; line-height:1.35; margin-top:40px }} .tag {{ position:absolute; left:96px; bottom:96px; font-size:30px }} figure {{ position:absolute; top:150px; width:370px }} figure img {{ width:100%; display:block; border-radius:26px }} figcaption {{ font-size:32px; font-weight:600; margin-bottom:20px }}</style>
 <div class="words"><h1>Your WordPress site, repaired</h1><p>Found, fixed on a copy, tested, and only then put live.</p></div><p class="tag">Sample report on a demo shop</p>
 <figure style="left:738px"><figcaption>Before</figcaption><img src="{phone('found-phone-shop', 740)}"></figure><figure style="left:1146px"><figcaption>After</figcaption><img src="{phone('repaired-phone-shop', 740)}"></figure>'''
ROWS = [("Messages from visitors that arrive", '0 of 10', '10 of 10'), ('A stranger changes every page', 'Possible', 'Refused'), ('Width on a phone of 375 pixels', '1180', '375'),
        ('Weight of the shop page', mb(V['middle']['bytes']), mb(V2['middle']['bytes'])), ('After a total loss', 'All gone', 'All restored')]
RESULTS = f'''<!doctype html><meta charset="utf-8"><style>{INK} body {{ padding:96px }} h1 {{ font-size:84px }} table {{ width:100%; border-collapse:collapse; margin-top:64px }} th {{ font-size:30px; font-weight:600; color:var(--soft); text-align:left; padding-bottom:18px; border-bottom:2px solid var(--ink) }}
 td {{ font-size:38px; padding:34px 0; border-bottom:1.5px solid var(--line) }} .r {{ text-align:right; padding-left:30px; white-space:nowrap }} .bad {{ color:var(--now); font-weight:600 }} .good {{ color:var(--leaf); font-weight:600 }} p {{ font-size:30px; color:var(--soft); margin-top:40px }}</style>
 <h1>Same shop, before and after</h1><table><tr><th>What I tested</th><th class="r">Before</th><th class="r">After</th></tr>{''.join(f'<tr><td>{e(a)}</td><td class="r bad">{b}</td><td class="r good">{c}</td></tr>' for a, b, c in ROWS)}</table><p>From a sample repair of a made-up WordPress shop on my own computer.</p>'''
foot = '''<div style="width:100%;margin:0 17mm;font:8.5px 'Avenir Next',sans-serif;color:#5a6a65;display:flex;justify-content:space-between"><span>WordPress repair, sample report on a made-up shop</span><span><span class="pageNumber"></span> of <span class="totalPages"></span></span></div>'''
with sync_playwright() as p:
    b = p.chromium.launch(); page = b.new_page(); page.goto((HERE / 'report.html').as_uri())
    page.pdf(path=str(HERE / 'report.pdf'), prefer_css_page_size=True, print_background=True, display_header_footer=True, header_template='<span></span>', footer_template=foot)
    pics = b.new_page(viewport={'width': 1600, 'height': 1200})
    for name, doc in (('1-cover', COVER), ('2-before-after', RESULTS)):
        pics.set_content(doc); pics.wait_for_timeout(200); pics.screenshot(path=str(HERE / f'{name}.png')); print(name, 'content is', pics.evaluate('[document.body.scrollWidth, document.body.scrollHeight]'))
    b.close()
up, fr = HERE.parent / 'upload-to-upwork', HERE.parent / 'upload-to-freelancer'
for d in (up, fr):
    d.mkdir(exist_ok=True)
    for name in ('1-cover', '2-before-after'): shutil.copy(HERE / f'{name}.png', d)
with fitz.open(HERE / 'report.pdf') as doc:
    print('report:', doc.page_count, 'pages'); doc.set_metadata({'title': 'WordPress repair, sample report'}); doc.save(str(up / 'wordpress-repair-sample.pdf'), garbage=3, deflate=True)
shutil.copy(up / 'wordpress-repair-sample.pdf', HERE)
