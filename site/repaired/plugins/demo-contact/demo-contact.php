<?php
/**
 * Plugin Name: Demo Contact
 * Description: A contact form that keeps every message, also when the email can't be sent.
 * Version: 1.1
 * License: GPL-2.0-or-later
 */
defined( 'ABSPATH' ) || exit;

const DEMO_CONTACT_KEEP_DAYS   = 90; // messages are personal data, so they don't stay for ever
const DEMO_CONTACT_MAILS_HOUR  = 20; // a flood of spam fills the list, not the mailbox

// Messages in the dashboard, for people who may manage the site.
add_action( 'init', function () {
	$rights = array( 'edit_post', 'read_post', 'delete_post', 'edit_posts', 'edit_others_posts', 'publish_posts', 'read_private_posts', 'delete_posts', 'create_posts' );
	register_post_type( 'demo_message', array(
		'labels'       => array( 'name' => 'Messages', 'singular_name' => 'Message', 'edit_item' => 'Message' ),
		'public'       => false,
		'show_ui'      => true,
		'show_in_rest' => false,
		'menu_icon'    => 'dashicons-email',
		'supports'     => array( 'title', 'editor' ),
		'capabilities' => array_fill_keys( $rights, 'manage_options' ),
		'map_meta_cap' => false,
	) );
	if ( ! wp_next_scheduled( 'demo_contact_tidy' ) ) {
		wp_schedule_event( time(), 'daily', 'demo_contact_tidy' );
	}
} );
register_deactivation_hook( __FILE__, fn() => wp_clear_scheduled_hook( 'demo_contact_tidy' ) );
add_action( 'demo_contact_tidy', function () {
	$old = get_posts( array( 'post_type' => 'demo_message', 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids', 'date_query' => array( array( 'before' => DEMO_CONTACT_KEEP_DAYS . ' days ago' ) ) ) );
	array_map( fn( $id ) => wp_delete_post( $id, true ), $old );
} );
add_filter( 'manage_demo_message_posts_columns', fn( $columns ) => $columns + array( 'mailed' => 'Email' ) );
add_action( 'manage_demo_message_posts_custom_column', function ( $column, $id ) {
	if ( 'mailed' === $column ) {
		$words = array( 'yes' => 'Sent', 'no' => 'Not sent', 'spam' => 'Looks like spam', 'held' => 'Held back: too many at once' );
		echo esc_html( $words[ get_post_meta( $id, 'mailed', true ) ] ?? '' );
	}
}, 10, 2 );
add_action( 'admin_notices', function () {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	$lost = get_posts( array( 'post_type' => 'demo_message', 'post_status' => 'private', 'numberposts' => -1, 'fields' => 'ids', 'meta_key' => 'mailed', 'meta_value' => 'no' ) );
	if ( $lost ) {
		printf( '<div class="notice notice-error"><p>%s <a href="%s">Read them here.</a></p></div>', esc_html( count( $lost ) . ' message(s) from the website could not be sent to you by email.' ), esc_url( admin_url( 'edit.php?post_type=demo_message' ) ) );
	}
} );

// The form is sent to the page it stands on. It needs no JavaScript, and it works for everybody, signed in or not.
// It carries no nonce: a stranger may write to a shop, and a cached page would hand out an old one.
add_action( 'template_redirect', function () {
	if ( ! isset( $_POST['contact_message'] ) ) {
		return;
	}
	$in = demo_contact_input();
	if ( $in['wrong'] ) {
		return; // the form comes back with what was typed and says what is missing
	}
	$id = wp_insert_post( array( 'post_type' => 'demo_message', 'post_status' => 'private', 'post_title' => $in['name'] . ' <' . $in['email'] . '>', 'post_content' => $in['message'] ), true );
	if ( is_wp_error( $id ) ) {
		$GLOBALS['demo_contact_failed'] = true;
		return;
	}
	$sent = (int) get_transient( 'demo_contact_hour' );
	if ( $in['trap'] ) {
		$mailed = 'spam';
	} elseif ( $sent >= DEMO_CONTACT_MAILS_HOUR ) {
		$mailed = 'held';
	} else {
		set_transient( 'demo_contact_hour', $sent + 1, HOUR_IN_SECONDS );
		// The sender is the shop itself. Mail that claims to come from the visitor's address is refused by many mailboxes.
		$headers = array( 'From: ' . get_bloginfo( 'name' ) . ' <' . get_option( 'demo_contact_from', get_option( 'admin_email' ) ) . '>', 'Reply-To: ' . $in['email'] );
		$mailed  = wp_mail( get_option( 'admin_email' ), 'Message from ' . $in['name'], $in['message'] . "\n\n" . $in['name'] . "\n" . $in['email'], $headers ) ? 'yes' : 'no';
	}
	update_post_meta( $id, 'mailed', $mailed );
	wp_safe_redirect( add_query_arg( 'message', 'received', get_permalink() ) . '#contact-form', 303 );
	exit;
} );

function demo_contact_input() {
	$raw = wp_unslash( $_POST );
	$get = fn( $key ) => is_string( $raw[ $key ] ?? null ) ? $raw[ $key ] : '';
	$in  = array(
		'name'    => sanitize_text_field( $get( 'contact_name' ) ),
		'email'   => sanitize_text_field( $get( 'contact_email' ) ), // checked below, not repaired: a repaired address may belong to somebody else
		'message' => trim( sanitize_textarea_field( $get( 'contact_message' ) ) ),
		'trap'    => '' !== $get( 'contact_website' ),
		'wrong'   => array(),
	);
	if ( '' === $in['name'] ) {
		$in['wrong'][] = 'your name';
	}
	if ( ! is_email( $in['email'] ) ) {
		$in['wrong'][] = 'an email address we can answer to';
	}
	if ( '' === $in['message'] ) {
		$in['wrong'][] = 'your message';
	}
	return $in;
}

add_shortcode( 'demo_contact', function () {
	$answer = '';
	$in     = array( 'name' => '', 'email' => '', 'message' => '', 'wrong' => array() );
	if ( isset( $_POST['contact_message'] ) ) {
		$in     = demo_contact_input();
		$answer = empty( $GLOBALS['demo_contact_failed'] ) ? 'Please add ' . implode( ' and ', $in['wrong'] ) . '.' : 'Sorry, your message could not be saved. Please try again in a few minutes.';
	} elseif ( 'received' === ( $_GET['message'] ?? '' ) ) {
		return '<p class="contact-answer" id="contact-form" role="status">Thank you, we have your message. We will write back within a day.</p>';
	} elseif ( isset( $_GET['item'] ) && is_string( $_GET['item'] ) ) {
		$in['message'] = 'About: ' . sanitize_text_field( wp_unslash( $_GET['item'] ) ) . "\n";
	}
	return '<form class="contact-form" id="contact-form" method="post" action="' . esc_url( get_permalink() ) . '#contact-form">'
		. ( $answer ? '<p class="contact-answer is-wrong" role="alert">' . esc_html( $answer ) . '</p>' : '' )
		. '<label>Your name <input name="contact_name" autocomplete="name" required value="' . esc_attr( $in['name'] ) . '"></label>
		<label>Your email address <input name="contact_email" type="email" autocomplete="email" required value="' . esc_attr( $in['email'] ) . '"></label>
		<label>Message <textarea name="contact_message" rows="6" required>' . esc_textarea( $in['message'] ) . '</textarea></label>
		<label class="contact-trap" aria-hidden="true">Leave this empty <input name="contact_website" tabindex="-1" autocomplete="off"></label>
		<button class="button">Send</button>
	</form>';
} );
