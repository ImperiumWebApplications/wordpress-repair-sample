// Runs one WordPress folder with PHP 8.4 inside Node: no web server, no PHP on the Mac.
// Nothing here reaches the internet. PHP may believe that a connection is open, but none leaves
// this program (tried on 24 December 2026 with fsockopen and curl against a listener: 0 arrived).
import path from 'node:path';
import { PHP, PHPRequestHandler, loadPHPRuntime, setPhpIniEntries } from '@php-wasm/universal';
import { getPHPLoaderModule } from '@php-wasm/node-8-4';
import { createSpawnHandler } from '@php-wasm/util';

export const ROOT = '/site';

/** Starts PHP with a folder of this Mac as its site. Mail is not sent: each message goes to onMail. */
export async function startPhp(folder, { onMail = () => {}, mailWorks = () => true, mounts = {} } = {}) {
  const php = new PHP(await loadPHPRuntime(await getPHPLoaderModule(), {
    quit(code, error) { throw error; },
  }));
  await php.setSapiName('cgi-fcgi');
  await setPhpIniEntries(php, {
    memory_limit: '256M', max_execution_time: '0', display_errors: '0', log_errors: '1',
    error_log: '/tmp/php-errors.log', upload_max_filesize: '16M', post_max_size: '20M',
    sendmail_path: '/usr/sbin/sendmail -t -i', allow_url_fopen: '0', disable_functions: '',
  });
  for (const [at, root] of Object.entries({ [ROOT]: folder, ...mounts })) {
    await php.mount(at, async (_php, FS) => {
      FS.mkdirTree(at);
      FS.mount(FS.filesystems.NODEFS, { root: path.resolve(root) }, at);
      return () => FS.unmount(at);
    });
  }
  // The stand-in for the host's mail program: it hands every message to the test instead of sending it.
  await php.setSpawnHandler(createSpawnHandler((command, proc) => new Promise((done) => {
    if (!/sendmail/.test(command[0])) { proc.notifySpawn(); proc.exit(127); return done(); }
    let text = '';
    proc.notifySpawn();
    proc.on('stdin', (data) => { text += Buffer.from(data).toString('utf8'); });
    let ended = false;
    const end = () => {
      if (ended) return; ended = true;
      const ok = mailWorks(text);
      if (ok) onMail(text);
      proc.exit(ok ? 0 : 69); done(); // 69: not available. PHP takes 75, try again later, for sent
    };
    proc.on('stdin-end', end);
    proc.on('close', end);
    setTimeout(end, 150);
  })));
  return php;
}
