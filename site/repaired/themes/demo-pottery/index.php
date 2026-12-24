<?php
// The shop, the categories and the search all look the same: a title and a grid of items.
get_header();
update_post_thumbnail_cache(); // one question to the database for all pictures
$title = is_search() ? 'Search: ' . get_search_query() : ( is_tax() ? single_term_title( '', false ) : 'Shop' );
?>
<h1><?php echo esc_html( $title ); ?></h1>
<div class="grid"><?php while ( have_posts() ) { the_post(); if ( 'item' === get_post_type() ) { get_template_part( 'item-card' ); } } ?></div>
<?php if ( ! have_posts() && ! $wp_query->post_count ) { echo '<p>Nothing found.</p>'; } ?>
<?php get_footer();
