<?php
// WordPress has already fetched prices, stock and categories for the whole list, so none of this asks the database again.
$price = get_post_meta( get_the_ID(), 'price', true );
$stock = (int) get_post_meta( get_the_ID(), 'stock', true );
$kinds = get_the_terms( get_the_ID(), 'item_category' );
$line  = $stock > 0 ? "$stock in stock" : 'Sold out';
if ( $kinds && ! is_wp_error( $kinds ) ) {
	$line .= ' · one of ' . $kinds[0]->count . ' ' . strtolower( $kinds[0]->name );
}
?>
<a class="card" href="<?php the_permalink(); ?>">
	<?php the_post_thumbnail( 'medium_large', array( 'sizes' => '(max-width: 600px) 44vw, (max-width: 1000px) 30vw, 268px' ) ); ?>
	<h3><?php the_title(); ?></h3>
	<p class="price">$<?php echo esc_html( $price ); ?></p>
	<p><?php echo esc_html( $line ); ?></p>
</a>
