// Opens the menu on phones.
$( document ).ready( function () {
	$( '.menu-button' ).on( 'click', function () {
		$( '.site-menu' ).toggleClass( 'open' );
	} );
} );
