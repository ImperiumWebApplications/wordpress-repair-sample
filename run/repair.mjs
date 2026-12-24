// Repairs a copy of the found site, step by step, the way it would be done on a live one.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { HOME, clone, openSite } from './site.mjs';

/** Packs a plugin or theme folder as the ZIP file that WordPress installs from. */
export function pack(from, zipFolder) {
  fs.mkdirSync(zipFolder, { recursive: true });
  const zip = path.join(zipFolder, `${path.basename(from)}.zip`);
  fs.rmSync(zip, { force: true });
  execFileSync('zip', ['-qrX', zip, path.basename(from)], { cwd: path.dirname(from) });
  return zip;
}

/** Installs a ZIP file over the old version with WordPress's own upgrader. */
export const install = (site, kind, name) => site.wp(`
  foreach ( array( 'file', 'misc', 'plugin', 'theme', 'class-wp-upgrader' ) as $f ) { require_once ABSPATH . "wp-admin/includes/$f.php"; }
  wp_set_current_user( 1 );
  $upgrader = new ${kind === 'theme' ? 'Theme' : 'Plugin'}_Upgrader( new Automatic_Upgrader_Skin() );
  $result = $upgrader->install( '/zips/${name}.zip', array( 'overwrite_package' => true ) );
  if ( true !== $result ) { throw new Exception( 'Not installed: ' . ( is_wp_error( $result ) ? $result->get_error_message() : implode( ' ', $upgrader->skin->get_upgrade_messages() ) ) ); }
  clearstatcache(); wp_clean_plugins_cache(); wp_clean_themes_cache();
  done( ${kind === 'theme' ? `wp_get_theme( '${name}' )->get( 'Version' )` : `get_plugin_data( WP_PLUGIN_DIR . '/${name}/${name}.php', false, false )['Version']`} );`);

export const backup = (site, name) => site.wp(`require '/backup/lib.php'; done( make_backup( '/site', '/store', '${name}' ) );`, { load: false });

export async function repair(folder, { store, zips } = {}) {
  fs.mkdirSync(store, { recursive: true });
  for (const what of ['themes/demo-pottery', 'plugins/demo-contact', 'plugins/demo-notice-bar']) pack(path.join(HOME, 'site/repaired', what), zips);
  const site = await openSite(folder, { mounts: { '/zips': zips, '/store': store, '/backup': path.join(HOME, 'site/repaired/backup') } });
  const steps = []; let from = performance.now();
  const step = async (what, work) => { from = performance.now(); const got = await work(); steps.push({ what, got, ms: Math.round(performance.now() - from) }); return got; };
  await step('Backup of the site as found', () => backup(site, 'before-the-repair'));
  await step('Notice bar 1.2 to 1.3', () => install(site, 'plugin', 'demo-notice-bar'));
  await step('Contact form 1.0 to 1.1', () => install(site, 'plugin', 'demo-contact'));
  await step('Theme 1.0 to 1.1', () => install(site, 'theme', 'demo-pottery'));
  await step('Sender address for the mail', () => site.wp(`update_option( 'demo_contact_from', 'website@demo-pottery.example' ); done( get_option( 'demo_contact_from' ) );`));
  await step('Leftovers of the removed slider', () => site.wp(`global $wpdb;
    // Only rows with the slider's own name, and only after looking whether any installed code still uses it.
    $used = array(); foreach ( array( WP_PLUGIN_DIR, get_theme_root() ) as $dir ) { foreach ( new RecursiveIteratorIterator( new RecursiveDirectoryIterator( $dir, FilesystemIterator::SKIP_DOTS ) ) as $f ) { if ( 'php' === $f->getExtension() && str_contains( file_get_contents( $f ), 'old_slider' ) ) { $used[] = $f->getPathname(); } } }
    $like = $wpdb->esc_like( 'old_slider_cache_' ) . '%';
    $was  = $wpdb->get_row( $wpdb->prepare( "SELECT COUNT(*) AS n, SUM(LENGTH(option_value)) AS bytes FROM $wpdb->options WHERE option_name LIKE %s", $like ) );
    $gone = $used ? 0 : $wpdb->query( $wpdb->prepare( "DELETE FROM $wpdb->options WHERE option_name LIKE %s", $like ) );
    wp_cache_delete( 'alloptions', 'options' ); done( array( 'usedBy' => $used, 'rows' => (int) $was->n, 'bytes' => (int) $was->bytes, 'deleted' => (int) $gone ) );`));
  await step('Unused plugins and themes', () => site.wp(`
    foreach ( array( 'file', 'plugin', 'theme' ) as $f ) { require_once ABSPATH . "wp-admin/includes/$f.php"; }
    wp_set_current_user( 1 ); WP_Filesystem();
    $plugins = array_values( array_diff( array_keys( get_plugins() ), get_option( 'active_plugins' ) ) );
    if ( true !== delete_plugins( $plugins ) ) { throw new Exception( 'plugins not removed' ); }
    $themes = array_values( array_diff( array_keys( wp_get_themes() ), array( 'demo-pottery', 'twentytwentyfive' ) ) ); // one default theme stays, WordPress falls back on it
    foreach ( $themes as $t ) { if ( true !== delete_theme( $t ) ) { throw new Exception( "theme $t not removed" ); } }
    done( array( 'plugins' => $plugins, 'themes' => $themes ) );`));
  const errors = site.phpErrors().split('\n').filter((l) => l && !/WordPress\.org/.test(l));
  await site.close();
  return { steps, errors };
}

if (import.meta.main) {
  const folder = path.join(HOME, 'sites/repaired');
  fs.rmSync(folder, { recursive: true, force: true }); fs.rmSync(path.join(HOME, 'sites/store'), { recursive: true, force: true });
  clone(path.join(HOME, 'sites/found'), folder);
  const result = await repair(folder, { store: path.join(HOME, 'sites/store'), zips: path.join(HOME, 'sites/zips') });
  fs.mkdirSync(path.join(HOME, 'evidence'), { recursive: true }); fs.writeFileSync(path.join(HOME, 'evidence/repair.json'), JSON.stringify({ on: new Date().toISOString(), ...result }, null, 1));
  console.dir(result, { depth: 6 });
  process.exit(0);
}
