#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { size } from '../src/page.js';
import { draw, qr } from '../src/qr.js';
import { lanAddress, start } from '../src/server.js';

const HELP = `handover: move files between your phone and this computer

  handover                    receive files from your phone
  handover photo.jpg a.pdf    offer these files, and receive files too

  --to <folder>   where received files go (default: your Downloads folder)
  --host <ip>     address to use if the wrong network is picked
  --port <n>      fixed port instead of a free one
  --help          show this text`;

const fail = (text) => { console.error(text); process.exit(2); };
let args;
try {
  args = parseArgs({ allowPositionals: true, options: { to: { type: 'string' }, host: { type: 'string' }, port: { type: 'string' }, help: { type: 'boolean', short: 'h' } } });
} catch (e) { fail(`${e.message}\n\n${HELP}`); }
const { values, positionals } = args;
if (values.help) { console.log(HELP); process.exit(); }

for (const f of positionals) {
  const stat = fs.statSync(f, { throwIfNoEntry: false });
  if (!stat) fail(`There is no file "${f}".`);
  if (!stat.isFile()) fail(`"${f}" is a folder. Pack it into a ZIP first.`);
}
const downloads = path.join(os.homedir(), 'Downloads');
const folder = path.resolve(values.to ?? (fs.existsSync(downloads) ? downloads : '.'));
if (!fs.statSync(folder, { throwIfNoEntry: false })?.isDirectory()) fail(`There is no folder "${folder}".`);
const port = Number(values.port ?? 0);
if (!Number.isInteger(port) || port < 0 || port > 65535) fail('The port must be a number from 0 to 65535.');
const host = values.host ?? lanAddress();
if (!host) fail('No network found. Connect this computer to the same Wi-Fi as your phone.');

const plain = (s) => s.replace(/[\x00-\x1f\x7f-\x9f]/g, '?');
const TEXT = { sent: (e) => `sent      ${plain(e.name)}  ${size(e.size)}`, received: (e) => `received  ${plain(e.name)}  ${size(e.size)}`, failed: (e) => `stopped   ${plain(e.name)}, nothing was kept` };
const { server, url } = await start({ files: positionals, folder, host, port, onEvent: (e) => console.log(TEXT[e.type](e)) }).catch((e) => fail(`Could not start on ${host}: ${e.message}`));
console.log(`\n${draw(qr(url))}\n\nScan this with your phone, or open:\n${url}\n\nReceived files go to ${folder}\nBoth devices must be in the same network. Press Ctrl+C to stop.\n`);
process.on('SIGINT', () => { server.close(); server.closeAllConnections(); process.exit(); });
