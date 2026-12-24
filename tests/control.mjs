// The check of the tests: puts faults back into copies of the repaired shop, one at a time, and looks whether the tests notice.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { HOME, clone, openSite } from '../run/site.mjs';

const THEME = 'wp-content/themes/demo-pottery', CONTACT = 'wp-content/plugins/demo-contact/demo-contact.php', BAR = 'wp-content/plugins/demo-notice-bar/demo-notice-bar.php', TOOL = 'lib.php';
const FAULTS = [
  { what: 'The page has a fixed width again', edit: [[`${THEME}/style.css`, '.wrap { max-width: 1220px;', '.wrap { width: 1180px;']], part: 'widths', caught: (r) => r.widths.shop[375] > 375 },
  { what: 'One table is wider than a phone', edit: [[`${THEME}/style.css`, 'width: 100%; max-width: 590px }', 'width: 590px }']], part: 'widths', caught: (r) => r.widths.front[375] > 375 },
  { what: 'The menu script stops with an error', edit: [[`${THEME}/menu.js`, 'button.addEventListener', '$( button );\nbutton.addEventListener']], part: 'people', caught: (r) => !r.menu.opens },
  { what: 'The form takes messages from signed-in people only', edit: [[CONTACT, "if ( ! isset( $_POST['contact_message'] ) ) {", "if ( ! isset( $_POST['contact_message'] ) || ! is_user_logged_in() ) {"]], part: 'contact', caught: (r) => r.visitor.arrived === 0 },
  { what: 'A mail that was not sent counts as sent', edit: [[CONTACT, "? 'yes' : 'no';", "? 'yes' : 'yes';"]], part: 'contact', caught: (r) => !r.mailBroken.kept || !r.mailBroken.ownerIsTold },
  { what: "The mail claims to come from the visitor's address", edit: [[CONTACT, "get_option( 'demo_contact_from', get_option( 'admin_email' ) )", "$in['email']"]], part: 'contact', caught: (r) => !r.visitor.mail.from.includes('website@demo-pottery.example') },
  { what: 'Wrong email addresses are accepted', edit: [[CONTACT, "if ( ! is_email( $in['email'] ) ) {", "if ( '' === $in['email'] ) {"]], part: 'contact', caught: (r) => r.wrongAddress.saved > 0 },
  { what: 'Strangers can read the messages', edit: [[CONTACT, "'public'       => false,", "'public'       => true,"], [CONTACT, "'post_status' => 'private', 'post_title'", "'post_status' => 'publish', 'post_title'"]], part: 'messages', caught: (r) => r.strangersReading.saw > 0 },
  { what: 'A flood of messages floods the mailbox', edit: [[CONTACT, 'DEMO_CONTACT_MAILS_HOUR  = 20', 'DEMO_CONTACT_MAILS_HOUR  = 999']], part: 'messages', caught: (r) => r.flood.mails > 20 },
  { what: 'Old messages are never deleted', edit: [[CONTACT, 'DEMO_CONTACT_KEEP_DAYS   = 90', 'DEMO_CONTACT_KEEP_DAYS   = 9000']], part: 'messages', caught: (r) => r.tidy.after91days !== 'deleted' },
  { what: 'Anybody may change the line of news', edit: [[BAR, "add_action( 'admin_post_demo_notice_save'", "add_action( 'admin_init', fn() => isset( $_POST['demo_notice_text'] ) && update_option( 'demo_notice_text', wp_unslash( $_POST['demo_notice_text'] ) ) );\nadd_action( 'admin_post_demo_notice_save'"]], part: 'stranger', caught: (r) => Object.values(r.ways).some((w) => w.changed) },
  { what: 'Another website can press the button for the owner', edit: [[BAR, "check_admin_referer( 'demo_notice_save' );", '']], part: 'stranger', caught: (r) => r.ownerTrickedByAnotherSite.changed },
  { what: 'Code in the line of news runs', edit: [[BAR, 'esc_html( $text )', '$text']], part: 'stranger', caught: (r) => r.scriptAlreadyStored.runs },
  { what: 'The shop sends the original photos again', edit: [[`${THEME}/item-card.php`, "the_post_thumbnail( 'medium_large', array( 'sizes' => '(max-width: 600px) 44vw, (max-width: 1000px) 30vw, 268px' ) );", "echo '<img alt=\"\" src=\"' . esc_url( wp_get_attachment_url( get_post_thumbnail_id() ) ) . '\">';"]], part: 'weight', caught: (r) => r.weight.middle.bytes > 2e6 },
  { what: 'Every card asks the database again', edit: [[`${THEME}/item-card.php`, "$line  =", "global $wpdb;\nfor ( $i = 0; $i < 4; $i++ ) { $wpdb->get_var( \"SELECT COUNT(*) + $i FROM $wpdb->posts\" ); }\n$line  ="]], part: 'database', caught: (r) => r.queries > 40 },
  { what: 'The leftovers of the slider are back', php: `global $wpdb; for ( $i = 0; $i < 2400; $i++ ) { $wpdb->insert( $wpdb->options, array( 'option_name' => "old_slider_cache_$i", 'option_value' => str_repeat( 'x', 1440 ), 'autoload' => 'on' ) ); } done( 1 );`, part: 'database', caught: (r) => r.readOnEveryVisit.bytes > 8e5 },
  { what: 'An item without a category breaks the list', edit: [[`${THEME}/item-card.php`, 'if ( $kinds && ! is_wp_error( $kinds ) ) {', 'if ( true ) {']], part: 'halfItem', caught: (r) => r.errors > 0 },
  { what: 'The backup leaves out the photos', edit: [[TOOL, 'const LEFT_OUT = array( ', "const LEFT_OUT = array( 'wp-content/uploads/', "]], part: 'backup', caught: (r) => r.comparedWithTheSiteBeforeTheLoss.filesThatDiffer > 0 && r.photosAfterwards.there < 12 },
  { what: 'The backup loses rows of one table', edit: [[TOOL, "\t$db  = null;\n\t$zip = new ZipArchive();", "\t$db  = new PDO( \"sqlite:$to.part/database.sqlite\" );\n\t$db->exec( 'DELETE FROM wp_termmeta' );\n\t$db->exec( \"DELETE FROM wp_options WHERE option_name = 'demo_contact_from'\" );\n\t$db  = null;\n\t$zip = new ZipArchive();"]], part: 'backup', caught: (r) => r.comparedWithTheSiteBeforeTheLoss.tablesThatDiffer.length > 0 },
  { what: 'The way back also takes the newest messages away', edit: [[TOOL, "\tif ( null === $only ) {\n\t\tmkdir( \"$site/wp-content/database\", 0700, true );", "\tif ( true ) {\n\t\t@mkdir( \"$site/wp-content/database\", 0700, true );"]], part: 'wayback', caught: (r) => r.steps.find((s) => s.what === 'A message written after the backup').got === 'lost' },
];
const WORK = path.join(HOME, 'sites/control'), BROWSER = ['widths', 'people', 'weight'];
const only = process.argv[2] ? Number(process.argv[2]) : null;
fs.rmSync(WORK, { recursive: true, force: true }); fs.mkdirSync(WORK, { recursive: true });

async function one(fault, n) {
  const from = performance.now(), site = path.join(WORK, `fault-${n}`), tool = path.join(WORK, `tool-${n}`);
  clone(path.join(HOME, 'sites/repaired'), site); clone(path.join(HOME, 'site/repaired/backup'), tool);
  for (const [file, old, now] of fault.edit ?? []) {
    const at = path.join(file === TOOL ? tool : site, file), text = fs.readFileSync(at, 'utf8');
    if (text.split(old).length !== 2) throw new Error(`${fault.what}: the place to break was not found exactly once in ${file}`);
    fs.writeFileSync(at, text.replace(old, () => now));
  }
  if (fault.php) { const s = await openSite(site); await s.wp(fault.php); await s.close(); }
  const args = BROWSER.includes(fault.part) ? ['python3', [path.join(HOME, 'tests/browser.py'), site, fault.part]] : ['node', [path.join(HOME, 'tests/parts.mjs'), fault.part, site]];
  const seen = await new Promise((ok, no) => execFile(args[0], args[1], { cwd: HOME, maxBuffer: 1e8, env: { ...process.env, BACKUP_TOOL: tool } }, (e, stdout, stderr) => e ? no(new Error(`${fault.what}: ${stderr.slice(0, 900)}`)) : ok(JSON.parse(stdout))));
  const good = JSON.parse(fs.readFileSync(path.join(HOME, 'evidence/parts', fault.part === 'wayback' ? 'wayback.json' : `${fault.part}-repaired.json`)));
  const result = { what: fault.what, test: fault.part, found: fault.caught(seen) === true, quietOnTheRepairedShop: fault.caught(good) === false };
  console.log(`${result.found && result.quietOnTheRepairedShop ? 'found ' : 'MISSED'} ${fault.what} (${fault.part}, ${((performance.now() - from) / 1000).toFixed(1)} s)`);
  return result;
}
const results = [], queue = FAULTS.map((f, i) => [f, i + 1]).filter(([, n]) => !only || n === only);
await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) { const [f, n] = queue.shift(); results[n - 1] = await one(f, n); } }));
if (!only) fs.writeFileSync(path.join(HOME, 'evidence/control.json'), JSON.stringify({ faults: results }, null, 1));
fs.rmSync(WORK, { recursive: true, force: true });
process.exit(results.every((r) => r.found && r.quietOnTheRepairedShop) ? 0 : 1);
