<?php
/**
 * Backup and way back for one small WordPress site. It doesn't load WordPress, so it also works while the site is broken.
 * This demo keeps its database in one SQLite file. At a host with MySQL the database part is a mysqldump instead.
 */

const LEFT_OUT = array( 'wp-content/database/', 'wp-content/upgrade/', 'wp-content/upgrade-temp-backup/', 'wp-content/cache/' );

function site_files( $site ) {
	$files = array( 'wp-config.php' );
	$walk  = new RecursiveIteratorIterator( new RecursiveDirectoryIterator( "$site/wp-content", FilesystemIterator::SKIP_DOTS ) );
	foreach ( $walk as $file ) {
		$name = substr( $file->getPathname(), strlen( $site ) + 1 );
		foreach ( LEFT_OUT as $skip ) {
			if ( str_starts_with( $name, $skip ) ) {
				continue 2;
			}
		}
		$files[] = $name;
	}
	sort( $files );
	return $files;
}

/** Every table with its number of rows and one checksum over all of them. */
function table_list( $database ) {
	$db   = new PDO( "sqlite:$database", null, null, array( PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION ) );
	$list = array();
	foreach ( $db->query( "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name" )->fetchAll( PDO::FETCH_COLUMN ) as $table ) {
		$sum  = hash_init( 'sha256' );
		$rows = 0;
		$all  = array();
		foreach ( $db->query( 'SELECT * FROM "' . $table . '"', PDO::FETCH_NUM ) as $row ) {
			$all[] = hash( 'sha256', serialize( $row ), true );
			++$rows;
		}
		sort( $all ); // the order of the rows doesn't matter
		foreach ( $all as $one ) {
			hash_update( $sum, $one );
		}
		$list[ $table ] = array( 'rows' => $rows, 'sum' => hash_final( $sum ) );
	}
	return $list;
}

function make_backup( $site, $store, $name ) {
	if ( str_starts_with( realpath( $store ) . '/', realpath( $site ) . '/' ) ) {
		throw new Exception( 'The backup folder must lie outside the public folder of the site.' );
	}
	$to = "$store/$name";
	if ( file_exists( $to ) || ! mkdir( "$to.part", 0700 ) ) {
		throw new Exception( "This backup exists already: $name" );
	}
	// A copy the database makes itself, so it is whole even while somebody writes.
	$db = new PDO( "sqlite:$site/wp-content/database/.ht.sqlite", null, null, array( PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION ) );
	$db->exec( 'VACUUM INTO ' . $db->quote( "$to.part/database.sqlite" ) );
	$db  = null;
	$zip = new ZipArchive();
	$zip->open( "$to.part/files.zip", ZipArchive::CREATE );
	$files = array();
	foreach ( site_files( $site ) as $file ) {
		$files[ $file ] = hash_file( 'sha256', "$site/$file" );
		$zip->addFile( "$site/$file", $file );
		if ( preg_match( '/\.(jpe?g|png|webp|avif|gif|zip|mp4)$/i', $file ) ) {
			$zip->setCompressionName( $file, ZipArchive::CM_STORE );
		}
	}
	if ( ! $zip->close() ) {
		throw new Exception( 'The files could not be packed.' );
	}
	$list = array( 'made' => $name, 'tables' => table_list( "$to.part/database.sqlite" ), 'files' => $files );
	file_put_contents( "$to.part/list.json", json_encode( $list, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES ) );
	rename( "$to.part", $to ); // only a finished backup gets its real name
	return array( 'name' => $name, 'files' => count( $files ), 'tables' => count( $list['tables'] ), 'rows' => array_sum( array_column( $list['tables'], 'rows' ) ), 'bytes' => filesize( "$to/files.zip" ) + filesize( "$to/database.sqlite" ) );
}

/**
 * Puts a backup back. With $only (for example "wp-content/plugins/demo-notice-bar") just that folder returns,
 * and everything that was written to the database since then stays.
 */
function restore_backup( $backup, $site, $only = null ) {
	$zip = new ZipArchive();
	if ( true !== $zip->open( "$backup/files.zip", ZipArchive::RDONLY ) ) {
		throw new Exception( 'The backup cannot be opened.' );
	}
	$names = array();
	for ( $i = 0; $i < $zip->numFiles; $i++ ) {
		$name = $zip->getNameIndex( $i );
		if ( ( null === $only || str_starts_with( $name, rtrim( $only, '/' ) . '/' ) ) && ! str_contains( $name, '..' ) ) {
			$names[] = $name;
		}
	}
	if ( ! $names ) {
		throw new Exception( "The backup holds nothing under $only." );
	}
	empty_folder( $site . '/' . ( $only ?? 'wp-content' ) ); // so nothing of the broken version stays behind
	if ( ! $zip->extractTo( $site, $names ) ) {
		throw new Exception( 'The files could not be unpacked.' );
	}
	if ( null === $only ) {
		mkdir( "$site/wp-content/database", 0700, true );
		copy( "$backup/database.sqlite", "$site/wp-content/database/.ht.sqlite" );
	}
	return count( $names );
}

function empty_folder( $folder ) {
	if ( ! is_dir( $folder ) ) {
		return;
	}
	$walk = new RecursiveIteratorIterator( new RecursiveDirectoryIterator( $folder, FilesystemIterator::SKIP_DOTS ), RecursiveIteratorIterator::CHILD_FIRST );
	foreach ( $walk as $item ) {
		$item->isDir() && ! $item->isLink() ? rmdir( $item->getPathname() ) : unlink( $item->getPathname() );
	}
}

/** Compares a site with a backup, row by row and file by file. An empty answer means that they are the same. */
function differences( $backup, $site ) {
	$list = json_decode( file_get_contents( "$backup/list.json" ), true );
	$now  = table_list( "$site/wp-content/database/.ht.sqlite" );
	$out  = array();
	foreach ( $list['tables'] + $now as $table => $x ) {
		if ( ( $list['tables'][ $table ] ?? null ) !== ( $now[ $table ] ?? null ) ) {
			$out[] = "table $table";
		}
	}
	$files = site_files( $site );
	foreach ( array_unique( array_merge( array_keys( $list['files'] ), $files ) ) as $file ) {
		if ( ! isset( $list['files'][ $file ] ) || ! is_file( "$site/$file" ) || hash_file( 'sha256', "$site/$file" ) !== $list['files'][ $file ] ) {
			$out[] = "file $file";
		}
	}
	return $out;
}

/** Which backups stay: the last seven, and after that one a week for four more weeks. */
function backups_to_keep( array $names ) {
	rsort( $names );
	$keep  = array_slice( $names, 0, 7 );
	$weeks = array();
	foreach ( array_slice( $names, 7 ) as $name ) {
		$week = ( new DateTime( substr( $name, 0, 10 ) ) )->format( 'o-W' );
		if ( count( $weeks ) < 4 && ! isset( $weeks[ $week ] ) ) {
			$weeks[ $week ] = $name;
		}
	}
	return array_merge( $keep, array_values( $weeks ) );
}
