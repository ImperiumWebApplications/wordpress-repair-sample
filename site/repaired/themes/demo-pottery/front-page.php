<?php
get_header();
$new   = new WP_Query( array( 'post_type' => 'item', 'posts_per_page' => 4 ) );
update_post_thumbnail_cache( $new ); // one question to the database for all pictures
?>
<div class="hero">
	<div>
		<h1>Pots for every day</h1>
		<p>Mugs, bowls, plates and vases, thrown and glazed in small batches.</p>
		<a class="button" href="<?php echo esc_url( home_url( '/shop/' ) ); ?>">See the shop</a>
	</div>
	<?php echo get_the_post_thumbnail( $new->posts[0], 'large', array( 'sizes' => '(max-width: 800px) 92vw, 620px', 'loading' => 'eager', 'fetchpriority' => 'high' ) ); ?>
</div>
<h2>New this month</h2>
<div class="grid"><?php while ( $new->have_posts() ) { $new->the_post(); get_template_part( 'item-card' ); } wp_reset_postdata(); ?></div>
<h2>Opening hours</h2>
<table class="hours">
	<tr><td>Tuesday to Friday</td><td>10 am to 6 pm</td></tr>
	<tr><td>Saturday</td><td>10 am to 4 pm</td></tr>
	<tr><td>Sunday and Monday</td><td>Closed</td></tr>
</table>
<?php get_footer();
