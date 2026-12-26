import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { qr } from '../src/qr.js';
import { lanAddress, safeName, start } from '../src/server.js';

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'handover-'));

test('sends, receives and never replaces a file', async (t) => {
  const dir = temp(), offer = path.join(dir, 'Übung & "x".txt'.replace(/"/g, '')), events = [];
  fs.writeFileSync(offer, 'hello');
  const { server, url } = await start({ files: [offer], folder: dir, host: '127.0.0.1', onEvent: (e) => events.push(e.type) });
  t.after(() => { server.close(); fs.rmSync(dir, { recursive: true }); });

  assert.match(await (await fetch(url)).text(), /Übung &#38; x\.txt/);
  assert.equal(await (await fetch(`${url}get/0`)).text(), 'hello');
  for (const expected of ['a.bin', 'a (2).bin']) {
    const r = await fetch(`${url}put/a.bin`, { method: 'PUT', body: expected });
    assert.equal(await r.text(), expected);
    assert.equal(fs.readFileSync(path.join(dir, expected), 'utf8'), expected);
  }
  await fetch(`${url}put/${encodeURIComponent('../../evil.txt')}`, { method: 'PUT', body: 'x' });
  assert.ok(fs.existsSync(path.join(dir, 'evil.txt')));
  assert.equal((await fetch(`${url}put/%E0%A4%A`, { method: 'PUT', body: 'x' })).status, 400);
  assert.deepEqual(events, ['sent', 'received', 'received', 'received']);
});

test('nothing works without the secret link', async (t) => {
  const dir = temp();
  const { server, url } = await start({ folder: dir, host: '127.0.0.1' });
  t.after(() => { server.close(); fs.rmSync(dir, { recursive: true }); });
  const { origin } = new URL(url);
  for (const p of ['/', '/get/0', '/AAAAAAAAAAAAAAAA/', '//']) assert.equal((await fetch(origin + p)).status, 404, p);
  assert.equal((await fetch(`${origin}/AAAAAAAAAAAAAAAA/put/x`, { method: 'PUT', body: 'x' })).status, 404);
  assert.deepEqual(fs.readdirSync(dir), []);
  assert.equal((await fetch(`${url}get/0`)).status, 404);
});

test('a cut-off upload leaves no file behind', async (t) => {
  const dir = temp();
  let report;
  const failed = new Promise((ok) => { report = ok; });
  const { server, url } = await start({ folder: dir, host: '127.0.0.1', onEvent: (e) => report(e.type) });
  t.after(() => { server.close(); fs.rmSync(dir, { recursive: true }); });
  const req = http.request(`${url}put/big.bin`, { method: 'PUT', headers: { 'content-length': 1e6 } });
  req.on('error', () => {});
  req.write(Buffer.alloc(1000));
  setTimeout(() => req.destroy(), 100);
  assert.equal(await failed, 'failed');
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('file names are made harmless', () => {
  for (const [given, expected] of [['a/b\\c.txt', 'c.txt'], ['..', 'file_'], ['CON.txt', 'file_CON.txt'], ['.bashrc', 'bashrc'], ['a:b?.txt', 'a_b_.txt'], ['x. .', 'x'], ['', 'file_']]) assert.equal(safeName(given), expected, given);
});

test('prefers the real network over virtual adapters', () => {
  const a = (address, internal = false) => [{ family: 'IPv4', address, internal }];
  assert.equal(lanAddress({ 'vEthernet (WSL)': a('172.20.0.1'), Loopback: a('127.0.0.1', true), WLAN: a('192.168.1.5') }), '192.168.1.5');
  assert.equal(lanAddress({ lo: a('127.0.0.1', true) }), undefined);
});

test('QR code: size, finder patterns and a known result', () => {
  const m = qr('http://192.168.178.23:50123/abcdefghijklmnop/');
  assert.equal(m.length, 29);
  for (const [r, c] of [[0, 0], [0, 22], [22, 0]]) assert.equal(m.slice(r, r + 7).map((row) => row.slice(c, c + 7).join('')).join(), '1111111,1000001,1011101,1011101,1011101,1000001,1111111');
  // This exact code was read back with an independent decoder (jsQR).
  assert.equal(createHash('sha256').update(m.map((r) => r.join('')).join()).digest('hex').slice(0, 16), 'dd99ceac7886a4dd');
  assert.throws(() => qr('x'.repeat(107)));
});
