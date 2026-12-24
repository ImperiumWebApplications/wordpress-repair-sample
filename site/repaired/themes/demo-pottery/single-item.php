<?php
get_header();
the_post();
?>
<div class="one-item">
	<?php the_post_thumbnail( 'large', array( 'sizes' => '(max-width: 800px) 92vw, 700px', 'loading' => 'eager', 'fetchpriority' => 'high' ) ); ?>
	<div>
		<h1><?php the_title(); ?></h1>
		<p class="price">$<?php echo esc_html( get_post_meta( get_the_ID(), 'price', true ) ); ?></p>
		<?php the_content(); ?>
		<a class="button" href="<?php echo esc_url( home_url( '/contact/?item=' . rawurlencode( get_the_title() ) ) ); ?>">Ask about this item</a>
	</div>
</div>
<?php get_footer();
