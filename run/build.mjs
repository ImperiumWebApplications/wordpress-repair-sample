// Builds sites/found: an empty WordPress, filled with the demo shop and its planted faults.
import fs from 'node:fs';
import path from 'node:path';
import { HOME, clone, emptySite, openSite } from './site.mjs';

export async function buildFound(folder = path.join(HOME, 'sites/found')) {
  emptySite(folder);
  clone(path.join(HOME, 'site/shared/demo-catalogue'), path.join(folder, 'wp-content/plugins/demo-catalogue'));
  clone(path.join(HOME, 'site/found/plugins'), path.join(folder, 'wp-content/plugins'));
  clone(path.join(HOME, 'site/found/themes'), path.join(folder, 'wp-content/themes'));
  const site = await openSite(folder, { mounts: { '/photos': path.join(HOME, 'site/photos') } });
  await site.wp(`define( 'WP_INSTALLING', true ); require_once '/site/wp-load.php'; require_once ABSPATH . 'wp-admin/includes/upgrade.php';
    $r = wp_install( 'Demo Pottery', 'owner', 'owner@example.com', true, '', 'demo-pass-1' ); done( $r['user_id'] );`, { load: false });
  await site.wp(`require_once ABSPATH . 'wp-admin/includes/plugin.php'; switch_theme( 'demo-pottery' );
    foreach ( array( 'demo-catalogue', 'demo-contact', 'demo-notice-bar' ) as $p ) { $e = activate_plugin( "$p/$p.php" ); if ( is_wp_error( $e ) ) { throw new Exception( $e->get_error_message() ); } }
    update_option( 'permalink_structure', '/%postname%/' ); done( get_option( 'active_plugins' ) );`);
  const made = await site.wp(fs.readFileSync(path.join(HOME, 'site/shared/content.php'), 'utf8').replace(/^<\?php/, ''));
  const errors = site.phpErrors().split('\n').filter((l) => l && !/WordPress\.org/.test(l));
  await site.close();
  return { ...made, errors };
}

if (import.meta.main) {
  const t = performance.now();
  console.log(await buildFound(), Math.round(performance.now() - t), 'ms');
  process.exit(0);
}
