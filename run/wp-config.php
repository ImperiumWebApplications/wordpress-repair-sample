<?php
// The settings of the demo site. The keys below are made fresh for every build.
define( 'DB_NAME', 'demo' );
define( 'DB_USER', '' );
define( 'DB_PASSWORD', '' );
define( 'DB_HOST', '' );
define( 'DB_CHARSET', 'utf8mb4' );
define( 'DB_COLLATE', '' );
define( 'DB_DIR', __DIR__ . '/wp-content/database/' );
define( 'DB_FILE', '.ht.sqlite' );
/*KEYS*/
$table_prefix = 'wp_';

// Only for this demo: the site lives on this computer, on whatever port the runner picked.
$demo_host = $_SERVER['HTTP_HOST'] ?? '127.0.0.1';
if ( ! preg_match( '/^127\.0\.0\.1(:\d+)?$/', $demo_host ) ) {
	$demo_host = '127.0.0.1';
}
define( 'WP_HOME', "http://$demo_host" );
define( 'WP_SITEURL', "http://$demo_host" );
define( 'WP_HTTP_BLOCK_EXTERNAL', true );
define( 'AUTOMATIC_UPDATER_DISABLED', true );
define( 'DISABLE_WP_CRON', true );
define( 'WP_DEBUG', false ); // errors go to a log, not onto the page, as on a live site
define( 'FS_METHOD', 'direct' );

if ( ! defined( 'ABSPATH' ) ) {
	define( 'ABSPATH', __DIR__ . '/' );
}
require_once ABSPATH . 'wp-settings.php';
