<?php
/**
 * Plugin Name: Demo Catalogue
 * Description: Items with a price and a stock count, sorted into categories.
 * Version: 1.0
 * License: GPL-2.0-or-later
 */
defined( 'ABSPATH' ) || exit;

add_action( 'init', function () {
	register_post_type( 'item', array(
		'labels'       => array( 'name' => 'Items', 'singular_name' => 'Item', 'add_new_item' => 'Add item', 'edit_item' => 'Edit item' ),
		'public'       => true,
		'has_archive'  => 'shop',
		'menu_icon'    => 'dashicons-cart',
		'supports'     => array( 'title', 'editor', 'thumbnail', 'custom-fields' ),
		'show_in_rest' => true,
		'rest_base'    => 'items',
	) );
	register_taxonomy( 'item_category', 'item', array(
		'label'             => 'Categories',
		'hierarchical'      => true,
		'show_in_rest'      => true,
		'show_admin_column' => true,
		'rewrite'           => array( 'slug' => 'kind' ),
	) );
	$may_edit = function ( $allowed, $key, $post_id ) {
		return current_user_can( 'edit_post', $post_id );
	};
	register_post_meta( 'item', 'price', array( 'type' => 'number', 'single' => true, 'show_in_rest' => true, 'auth_callback' => $may_edit ) );
	register_post_meta( 'item', 'stock', array( 'type' => 'integer', 'single' => true, 'show_in_rest' => true, 'auth_callback' => $may_edit ) );
} );
