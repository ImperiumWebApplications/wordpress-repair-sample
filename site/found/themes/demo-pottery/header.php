<!doctype html>
<html <?php language_attributes(); ?>>
<head>
<meta charset="<?php bloginfo( 'charset' ); ?>">
<meta name="viewport" content="width=device-width, initial-scale=1">
<?php wp_head(); ?>
</head>
<body <?php body_class(); ?>>
<?php wp_body_open(); ?>
<header class="site-head"><div class="wrap">
	<a class="brand" href="<?php echo esc_url( home_url( '/' ) ); ?>"><?php bloginfo( 'name' ); ?></a>
	<button class="menu-button">Menu</button>
	<nav class="site-menu"><?php wp_nav_menu( array( 'theme_location' => 'main', 'container' => false ) ); ?></nav>
</div></header>
<main class="wrap">
