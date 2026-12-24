<?php
// The way back:   php restore.php <one backup> <site folder> [only this folder, for example wp-content/plugins/demo-notice-bar]
require __DIR__ . '/lib.php';
list( , $backup, $site, $only ) = $argv + array( null, null, null, null );
if ( ! $backup || ! $site ) {
	exit( "Usage: php restore.php <one backup> <site folder> [only this folder]\n" );
}
echo restore_backup( rtrim( $backup, '/' ), rtrim( $site, '/' ), $only ), " file(s) are back.\n";
if ( null === $only ) {
	$left = differences( $backup, $site );
	echo $left ? "NOT the same as the backup:\n" . implode( "\n", $left ) . "\n" : "Compared with the backup: the same rows and the same files.\n";
}
