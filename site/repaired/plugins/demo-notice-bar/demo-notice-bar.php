<?php
/**
 * Plugin Name: Demo Notice Bar
 * Description: One line of news above every page.
 * Version: 1.3
 * License: GPL-2.0-or-later
 */
defined( 'ABSPATH' ) || exit;

add_action( 'admin_menu', function () {
	add_options_page( 'Notice bar', 'Notice bar', 'manage_options', 'demo-notice-bar', function () {
		echo '<div class="wrap"><h1>Notice bar</h1><form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '"><input type="hidden" name="action" value="demo_notice_save">';
		wp_nonce_field( 'demo_notice_save' );
		echo '<p><input name="demo_notice_text" class="large-text" value="' . esc_attr( get_option( 'demo_notice_text' ) ) . '"></p>';
		submit_button();
		echo '</form></div>';
	} );
} );
add_action( 'admin_post_demo_notice_save', function () {
	if ( ! current_user_can( 'manage_options' ) ) {
		wp_die( 'You may not change this.', 403 );
	}
	check_admin_referer( 'demo_notice_save' ); // the click has to come from our own settings page
	update_option( 'demo_notice_text', sanitize_text_field( wp_unslash( $_POST['demo_notice_text'] ?? '' ) ) );
	wp_safe_redirect( admin_url( 'options-general.php?page=demo-notice-bar&saved=1' ) );
	exit;
} );
add_action( 'wp_body_open', function () {
	$text = get_option( 'demo_notice_text' );
	if ( $text ) {
		echo '<div class="notice-bar">' . esc_html( $text ) . '</div>'; // text stays text, whatever is stored
	}
} );
