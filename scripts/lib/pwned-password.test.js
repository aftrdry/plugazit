// pwned-password.js is a classic browser script (window.PlugAzitPwned): load it in a vm.
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { webcrypto } from 'crypto';
import { fileURLToPath } from 'url';
import { makeChecker } from './test-helpers.js';

const { eq, done } = makeChecker();
const here = path.dirname(fileURLToPath(import.meta.url));
const sandbox = { TextEncoder, Uint8Array, AbortController, setTimeout, clearTimeout, crypto: webcrypto };
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.runInNewContext(fs.readFileSync(path.join(here, '..', '..', 'pwned-password.js'), 'utf8'), sandbox);
const P = sandbox.PlugAzitPwned;
const plain = v => JSON.parse(JSON.stringify(v));

// SHA-1("password") = 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8
eq('sha1 of "password"', await P.sha1Hex('password', webcrypto.subtle), '5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8');

const body = '1E4C9B93F3F0682250B6CF8331B7EE68FD8:52256179\r\n0018A45C4D1DEF81644B54AB7F969B88D65:0\r\nAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA:3';
eq('countInRange finds suffix', P.countInRange(body, '1e4c9b93f3f0682250b6cf8331b7ee68fd8'), 52256179);
eq('countInRange padding row counts as 0', P.countInRange(body, '0018A45C4D1DEF81644B54AB7F969B88D65'), 0);
eq('countInRange missing suffix', P.countInRange(body, 'BBBB'), 0);

let seenUrl = null;
const fakeFetch = (text, ok = true) => async (url) => { seenUrl = url; return { ok, text: async () => text }; };

eq('pwned password blocked', plain(await P.checkPassword('password', { fetch: fakeFetch(body) })), { status: 'pwned', count: 52256179 });
eq('only 5-char prefix is sent', seenUrl, 'https://api.pwnedpasswords.com/range/5BAA6');
eq('clean password ok', plain(await P.checkPassword('password', { fetch: fakeFetch('AAAA:1') })), { status: 'ok' });
eq('HTTP error -> unknown', plain(await P.checkPassword('password', { fetch: fakeFetch('', false) })), { status: 'unknown' });
eq('network error -> unknown', plain(await P.checkPassword('password', { fetch: async () => { throw new Error('offline'); } })), { status: 'unknown' });
eq('timeout -> unknown', plain(await P.checkPassword('password', {
  timeoutMs: 20,
  fetch: (url, opts) => new Promise((_, reject) => opts.signal.addEventListener('abort', () => reject(new Error('aborted'))))
})), { status: 'unknown' });
eq('empty password -> unknown', plain(await P.checkPassword('', { fetch: fakeFetch(body) })), { status: 'unknown' });

done();
