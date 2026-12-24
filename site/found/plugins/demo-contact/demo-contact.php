<?php
/**
 * Plugin Name: Demo Contact
 * Description: The contact form of the demo shop, as found. Its fault is planted: don't use this version.
 * Version: 1.0
 * License: GPL-2.0-or-later
 */
defined( 'ABSPATH' ) || exit;

add_shortcode( 'demo_contact', function () {
	wp_enqueue_script( 'demo-contact', plugins_url( 'contact.js', __FILE__ ), array(), '1.0', true );
	wp_localize_script( 'demo-contact', 'demoContact', array( 'url' => admin_url( 'admin-ajax.php' ) ) );
	return '<form class="contact-form">
		<label>Your name <input name="name" required></label>
		<label>Your email address <input name="email" type="email" required></label>
		<label>Message <textarea name="message" rows="6" required></textarea></label>
		<button class="button">Send</button>
		<p class="contact-answer" hidden></p>
	</form>';
} );

add_action( 'wp_ajax_demo_contact', function () {
	wp_mail( get_option( 'admin_email' ), 'Message from the website', $_POST['message'] . "\n\n" . $_POST['name'], 'From: ' . $_POST['email'] );
	echo 'ok';
	wp_die();
} );
