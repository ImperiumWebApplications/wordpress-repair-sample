<?php
defined( 'ABSPATH' ) || exit;

add_action( 'after_setup_theme', function () {
	add_theme_support( 'title-tag' );
	add_theme_support( 'post-thumbnails' );
	register_nav_menus( array( 'main' => 'Main menu' ) );
} );
add_action( 'wp_enqueue_scripts', function () {
	wp_enqueue_style( 'demo-pottery', get_stylesheet_uri(), array(), '1.0' );
	wp_enqueue_script( 'demo-pottery', get_template_directory_uri() . '/menu.js', array( 'jquery' ), '1.0', true );
} );
