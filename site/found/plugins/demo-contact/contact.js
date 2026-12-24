document.querySelectorAll( '.contact-form' ).forEach( function ( form ) {
	form.addEventListener( 'submit', function ( event ) {
		event.preventDefault();
		var data = new FormData( form );
		data.append( 'action', 'demo_contact' );
		fetch( demoContact.url, { method: 'POST', body: data, credentials: 'same-origin' } );
		var answer = form.querySelector( '.contact-answer' );
		answer.textContent = 'Thank you! We will write back within a day.';
		answer.hidden = false;
		form.reset();
	} );
} );
