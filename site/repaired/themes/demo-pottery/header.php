<!doctype html>
<html <?php language_attributes(); ?>>
<head>
<meta charset="<?php bloginfo( 'charset' ); ?>">
<meta name="viewport" content="width=device-width, initial-scale=1">
<script>document.documentElement.classList.add( 'js' )</script>
<?php wp_head(); ?>
</head>
<body <?php body_class(); ?>>
<?php wp_body_open(); ?>
<header class="site-head"><div class="wrap">
	<a class="brand" href="<?php echo esc_url( home_url( '/' ) ); ?>"><?php bloginfo( 'name' ); ?></a>
	<button class="menu-button" aria-expanded="false" aria-controls="site-menu">Menu</button>
	<nav class="site-menu" id="site-menu" aria-label="Main menu"><?php wp_nav_menu( array( 'theme_location' => 'main', 'container' => false ) ); ?></nav>
</div></header>
<main class="wrap">
