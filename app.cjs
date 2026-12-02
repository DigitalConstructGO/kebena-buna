/**
 * cPanel's startup file. Its Node loader (Passenger, or LiteSpeed's lsnode) `require()`s the file
 * it is given, and `server.js` is an ES module with a top-level `await`, which `require()` cannot
 * load. This one can, and hands over to it; Passenger waits for the `listen()` inside.
 */
import('./server.js').catch((err) => {
	console.error(err);
	process.exit(1);
});
