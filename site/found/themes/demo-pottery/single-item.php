<?php
get_header();
the_post();
?>
<div class="one-item">
	<img src="<?php echo wp_get_attachment_url( get_post_thumbnail_id() ); ?>">
	<div>
		<h1><?php the_title(); ?></h1>
		<p class="price">$<?php echo get_post_meta( get_the_ID(), 'price', true ); ?></p>
		<?php the_content(); ?>
		<a class="button" href="<?php echo esc_url( home_url( '/contact/?item=' . rawurlencode( get_the_title() ) ) ); ?>">Ask about this item</a>
	</div>
</div>
<?php get_footer();
