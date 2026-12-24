import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { analyze, buildPrompt, parseAnalysis } from '../src/ai.js';
import { buildEmail } from '../src/email.js';
import { Inbox } from '../src/inbox.js';
import { isClientChat, toStored } from '../src/message.js';

const file = () => join(mkdtempSync(join(tmpdir(), 'inbox-')), 'inbox.json');
const msg = (id, extra) => ({ id, fromMe: false, time: 2e9 + Number(id), text: `text ${id}`, ...extra });
const reply = { needsProposal: true, summary: 'Wants a site', clientNeeds: ['site'], missingInfo: ['price'], proposalSubject: 'Your site', proposalBody: 'Hello' };

test('several messages from one client become one call', async () => {
  const calls = [];
  const inbox = new Inbox({ file: file(), quietMs: 30, handle: async (c) => calls.push(c) });
  inbox.add('a', { name: 'Ana', message: msg('1') });
  inbox.add('a', { message: msg('2') });
  inbox.add('a', { message: msg('2') });
  inbox.add('b', { message: msg('3', { fromMe: true }) });
  await sleep(100);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'Ana');
  assert.deepEqual(calls[0].newMessages.map((m) => m.id), ['1', '2']);

  inbox.add('a', { message: msg('4') });
  await sleep(100);
  assert.deepEqual(calls[1].newMessages.map((m) => m.id), ['4']);
  assert.equal(calls[1].messages.length, 3);
});

test('a failed call is retried', async () => {
  let calls = 0;
  const inbox = new Inbox({ file: file(), quietMs: 5, retryMs: 5, handle: async () => { if (++calls < 3) throw new Error('down'); } });
  inbox.add('a', { message: msg('1') });
  await sleep(150);
  assert.equal(calls, 3);
});

test('a message arriving during a call is handled afterwards', async () => {
  const calls = [];
  const inbox = new Inbox({ file: file(), quietMs: 5, retryMs: 20, handle: async (c) => { calls.push(c.newMessages.map((m) => m.id)); await sleep(40); } });
  inbox.add('a', { message: msg('1') });
  await sleep(20);
  inbox.add('a', { message: msg('2') });
  await sleep(200);
  assert.deepEqual(calls, [['1'], ['2']]);
});

test('unfinished messages survive a restart', async () => {
  const path = file();
  const first = new Inbox({ file: path, quietMs: 1, handle: () => new Promise(() => {}) });
  first.add('a', { message: msg('1') });
  const calls = [];
  const second = new Inbox({ file: path, quietMs: 5, handle: async (c) => calls.push(c) });
  second.resume();
  await sleep(50);
  assert.equal(calls.length, 1);
  assert.equal(second.lastSeen, msg('1').time);
});

test('only one-to-one chats count', () => {
  assert.ok(isClientChat('123@c.us'));
  assert.ok(isClientChat('123@lid'));
  for (const id of ['1@g.us', 'status@broadcast', '1@newsletter', undefined]) assert.ok(!isClientChat(id));
});

test('messages are converted', () => {
  const base = { id: { _serialized: 'x' }, fromMe: false, timestamp: 1 };
  assert.equal(toStored({ ...base, type: 'chat', body: ' hi ' }).text, 'hi');
  assert.match(toStored({ ...base, type: 'ptt', body: '' }).text, /voice note/);
  assert.equal(toStored({ ...base, type: 'e2e_notification', body: '' }), null);
});

test('both providers are called correctly', async (t) => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push({ url, body: JSON.parse(options.body) });
    const text = JSON.stringify(reply);
    return Response.json(url.includes('googleapis')
      ? { candidates: [{ content: { parts: [{ text }] } }] }
      : { choices: [{ message: { content: text } }] });
  });
  const request = { name: 'Ana', messages: [msg('1')], newIds: new Set(['1']), business: 'Sites' };
  for (const provider of ['gemini', 'openai']) {
    assert.equal((await analyze({ provider, key: 'k', model: 'm' }, request)).proposalBody, 'Hello');
  }
  assert.match(requests[0].url, /models\/m:generateContent$/);
  assert.equal(requests[1].body.model, 'm');
  assert.match(buildPrompt(request), /"new": true/);
});

test('bad AI replies are rejected', () => {
  assert.throws(() => parseAnalysis('nope'));
  assert.throws(() => parseAnalysis('{"needsProposal":true}'));
});

test('the email holds the draft and has a one-line subject', () => {
  const email = buildEmail({ name: 'Ana\nB', phone: '34600', newMessages: [msg('1')], analysis: reply });
  assert.doesNotMatch(email.subject, /\n/);
  assert.match(email.text, /\+34600/);
  assert.match(email.text, /Subject: Your site\n\nHello/);
});
