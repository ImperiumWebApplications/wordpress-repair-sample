<?php
// Fills the empty WordPress with a made-up pottery shop. Runs once, when the demo is built.
require_once ABSPATH . 'wp-admin/includes/image.php';
require_once ABSPATH . 'wp-admin/includes/plugin.php';
require_once ABSPATH . 'wp-admin/includes/file.php';
require_once ABSPATH . 'wp-admin/includes/media.php';

$items = array(
	array( 'Tall vase', 'Vases', 46, 2, 'For long stems. The dark foot is bare clay.' ),
	array( 'Bottle vase', 'Vases', 42, 3, 'Holds a single branch and looks good without one.' ),
	array( 'Round vase', 'Vases', 56, 1, 'Wide in the middle, so a small bunch looks full.' ),
	array( 'Tapas plate', 'Plates', 14, 10, 'Small enough to put six on one table.' ),
	array( 'Breakfast plate', 'Plates', 22, 5, 'Toast, an egg and room to spare.' ),
	array( 'Dinner plate', 'Plates', 28, 8, 'Slightly raised at the rim, so sauce stays put.' ),
	array( 'Rice bowl', 'Bowls', 16, 12, 'Fits in one hand. The foot stays cool.' ),
	array( 'Soup bowl', 'Bowls', 24, 6, 'Holds a generous half litre.' ),
	array( 'Serving bowl', 'Bowls', 48, 2, 'For salad for four, or fruit.' ),
	array( 'Night mug', 'Mugs', 22, 0, 'Dark blue inside and out.' ),
	array( 'Harbour mug', 'Mugs', 20, 4, 'A round belly that keeps tea warm.' ),
	array( 'Morning mug', 'Mugs', 18, 9, 'Straight sides, a big handle, 300 ml.' ),
);
$made = array();
foreach ( $items as $n => list( $name, $kind, $price, $stock, $text ) ) {
	$term = term_exists( $kind, 'item_category' ) ?: wp_insert_term( $kind, 'item_category' );
	$when = gmdate( 'Y-m-d H:i:s', time() - ( 40 - $n ) * DAY_IN_SECONDS );
	$id   = wp_insert_post( array(
		'post_type' => 'item', 'post_status' => 'publish', 'post_title' => $name, 'post_author' => 1, 'post_date' => $when, 'post_date_gmt' => $when,
		'post_content' => "<!-- wp:paragraph --><p>$text Thrown on the wheel and glazed by hand, so each one is a little different.</p><!-- /wp:paragraph -->",
	), true );
	update_post_meta( $id, 'price', $price );
	update_post_meta( $id, 'stock', $stock );
	wp_set_object_terms( $id, (int) $term['term_id'], 'item_category' );
	$copy = wp_tempnam( sanitize_title( $name ) . '.jpg' );
	copy( '/photos/' . sanitize_title( $name ) . '.jpg', $copy );
	$photo = media_handle_sideload( array( 'name' => sanitize_title( $name ) . '.jpg', 'tmp_name' => $copy ), $id, $name );
	if ( is_wp_error( $photo ) ) {
		throw new Exception( $photo->get_error_message() );
	}
	update_post_meta( $photo, '_wp_attachment_image_alt', $name );
	set_post_thumbnail( $id, $photo );
	$made[] = $id;
}

$page = function ( $title, $content ) {
	return wp_insert_post( array( 'post_type' => 'page', 'post_status' => 'publish', 'post_title' => $title, 'post_content' => $content, 'post_author' => 1 ) );
};
$front   = $page( 'Welcome', '' );
$about   = $page( 'About', "<!-- wp:paragraph --><p>Demo Pottery is a made-up shop. It exists to show how I repair a WordPress site.</p><!-- /wp:paragraph -->\n<!-- wp:paragraph --><p>The pictures are drawn by a program, and nothing here is for sale.</p><!-- /wp:paragraph -->" );
$contact = $page( 'Contact', "<!-- wp:paragraph --><p>Do you have a question about an item, or would you like a set? Write to us.</p><!-- /wp:paragraph -->\n<!-- wp:shortcode -->[demo_contact]<!-- /wp:shortcode -->" );
update_option( 'show_on_front', 'page' );
update_option( 'page_on_front', $front );
update_option( 'blogdescription', 'A made-up shop for a repair sample' );
update_option( 'posts_per_page', 12 );
wp_delete_post( 1, true );
wp_delete_post( 2, true );

$menu = wp_create_nav_menu( 'Main' );
wp_update_nav_menu_item( $menu, 0, array( 'menu-item-title' => 'Shop', 'menu-item-url' => home_url( '/shop/' ), 'menu-item-status' => 'publish' ) );
foreach ( array( 'Mugs', 'Bowls', 'Plates', 'Vases' ) as $kind ) {
	wp_update_nav_menu_item( $menu, 0, array( 'menu-item-title' => $kind, 'menu-item-url' => home_url( '/kind/' . strtolower( $kind ) . '/' ), 'menu-item-status' => 'publish' ) );
}
foreach ( array( $about, $contact ) as $id ) {
	wp_update_nav_menu_item( $menu, 0, array( 'menu-item-object-id' => $id, 'menu-item-object' => 'page', 'menu-item-type' => 'post_type', 'menu-item-status' => 'publish' ) );
}
set_theme_mod( 'nav_menu_locations', array( 'main' => $menu ) );
update_option( 'demo_notice_text', 'Closed on Monday 4 January. Orders go out again on Tuesday.' );

// Part of fault 4: a slider plugin was removed long ago, but its saved pages are still read on every visit.
global $wpdb;
$rows = 2400;
for ( $i = 0; $i < $rows; $i++ ) {
	$wpdb->insert( $wpdb->options, array( 'option_name' => "old_slider_cache_$i", 'option_value' => str_repeat( md5( "slide $i" ), 45 ), 'autoload' => 'on' ) );
}
wp_cache_flush();
flush_rewrite_rules( false );
done( array( 'items' => count( $made ), 'photos' => count( get_posts( array( 'post_type' => 'attachment', 'numberposts' => -1 ) ) ), 'leftovers' => $rows ) );
