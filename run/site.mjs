// One WordPress folder as a running site: pages over HTTP, PHP code for the tests, and a mailbox.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { PHPRequestHandler, inferMimeType } from '@php-wasm/universal';
import { startPhp, ROOT } from './php.mjs';

export const HOME = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CORE = path.join(HOME, 'downloads/wordpress-7.2/wordpress');

/** Copies a folder without using more disk space (macOS shares the blocks until something changes). */
export const clone = (from, to) => fs.cpSync(from, to, { recursive: true, mode: fs.constants.COPYFILE_FICLONE });

/** An empty site: WordPress as downloaded, the settings, and the small database that lives in one file. */
export function emptySite(folder) {
  fs.rmSync(folder, { recursive: true, force: true });
  clone(CORE, folder);
  const content = path.join(folder, 'wp-content');
  clone(path.join(HOME, 'vendor-from-runner/sqlite-database-integration'), path.join(content, 'mu-plugins/sqlite-database-integration'));
  const dropIn = fs.readFileSync(path.join(content, 'mu-plugins/sqlite-database-integration/db.copy'), 'utf8')
    .replaceAll('{SQLITE_IMPLEMENTATION_FOLDER_PATH}', `${ROOT}/wp-content/mu-plugins/sqlite-database-integration`)
    .replace(/\/\/ Activate the SQLite Database Integration plugin[\s\S]*$/, '');
  fs.writeFileSync(path.join(content, 'db.php'), dropIn);
  fs.mkdirSync(path.join(content, 'database'), { recursive: true });
  // The site can't call itself here. WordPress tries that twice while it is installed and would wait five seconds each time.
  fs.writeFileSync(path.join(content, 'mu-plugins/demo-runner.php'), "<?php\n// Only for this demo, see run/site.mjs.\nadd_filter( 'block_local_requests', '__return_true' );\n");
  const keys = ['AUTH_KEY', 'SECURE_AUTH_KEY', 'LOGGED_IN_KEY', 'NONCE_KEY', 'AUTH_SALT', 'SECURE_AUTH_SALT', 'LOGGED_IN_SALT', 'NONCE_SALT']
    .map((k) => `define( '${k}', '${crypto.randomBytes(32).toString('hex')}' );`).join('\n');
  fs.writeFileSync(path.join(folder, 'wp-config.php'), fs.readFileSync(path.join(HOME, 'run/wp-config.php'), 'utf8').replace('/*KEYS*/', keys));
}

export async function openSite(folder, { port = 0, mounts = {} } = {}) {
  const mails = []; const refused = []; let mailWorks = true;
  const php = await startPhp(folder, { onMail: (m) => mails.push(m), mailWorks: (m) => { if (!mailWorks) refused.push(m); return mailWorks; }, mounts });
  let handler, url;
  const server = http.createServer(async (req, res) => {
    try {
      const at = new URL(req.url, url);
      const file = path.join(folder, decodeURIComponent(at.pathname));
      // Pictures, styles and scripts come straight from the folder, as a web server would do it.
      if (file.startsWith(folder + path.sep) && !/\.php$|\/\.|\.sqlite/.test(file) && fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
        const body = fs.readFileSync(file);
        res.writeHead(200, { 'content-type': inferMimeType(file), 'content-length': body.length });
        return res.end(body);
      }
      const chunks = []; for await (const c of req) chunks.push(c);
      const r = await handler.request({ method: req.method, url: req.url, headers: { ...req.headers, host: at.host }, body: chunks.length ? new Uint8Array(Buffer.concat(chunks)) : undefined });
      const headers = Object.fromEntries(Object.entries(r.headers).filter(([k]) => k !== 'x-powered-by'));
      res.writeHead(r.httpStatusCode, headers); res.end(Buffer.from(r.bytes));
    } catch (error) { res.writeHead(500, { 'content-type': 'text/plain' }); res.end('The runner failed: ' + (error?.stack ?? error)); }
  });
  await new Promise((ok, no) => server.once('error', no).listen(port, '127.0.0.1', ok));
  url = `http://127.0.0.1:${server.address().port}`;
  handler = new PHPRequestHandler({ php, documentRoot: ROOT, absoluteUrl: url, cookieStore: false,
    getFileNotFoundAction: () => ({ type: 'internal-redirect', uri: '/index.php' }) });

  /** Runs PHP code inside WordPress and returns what it hands back with done($value). */
  const wp = async (code, { load = true } = {}) => {
    const r = await php.run({ code: `<?php $_SERVER['HTTP_HOST'] = '${new URL(url).host}'; $_SERVER['REQUEST_URI'] = '/'; $_SERVER['REQUEST_METHOD'] = 'GET'; $_SERVER['SERVER_PROTOCOL'] = 'HTTP/1.1';
function done( $v ) { echo "\\n<<<DONE" . json_encode( $v, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ) . "DONE>>>"; }
${load ? `require_once '${ROOT}/wp-load.php';` : ''}
${code}` });
    const m = r.text.match(/<<<DONE([\s\S]*)DONE>>>/);
    if (!m || r.exitCode !== 0) throw new Error(`PHP: exit ${r.exitCode}\n${r.text.slice(-1500)}\n${r.errors.slice(-1500)}\n${phpErrors().slice(-1500)}`);
    return JSON.parse(m[1]);
  };
  const phpErrors = () => { try { return php.readFileAsText('/tmp/php-errors.log'); } catch { return ''; } };
  const close = async () => { server.closeAllConnections?.(); await new Promise((ok) => server.close(ok)); try { php.exit(); } catch { /* it ends with an exit code */ } };
  return { folder, url, php, wp, mails, refused, phpErrors, close, breakMail: (b) => { mailWorks = !b; } };
}

/** A visitor with their own cookies. */
export function visitor(site) {
  const jar = new Map();
  const go = async (where, { form, headers = {}, follow = true } = {}) => {
    const started = performance.now();
    const r = await fetch(new URL(where, site.url), { method: form ? 'POST' : 'GET', redirect: 'manual',
      headers: { ...(jar.size ? { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') } : {}), ...headers },
      body: form ? new URLSearchParams(form) : undefined });
    for (const c of r.headers.getSetCookie()) { const [, k, v] = c.match(/^([^=]+)=([^;]*)/); /expires=thu, 01.jan.1970|max-age=0/i.test(c) || v === '' ? jar.delete(k) : jar.set(k, v); }
    const text = await r.text();
    const to = r.headers.get('location');
    if (follow && to && r.status >= 300 && r.status < 400) return go(new URL(to, new URL(where, site.url)).href, { headers });
    return { status: r.status, text, location: to, ms: performance.now() - started, headers: r.headers, url: new URL(where, site.url).href };
  };
  const signIn = async (name = 'owner', password = 'demo-pass-1') => {
    await go('/wp-login.php');
    const r = await go('/wp-login.php', { form: { log: name, pwd: password, 'wp-submit': 'Log In', testcookie: '1' }, follow: false });
    return r.status === 302 && [...jar.keys()].some((k) => k.startsWith('wordpress_logged_in_'));
  };
  return { go, signIn, jar };
}
