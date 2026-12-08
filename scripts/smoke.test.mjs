import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../dist/server/index.js';
import { localDatabase } from './local-db.mjs';

const base = 'https://pipelix.example';
const headers = { 'Content-Type': 'application/json', Accept: 'application/json', Origin: base };
const payload = { name: 'Test Contact', company: 'Example Company', email: 'example@example.invalid', message: 'Sample inquiry', requestId: 'aeb56e51-16bc-4b02-b7fb-5822b25faac4' };
const inquiry = (body, headerChanges = {}) => new Request(base + '/api/inquiries', {
  method: 'POST', headers: { ...headers, ...headerChanges }, body: JSON.stringify(body),
});

test('homepage and bundled assets are served', async () => {
  const response = await worker.fetch(new Request(base));
  assert.equal(response.status, 200);
  const html = await response.text();
  for (const section of ['product', 'how-it-works', 'teams', 'about', 'demo']) assert.ok(html.includes('id="' + section + '"'));
  assert.doesNotMatch(html, /custom crm|#custom/i);
  const scriptAndStyle = [...html.matchAll(/\/assets\/(?:styles\.css|app\.js)\?v=[a-f0-9]{12}/g)].map(([path]) => path);
  assert.equal(scriptAndStyle.length, 2);
  for (const path of [...scriptAndStyle, '/assets/logo.png', '/assets/about.webp', '/assets/demo-glass.webp', '/assets/inter.woff2']) {
    const asset = await worker.fetch(new Request(new URL(path, base)));
    assert.equal(asset.status, 200, path);
    assert.ok((await asset.arrayBuffer()).byteLength > 100);
  }
});

test('a valid inquiry writes once and the data remains private', async () => {
  const DB = localDatabase();
  assert.equal((await worker.fetch(inquiry(payload), { DB })).status, 200);
  assert.equal((await worker.fetch(inquiry(payload), { DB })).status, 200);
  assert.equal(DB.prepare('select count(*) as count from demo_inquiries').bind().first().count, 1);
  const read = await worker.fetch(new Request(base + '/api/inquiries'), { DB });
  assert.equal(read.status, 405);
  assert.doesNotMatch(await read.text(), /example@example/);
  assert.equal((await worker.fetch(inquiry(payload, { Origin: 'https://other.example' }), { DB })).status, 403);
});

test('invalid submissions and honeypot submissions leave no records', async () => {
  const DB = localDatabase();
  assert.equal((await worker.fetch(inquiry({ ...payload, email: 'invalid' }), { DB })).status, 400);
  assert.equal((await worker.fetch(inquiry({ ...payload, message: 'x'.repeat(17000) }), { DB })).status, 413);
  assert.equal((await worker.fetch(inquiry({ ...payload, website: 'bot' }), { DB })).status, 200);
  assert.equal(DB.prepare('select count(*) as count from demo_inquiries').bind().first().count, 0);
});

test('an HTML form submission redirects to the same page with confirmation', async () => {
  const DB = localDatabase();
  const request = new Request(base + '/api/inquiries', { method: 'POST', body: new URLSearchParams(payload) });
  const response = await worker.fetch(request, { DB });
  assert.equal(response.status, 303);
  const confirmation = await worker.fetch(new Request(response.headers.get('Location')), { DB });
  assert.match(await confirmation.text(), /Your demo request was received/);
});
