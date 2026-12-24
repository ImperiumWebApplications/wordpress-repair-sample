// The tests without a browser. Each part works on its own copy of a site, so all of them can run at the same time.
//   node tests/parts.mjs everyday|contact|messages|stranger|database|halfItem|backup|commands found|repaired      node tests/parts.mjs update|wayback|speed
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { HOME, clone, emptySite, openSite, visitor } from '../run/site.mjs';
import { backup, install, pack } from '../run/repair.mjs';
import { everyday, sendForm } from './everyday.mjs';

const WORK = path.join(HOME, 'sites/test');
export const copyOf = (which, name) => { const to = path.join(WORK, name); fs.rmSync(to, { recursive: true, force: true }); clone(path.isAbsolute(which) ? which : path.join(HOME, 'sites', which), to); return to; };
const tools = (name) => { const store = path.join(WORK, `${name}-store`), zips = path.join(WORK, `${name}-zips`); for (const f of [store, zips]) { fs.rmSync(f, { recursive: true, force: true }); fs.mkdirSync(f, { recursive: true }); } return { store, zips, mounts: { '/store': store, '/zips': zips, '/backup': TOOL } }; };
const header = (mail, name) => mail.match(new RegExp(`^${name}: (.*)$`, 'mi'))?.[1]?.trim() ?? null;
const KEPT = `$all = post_type_exists( 'demo_message' ) ? get_posts( array( 'post_type' => 'demo_message', 'post_status' => 'any', 'numberposts' => -1, 'orderby' => 'ID', 'order' => 'ASC' ) ) : array();
      done( array_map( fn( $m ) => array( 'id' => $m->ID, 'who' => $m->post_title, 'text' => $m->post_content, 'mailed' => get_post_meta( $m->ID, 'mailed', true ) ), $all ) );`;
const write = async (who, name, email, message, more = {}) => {
  const r = await sendForm(who, '/contact/', 'contact_message', { contact_name: name, contact_email: email, contact_message: message, ...more });
  return { status: r.status, says: r.text.match(/<p class="contact-answer[^>]*>([^<]*)/)?.[1] ?? null, text: r.text };
};
const news = (html) => html.match(/<div class="notice-bar">([\s\S]*?)<\/div>/)?.[1] ?? null;
const TOOL = process.env.BACKUP_TOOL ?? path.join(HOME, 'site/repaired/backup'); // the control run puts a broken one here
const fingerprints = (folder) => Object.fromEntries(fs.readdirSync(path.join(folder, 'wp-content'), { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => path.join(f.parentPath, f.name)).filter((f) => !/wp-content\/(database|upgrade|upgrade-temp-backup|cache)\//.test(f)).map((f) => [path.relative(folder, f), crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')]));
const HARMLESS = '<script>window.stranger = 1</script>Sale!';

export const parts = {
  async everyday(site) { return everyday(site); },

  /** The contact form without a browser. The found version only takes messages through its script, so that is what is copied here. */
  async contact(site) {
    const guest = visitor(site), owner = visitor(site), out = {};
    const form = (await guest.go('/contact/')).text.includes('name="contact_message"');
    const send = async (who, name, email, message, more = {}) => {
      if (!form) { const r = await who.go('/wp-admin/admin-ajax.php', { form: { action: 'demo_contact', name, email, message } }); return { status: r.status, says: r.text.slice(0, 60) }; }
      return write(who, name, email, message, more);
    };
    const kept = () => site.wp(KEPT);
    site.mails.length = 0;
    const answers = []; for (let i = 1; i <= 10; i++) answers.push(await send(guest, 'Maya Hart', 'maya@example.net', `Question ${i}: do you make sets?`));
    out.visitor = { sent: 10, arrived: site.mails.length, kept: (await kept()).length, answer: { status: answers[0].status, says: answers[0].says } };
    if (site.mails[0]) out.visitor.mail = { to: header(site.mails[0], 'To'), from: header(site.mails[0], 'From'), replyTo: header(site.mails[0], 'Reply-To'), subject: header(site.mails[0], 'Subject') };
    await owner.signIn(); site.mails.length = 0;
    await send(owner, 'Owner', 'owner@example.com', 'Just testing the form.');
    out.ownerTesting = { sent: 1, arrived: site.mails.length, from: site.mails[0] ? header(site.mails[0], 'From') : null };
    if (!form) return out;

    site.breakMail(true); site.mails.length = 0; site.refused.length = 0;
    const lost = await send(guest, 'Ben Ode', 'ben@example.net', 'Sent while the mail program was broken.');
    site.breakMail(false);
    const row = (await kept()).at(-1), dashboard = (await owner.go('/wp-admin/')).text;
    out.mailBroken = { says: lost.says, refused: site.refused.length, arrived: site.mails.length, kept: row?.text === 'Sent while the mail program was broken.' && row.mailed === 'no', ownerIsTold: dashboard.includes('1 message(s) from the website could not be sent') };

    const before = (await kept()).length, empty = await send(guest, 'Ada <b>Low</b>', 'not an address', 'My long message "with quotes".');
    out.wrongAddress = { says: empty.says, textStays: empty.text.includes('My long message &quot;with quotes&quot;.</textarea>'), saved: (await kept()).length - before };
    site.mails.length = 0;
    const smuggled = await send(guest, 'Eve', 'eve@example.net\r\nCc: list@example.org', 'Trying to add receivers.');
    await send(guest, 'Eve\r\nBcc: list@example.org', 'eve@example.net', 'Trying to add receivers.');
    out.addedReceivers = { firstSays: smuggled.says, mails: site.mails.length, withMoreReceivers: site.mails.filter((m) => /^(b?cc):/mi.test(m.split(/\r?\n\r?\n/)[0])).length, to: [...new Set(site.mails.map((m) => header(m, 'To')))] };
    site.mails.length = 0;
    await send(guest, 'Bot', 'bot@example.net', 'Buy now', { contact_website: 'http://spam.example' });
    out.trap = { mails: site.mails.length, keptAs: (await kept()).at(-1).mailed };
    return out;
  },

  /** What happens to the messages that are kept: a flood of them, strangers who look for them, and their end after 90 days. Repaired version only. */
  async messages(site) {
    const guest = visitor(site), owner = visitor(site), out = {}, kept = () => site.wp(KEPT);
    for (let i = 0; i < 25; i++) await write(guest, 'Flood', 'flood@example.net', `Message ${i}: do you make sets?`);
    out.flood = { sent: 25, mails: site.mails.length, kept: (await kept()).length };
    await owner.signIn();

    const secret = (await kept())[0];
    const looks = ['/?post_type=demo_message', `/?p=${secret.id}`, `/?p=${secret.id}&post_type=demo_message`, '/?s=Message', '/wp-json/wp/v2/demo_message', `/wp-json/wp/v2/posts/${secret.id}`, '/wp-json/wp/v2/search?search=Message', '/wp-admin/edit.php?post_type=demo_message', '/feed/?post_type=demo_message'];
    let saw = 0; for (const l of looks) if ((await guest.go(l)).text.includes('do you make sets')) saw++;
    out.strangersReading = { tried: looks.length, saw, ownerSees: (await owner.go(`/wp-admin/post.php?post=${secret.id}&action=edit`)).text.includes('do you make sets') };
    out.tidy = await site.wp(`global $wpdb; $ids = get_posts( array( 'post_type' => 'demo_message', 'post_status' => 'any', 'numberposts' => 2, 'fields' => 'ids', 'orderby' => 'ID', 'order' => 'ASC' ) );
      foreach ( array( 91, 89 ) as $n => $days ) { $d = gmdate( 'Y-m-d H:i:s', time() - $days * DAY_IN_SECONDS ); $wpdb->update( $wpdb->posts, array( 'post_date' => $d, 'post_date_gmt' => $d ), array( 'ID' => $ids[ $n ] ) ); clean_post_cache( $ids[ $n ] ); }
      do_action( 'demo_contact_tidy' ); done( array( 'after91days' => get_post( $ids[0] ) ? 'still there' : 'deleted', 'after89days' => get_post( $ids[1] ) ? 'still there' : 'deleted', 'planned' => (bool) wp_next_scheduled( 'demo_contact_tidy' ) ) );`);
    return out;
  },

  /** A stranger without an account tries to change the line of news above every page. */
  async stranger(site) {
    const stranger = visitor(site), owner = visitor(site), out = { ways: {} };
    const was = news((await visitor(site).go('/')).text);
    const reset = () => site.wp(`update_option( 'demo_notice_text', '${was}' ); done( 1 );`);
    for (const [name, where, more] of [['admin-post.php', '/wp-admin/admin-post.php', { action: 'demo_notice_save' }], ['admin-ajax.php', '/wp-admin/admin-ajax.php', { action: 'demo_notice_save' }], ['settings page', '/wp-admin/options-general.php?page=demo-notice-bar', {}]]) {
      const r = await stranger.go(where, { form: { demo_notice_text: HARMLESS, ...more }, follow: false });
      const now = news((await visitor(site).go('/')).text);
      out.ways[name] = { status: r.status, changed: now !== was, scriptInThePage: Boolean(now?.includes('<script>')) };
      await reset();
    }
    await owner.signIn();
    const forged = await owner.go('/wp-admin/admin-post.php', { form: { action: 'demo_notice_save', demo_notice_text: 'Sent from another website' }, follow: false });
    out.ownerTrickedByAnotherSite = { status: forged.status, changed: news((await visitor(site).go('/')).text) !== was };
    await reset();
    await site.wp(`update_option( 'demo_notice_text', '${HARMLESS}' ); done( 1 );`); // left behind by an attack before the update
    out.scriptAlreadyStored = { runs: news((await visitor(site).go('/')).text).includes('<script>') };
    await reset();
    return out;
  },

  /** How often the shop page asks the database, and how much is read on every single visit. */
  async database(site) {
    fs.writeFileSync(path.join(site.folder, 'wp-content/mu-plugins/count.php'), `<?php add_action( 'wp_footer', function () { global $wpdb; echo '<!-- queries: ' . $wpdb->num_queries . ' -->'; }, 9999 );`);
    const out = {}; for (const page of ['/shop/', '/shop/', '/']) out[page === '/' ? 'queriesFrontPage' : 'queries'] = Number((await visitor(site).go(page)).text.match(/<!-- queries: (\d+) -->/)[1]);
    out.readOnEveryVisit = await site.wp(`global $wpdb; $r = $wpdb->get_row( "SELECT COUNT(*) AS n, SUM(LENGTH(option_value)) AS bytes FROM $wpdb->options WHERE autoload IN ('yes','on','auto-on','auto')" ); done( array( 'rows' => (int) $r->n, 'bytes' => (int) $r->bytes ) );`);
    return out;
  },

  /** An item without a photo and without a category: the first thing that goes wrong when somebody is in a hurry. */
  async halfItem(site) {
    const id = await site.wp(`$id = wp_insert_post( array( 'post_type' => 'item', 'post_status' => 'publish', 'post_title' => 'Plain jug' ) ); update_post_meta( $id, 'price', 12 ); done( $id );`);
    const log = () => site.phpErrors().split('\n').filter((l) => /^\[.*(PHP (Warning|Fatal|Deprecated)|WordPress database error)/.test(l) && !/WordPress\.org/.test(l));
    const before = log().length, shop = await visitor(site).go('/shop/'), page = await visitor(site).go('/item/plain-jug/');
    const errors = log().slice(before).map((l) => l.replace(/^\[[^\]]*\] /, '').replace(/<[^>]*>/g, '').trim());
    return { id, shop: shop.status, listed: shop.text.includes('Plain jug'), emptyPictures: (shop.text + page.text).match(/<img[^>]*src="[^"]*(\/uploads\/)?"[^>]*>/g)?.filter((t) => /src="(|[^"]*\/uploads\/)"/.test(t)).length ?? 0, page: page.status, errors: errors.length, kinds: [...new Set(errors)].slice(0, 4) };
  },

  /** The two commands as the host's scheduler and a person would call them. */
  async commands(site) {
    const t = tools('commands'), folder = site.folder, out = {}; await site.close();
    // Sixty older backups lie there already, as if the command had run every night. Empty ones are enough for the clean-up.
    for (let d = 1; d <= 60; d++) fs.mkdirSync(path.join(t.store, `${new Date(Date.now() - d * 864e5).toISOString().slice(0, 10)}-021500`));
    fs.writeFileSync(path.join(t.store, 'notes.txt'), 'Not a backup, so it must stay.');
    let s = await openSite(folder, { mounts: t.mounts });
    const call = (script, ...args) => s.wp(`$argv = json_decode( '${JSON.stringify([script, ...args])}', true ); ob_start(); require '/backup/${script}'; done( ob_get_clean() );`, { load: false });
    const said = await call('backup.php', '/site/', '/store/');
    const left = fs.readdirSync(t.store).filter((n) => n !== 'notes.txt').sort(), newest = left.at(-1);
    out.backup = { files: Number(said.match(/\[files\] => (\d+)/)?.[1]), left: left.length, notesStay: fs.existsSync(path.join(t.store, 'notes.txt')), holds: fs.readdirSync(path.join(t.store, newest)).sort(), oldestInDays: Math.round((Date.parse(newest.slice(0, 10)) - Date.parse(left[0].slice(0, 10))) / 864e5) };
    await s.close(); emptySite(folder); s = await openSite(folder, { mounts: t.mounts });
    out.restore = await call('restore.php', `/store/${newest}`, '/site');
    fs.writeFileSync(path.join(folder, 'wp-content/plugins/demo-notice-bar/demo-notice-bar.php'), '<?php broken(');
    out.restoreOnePlugin = await call('restore.php', `/store/${newest}`, '/site', 'wp-content/plugins/demo-notice-bar');
    out.frontPage = (await visitor(s).go('/')).status;
    await s.close();
    return out;
  },

  /** Is there a backup, and does it bring everything back? */
  async backup(site, which) {
    const out = {};
    out.found = await site.wp(`$names = array(); foreach ( new RecursiveIteratorIterator( new RecursiveDirectoryIterator( ABSPATH, FilesystemIterator::SKIP_DOTS ) ) as $f ) { if ( preg_match( '/(backup|dump|\\.sql$|\\.bak$|\\.tar|\\.gz$|\\.zip$)/i', $f->getFilename() ) && ! str_contains( $f->getPathname(), 'wp-includes' ) && ! str_contains( $f->getPathname(), 'wp-admin' ) ) { $names[] = $f->getPathname(); } }
      $jobs = array(); foreach ( _get_cron_array() ?: array() as $at ) { foreach ( $at as $hook => $x ) { if ( str_contains( $hook, 'backup' ) && 'wp_delete_temp_updater_backups' !== $hook ) { $jobs[] = $hook; } } } done( array( 'files' => $names, 'jobs' => $jobs ) );`);
    if (path.basename(which) === 'found') return out;
    const t = tools(`backup-${path.basename(which)}`), folder = site.folder; await site.close();
    let s = await openSite(folder, { mounts: t.mounts });
    await sendForm(visitor(s), '/contact/', 'contact_message', { contact_name: 'Maya Hart', contact_email: 'maya@example.net', contact_message: 'Written before the loss.' });
    let from = performance.now();
    out.made = await backup(s, '2026-12-24-021500'); out.made.ms = Math.round(performance.now() - from);
    out.insideThePublicFolder = await s.wp(`require '/backup/lib.php'; mkdir( '/site/wp-content/backups' ); try { make_backup( '/site', '/site/wp-content/backups', 'x' ); $r = 'made'; } catch ( Exception $e ) { $r = 'refused'; } rmdir( '/site/wp-content/backups' ); done( $r );`, { load: false });
    const rows = () => s.wp(`require '/backup/lib.php'; done( table_list( '/site/wp-content/database/.ht.sqlite' ) );`, { load: false });
    const filesBefore = fingerprints(folder), rowsBefore = await rows();
    await s.close();
    // The loss: the whole site is gone. A fresh WordPress and the backup are all there is.
    emptySite(folder);
    s = await openSite(folder, { mounts: t.mounts }); from = performance.now();
    out.restored = await s.wp(`require '/backup/lib.php'; $n = restore_backup( '/store/2026-12-24-021500', '/site' ); done( array( 'files' => $n ) );`, { load: false }); out.restored.ms = Math.round(performance.now() - from);
    out.differences = await s.wp(`require '/backup/lib.php'; done( differences( '/store/2026-12-24-021500', '/site' ) );`, { load: false });
    const filesAfter = fingerprints(folder), rowsAfter = await rows(), changed = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
    out.comparedWithTheSiteBeforeTheLoss = { files: Object.keys(filesBefore).length, filesThatDiffer: changed(filesBefore, filesAfter).length, tables: Object.keys(rowsBefore).length, tablesThatDiffer: changed(rowsBefore, rowsAfter) };
    const photos = [...new Set([...(await visitor(s).go('/shop/')).text.matchAll(/<img[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]))]; let there = 0;
    for (const u of photos) if ((await fetch(u)).headers.get('content-type')?.startsWith('image/')) there++;
    out.photosAfterwards = { inTheShop: photos.length, there };
    out.messageIsBack = await s.wp(`done( (bool) get_posts( array( 'post_type' => 'demo_message', 'post_status' => 'private', 's' => 'Written before the loss' ) ) );`);
    const after = await everyday(s); out.everydayAfterwards = { done: after.done, of: after.of, errors: after.errors };
    // Would the comparison notice a loss? One changed row, one changed byte in a picture, and one missing file.
    out.comparisonNotices = await s.wp(`require '/backup/lib.php'; $b = '/store/2026-12-24-021500'; restore_backup( $b, '/site' ); $found = array();
      $db = new PDO( 'sqlite:/site/wp-content/database/.ht.sqlite' ); $db->exec( "UPDATE wp_postmeta SET meta_value = '19' WHERE meta_key = 'price' AND meta_value = '18'" ); $db = null; $found[] = differences( $b, '/site' ); restore_backup( $b, '/site' );
      $photo = glob( '/site/wp-content/uploads/*/*/round-vase.jpg' )[0] ?? null; if ( ! $photo ) { done( array( 'the photo did not come back' ) ); exit; } $x = file_get_contents( $photo ); $x[5000] = chr( ord( $x[5000] ) ^ 1 ); file_put_contents( $photo, $x ); $found[] = array_map( 'basename', differences( $b, '/site' ) ); unlink( $photo ); clearstatcache(); $found[] = array_map( 'basename', differences( $b, '/site' ) ); done( $found );`, { load: false });
    out.nights = await s.wp(`require '/backup/lib.php'; $have = array(); for ( $d = 0; $d < 90; $d++ ) { $have[] = gmdate( 'Y-m-d', gmmktime( 0, 0, 0, 1, 1 + $d, 2027 ) ) . '-021500'; $have = backups_to_keep( $have ); } done( array( 'nights' => 90, 'kept' => count( $have ), 'newest' => max( $have ), 'oldest' => min( $have ), 'all' => $have ) );`, { load: false });
    await s.close();
    return out;
  },
};

const short = (e) => ({ done: e.done, of: e.of, errors: e.errors });
const stopwatch = () => { const steps = []; return { steps, step: async (what, work) => { const from = performance.now(); const got = await work(); steps.push({ what, got, ms: Math.round(performance.now() - from) }); return got; } }; };

/** An update, first on a copy built from the backup, then on the live site. */
export async function update() {
  const t = tools('update'), { steps, step } = stopwatch();
  const hole = async (site) => { await visitor(site).go('/wp-admin/admin-post.php', { form: { demo_notice_text: HARMLESS, action: 'demo_notice_save' }, follow: false }); const open = news((await visitor(site).go('/')).text)?.includes('Sale!'); await site.wp(`update_option( 'demo_notice_text', 'Closed on Monday 4 January. Orders go out again on Tuesday.' ); done( 1 );`); return open ? 'open' : 'closed'; };
  pack(path.join(HOME, 'site/repaired/plugins/demo-notice-bar'), t.zips);
  const liveFolder = copyOf('found', 'update-live'), live = await openSite(liveFolder, { mounts: t.mounts });
  await step('Backup of the live site', () => backup(live, 'before-the-update'));
  const copyFolder = path.join(WORK, 'update-copy'); emptySite(copyFolder);
  const copy = await openSite(copyFolder, { mounts: t.mounts });
  await step('Copy built from that backup', () => copy.wp(`require '/backup/lib.php'; restore_backup( '/store/before-the-update', '/site' ); done( array( 'differences' => count( differences( '/store/before-the-update', '/site' ) ) ) );`, { load: false }));
  await step('The hole on the copy before the update', () => hole(copy));
  await step('Notice bar 1.2 to 1.3 on the copy', () => install(copy, 'plugin', 'demo-notice-bar'));
  await step('Everyday tasks on the copy', async () => short(await everyday(copy)));
  await step('The hole on the copy after the update', () => hole(copy));
  await step('Notice bar 1.2 to 1.3 on the live site', () => install(live, 'plugin', 'demo-notice-bar'));
  await step('Everyday tasks on the live site', async () => short(await everyday(live)));
  await step('The hole on the live site after the update', () => hole(live));
  await live.close(); await copy.close();
  return { steps };
}

/** An update that goes wrong, and the way back. */
export async function wayback(which) {
  const t = tools(`wayback-${path.basename(which)}`), { steps, step } = stopwatch(), copyFolder = copyOf(which, `wayback-${path.basename(which)}`);
  let copy = await openSite(copyFolder, { mounts: t.mounts });
  // A made-up version 1.4 that breaks the site: it calls something that isn't there.
  const bad = path.join(WORK, `wayback-${path.basename(which)}-bad/demo-notice-bar`); fs.rmSync(path.dirname(bad), { recursive: true, force: true }); clone(path.join(HOME, 'site/repaired/plugins/demo-notice-bar'), bad);
  const file = path.join(bad, 'demo-notice-bar.php'), code = fs.readFileSync(file, 'utf8').replace('Version: 1.3', 'Version: 1.4').replace('esc_html( $text )', 'demo_notice_format( $text )');
  if (!code.includes('1.4') || !code.includes('demo_notice_format')) throw new Error('the broken version was not made');
  fs.writeFileSync(file, code); pack(bad, t.zips);
  await backup(copy, 'before-the-bad-update');
  await step('A broken version 1.4 on the copy', () => install(copy, 'plugin', 'demo-notice-bar'));
  await step('What visitors see', async () => { const p = await visitor(copy).go('/'); return { status: p.status, says: p.text.replace(/<[^>]+>/g, ' ').match(/There has been a critical error on this website\.?/)?.[0] ?? null }; });
  await copy.wp(`wp_insert_post( array( 'post_type' => 'demo_message', 'post_status' => 'private', 'post_title' => 'Late visitor', 'post_content' => 'Written after the backup.' ) ); done( 1 );`);
  await copy.close(); copy = await openSite(copyFolder, { mounts: t.mounts });
  await step('The way back: only this plugin returns', () => copy.wp(`require '/backup/lib.php'; done( array( 'files' => restore_backup( '/store/before-the-bad-update', '/site', 'wp-content/plugins/demo-notice-bar' ) ) );`, { load: false }));
  await step('What visitors see now', async () => { const p = await visitor(copy).go('/'); return { status: p.status, news: news(p.text) }; });
  await step('Everyday tasks after the way back', async () => short(await everyday(copy)));
  await step('A message written after the backup', () => copy.wp(`done( get_posts( array( 'post_type' => 'demo_message', 'post_status' => 'private', 's' => 'Written after the backup' ) ) ? 'still there' : 'lost' );`));
  await copy.close();
  return { steps };
}

/** How long the server works on the shop page. Runs alone, both versions in turn. */
export async function speed() {
  const out = {}, sites = {};
  for (const which of ['found', 'repaired']) {
    sites[which] = await openSite(copyOf(which, `speed-${which}`)); out[which] = { ms: [] };
  }
  for (let i = 0; i < 24; i++) for (const which of i % 2 ? ['repaired', 'found'] : ['found', 'repaired']) {
    const p = await visitor(sites[which]).go('/shop/');
    if (p.status !== 200) throw new Error(`${which}: ${p.status}`);
    if (i >= 4) out[which].ms.push(Math.round(p.ms * 10) / 10);
  }
  for (const o of Object.values(out)) { o.ms.sort((a, b) => a - b); o.median = Math.round((o.ms[9] + o.ms[10]) / 2); o.tries = o.ms.length; o.range = [o.ms[1], o.ms.at(-2)].map(Math.round); delete o.ms; }
  for (const s of Object.values(sites)) await s.close();
  return out;
}

if (import.meta.main) {
  const [part, which = ''] = process.argv.slice(2);
  let result;
  if (part === 'update') result = await update();
  else if (part === 'wayback') result = await wayback(which || 'repaired');
  else if (part === 'speed') result = await speed();
  else { const site = await openSite(copyOf(which, `${part}-${path.basename(which)}`)); result = await parts[part](site, which); const errors = site.phpErrors().split('\n').filter((l) => l && !/WordPress\.org/.test(l)); if (errors.length) result.phpErrors = errors.slice(0, 5); }
  console.log(JSON.stringify(result, null, 1)); process.exit(0);
}
