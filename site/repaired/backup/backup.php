<?php
// Every night, from the host's scheduler:   15 2 * * *   php backup.php <site folder> <backup folder>
require __DIR__ . '/lib.php';
list( , $site, $store ) = $argv + array( null, null, null );
if ( ! $site || ! $store ) {
	exit( "Usage: php backup.php <site folder> <backup folder outside the public folder>\n" );
}
print_r( make_backup( rtrim( $site, '/' ), rtrim( $store, '/' ), gmdate( 'Y-m-d-His' ) ) );
$names = array_values( array_filter( scandir( $store ), fn( $n ) => preg_match( '/^\d{4}-\d\d-\d\d-\d{6}$/', $n ) ) );
foreach ( array_diff( $names, backups_to_keep( $names ) ) as $old ) {
	empty_folder( "$store/$old" );
	rmdir( "$store/$old" );
}
