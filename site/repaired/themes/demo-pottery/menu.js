// Opens and closes the menu on phones. Without JavaScript the menu is simply always there.
const button = document.querySelector( '.menu-button' );
const menu = document.querySelector( '.site-menu' );
button.addEventListener( 'click', () => {
	button.setAttribute( 'aria-expanded', menu.classList.toggle( 'open' ) );
} );
