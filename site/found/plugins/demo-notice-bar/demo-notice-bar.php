<?php
/**
 * Plugin Name: Demo Notice Bar
 * Description: One line of news above every page. An old version with a planted hole: don't use it.
 * Version: 1.2
 * License: GPL-2.0-or-later
 */
defined( 'ABSPATH' ) || exit;

add_action( 'admin_menu', function () {
	add_options_page( 'Notice bar', 'Notice bar', 'manage_options', 'demo-notice-bar', function () {
		echo '<div class="wrap"><h1>Notice bar</h1><form method="post"><p><input name="demo_notice_text" class="large-text" value="' . esc_attr( get_option( 'demo_notice_text' ) ) . '"></p>';
		submit_button();
		echo '</form></div>';
	} );
} );
add_action( 'admin_init', function () {
	if ( isset( $_POST['demo_notice_text'] ) ) {
		update_option( 'demo_notice_text', wp_unslash( $_POST['demo_notice_text'] ) );
	}
} );
add_action( 'wp_body_open', function () {
	$text = get_option( 'demo_notice_text' );
	if ( $text ) {
		echo '<div class="notice-bar">' . $text . '</div>';
	}
} );
