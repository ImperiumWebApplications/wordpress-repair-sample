<?php
global $wpdb;
$id    = get_the_ID();
$price = $wpdb->get_var( "SELECT meta_value FROM $wpdb->postmeta WHERE post_id = $id AND meta_key = 'price'" );
$stock = $wpdb->get_var( "SELECT meta_value FROM $wpdb->postmeta WHERE post_id = $id AND meta_key = 'stock'" );
$photo = $wpdb->get_var( "SELECT p.guid FROM $wpdb->posts p JOIN $wpdb->postmeta m ON m.meta_value = p.ID WHERE m.post_id = $id AND m.meta_key = '_thumbnail_id'" );
$file  = $wpdb->get_var( "SELECT f.meta_value FROM $wpdb->postmeta m JOIN $wpdb->postmeta f ON f.post_id = m.meta_value AND f.meta_key = '_wp_attached_file' WHERE m.post_id = $id AND m.meta_key = '_thumbnail_id'" );
$kind  = $wpdb->get_row( "SELECT t.name, tt.term_taxonomy_id AS tt FROM $wpdb->terms t JOIN $wpdb->term_taxonomy tt ON tt.term_id = t.term_id JOIN $wpdb->term_relationships r ON r.term_taxonomy_id = tt.term_taxonomy_id WHERE r.object_id = $id AND tt.taxonomy = 'item_category'" );
$more  = $wpdb->get_var( "SELECT COUNT(*) FROM $wpdb->term_relationships WHERE term_taxonomy_id = {$kind->tt}" );
$dir   = wp_upload_dir();
?>
<a class="card" href="<?php the_permalink(); ?>">
	<img src="<?php echo $dir['baseurl'] . '/' . $file; ?>">
	<h3><?php the_title(); ?></h3>
	<p class="price">$<?php echo $price; ?></p>
	<p><?php echo $stock > 0 ? "$stock in stock" : 'Sold out'; ?> · <?php echo "one of $more " . strtolower( $kind->name ); ?></p>
</a>
