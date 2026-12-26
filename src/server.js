import { randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { page } from './page.js';

/** The address other devices in the same network can reach. Virtual adapters come last. */
export function lanAddress(nets = os.networkInterfaces()) {
  const all = Object.entries(nets).flatMap(([name, list]) => list.filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')).map((a) => ({ name, address: a.address })));
  const score = ({ name, address }) => (/vethernet|virtual|vmware|vbox|docker|wsl|tailscale|zerotier|hamachi|^(br-|veth|utun|tun|tap)/i.test(name) ? 10 : 0) + (address.startsWith('192.168.') ? 0 : address.startsWith('10.') ? 1 : 2);
  return all.sort((a, b) => score(a) - score(b))[0]?.address;
}

/** Turns a name sent by a browser into a plain, harmless file name. */
export function safeName(name) {
  const clean = name.split(/[\\/]/).pop().replace(/[\x00-\x1f\x7f<>:"/\\|?*\u202a-\u202e\u2066-\u2069]/g, '_').replace(/^\.+|[. ]+$/g, '').slice(-150);
  return /^(con|prn|aux|nul|com\d|lpt\d)?(\..*)?$/i.test(clean) ? `file_${clean}` : clean;
}

/** Opens a new file and never replaces an existing one. */
async function openNew(folder, name) {
  const { name: base, ext } = path.parse(name);
  for (let i = 1; ; i++) {
    const file = path.join(folder, i > 1 ? `${base} (${i})${ext}` : name);
    try { return { file, handle: await fs.promises.open(file, 'wx') }; } catch (e) { if (e.code !== 'EEXIST') throw e; }
  }
}

/** Starts the server. `files` are offered for download, uploads go to `folder`. */
export async function start({ files = [], folder, host, port = 0, onEvent = () => {} }) {
  const token = randomBytes(12).toString('base64url');
  const shared = files.map((file) => ({ file, name: path.basename(file), size: fs.statSync(file).size }));

  const server = http.createServer(async (req, res) => {
    const reply = (code, text, type = 'text/plain') => {
      res.writeHead(code, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'" });
      res.end(text);
    };
    try {
      const [, given = '', action = '', arg = ''] = req.url.split('?')[0].split('/');
      const a = Buffer.from(given), b = Buffer.from(token);
      if (a.length !== b.length || !timingSafeEqual(a, b)) return reply(404, 'Not found');

      if (req.method === 'GET' && !action) return reply(200, page(shared), 'text/html');
      if (req.method === 'GET' && action === 'get' && /^\d+$/.test(arg) && shared[arg]) {
        const { file, name } = shared[arg], { size } = await fs.promises.stat(file);
        res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': size, 'cache-control': 'no-store', 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}` });
        await pipeline(fs.createReadStream(file), res);
        return onEvent({ type: 'sent', name, size });
      }
      if (req.method === 'PUT' && action === 'put') {
        const { file, handle } = await openNew(folder, safeName(decodeURIComponent(arg)));
        try {
          await pipeline(req, handle.createWriteStream());
        } catch (e) {
          // A cut-off upload must not look like a complete file.
          await fs.promises.rm(file, { force: true });
          onEvent({ type: 'failed', name: path.basename(file) });
          throw e;
        }
        onEvent({ type: 'received', name: path.basename(file), size: (await fs.promises.stat(file)).size });
        return reply(200, path.basename(file));
      }
      reply(404, 'Not found');
    } catch (e) {
      if (!res.headersSent && !res.destroyed) reply(e instanceof URIError ? 400 : 500, 'That did not work.');
      else res.destroy();
    }
  });
  server.requestTimeout = 0; // large files on slow Wi-Fi take longer than the default five minutes
  await new Promise((ok, fail) => { server.once('error', fail); server.listen(port, host, ok); });
  return { server, url: `http://${host}:${server.address().port}/${token}/` };
}
