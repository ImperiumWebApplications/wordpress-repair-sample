<?php
defined( 'ABSPATH' ) || exit;

add_action( 'after_setup_theme', function () {
	add_theme_support( 'title-tag' );
	add_theme_support( 'post-thumbnails' );
	register_nav_menus( array( 'main' => 'Main menu' ) );
} );
add_action( 'wp_enqueue_scripts', function () {
	$version = wp_get_theme()->get( 'Version' ); // a new version number makes browsers fetch the new files
	wp_enqueue_style( 'demo-pottery', get_stylesheet_uri(), array(), $version );
	wp_enqueue_script( 'demo-pottery', get_template_directory_uri() . '/menu.js', array(), $version, array( 'strategy' => 'defer' ) );
} );
// Four pictures are in view when the shop opens, so four load at once. The others wait until somebody scrolls to them.
add_filter( 'wp_omit_loading_attr_threshold', fn() => 4 );
