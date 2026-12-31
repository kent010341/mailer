import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SOURCE = join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'mailer.mjs');
let root, outbox, data;

// Each test runs a copy of the script beside a fake .env, so the real token is never involved.
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'mailer-test-'));
  outbox = join(root, 'outbox');
  data = join(root, 'data');
  mkdirSync(join(root, 'scripts'));
  cpSync(SOURCE, join(root, 'scripts', 'mailer.mjs'));
  writeFileSync(join(root, '.env'), 'CF_TOKEN=fake\n');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function run(args, { input = '', env = {} } = {}) {
  return spawnSync(process.execPath, [join(root, 'scripts', 'mailer.mjs'), ...args], {
    input,
    encoding: 'utf8',
    env: { ...process.env, TEMP: root, TMP: root, TMPDIR: root, MAILER_OUTBOX: outbox, CLAUDE_PLUGIN_DATA: data, ...env },
  });
}

function send(message, options) {
  const file = join(root, 'message.json');
  writeFileSync(file, typeof message === 'string' ? message : JSON.stringify(message));
  return run(['send', file], options);
}

const mails = () => (existsSync(outbox) ? readdirSync(outbox).map((name) => join(outbox, name)) : []);
const read = (...path) => readFileSync(join(...path), 'utf8');

test('sends Chinese text, HTML and attachments given relative to the message file', () => {
  writeFileSync(join(root, 'body.html'), '<h1>完成</h1>');
  writeFileSync(join(root, '報告.log'), '紀錄');
  const result = send({ senderName: '建置小幫手', subject: '[成功] 測試', text: '已完成', htmlFile: 'body.html', attachments: ['報告.log'] });
  assert.equal(result.status, 0, result.stderr);
  const [mail] = mails();
  assert.equal(read(mail, 'mail.txt'), 'From: 建置小幫手\nSubject: [成功] 測試\n\n已完成\n');
  assert.equal(read(mail, 'mail.html'), '<h1>完成</h1>');
  assert.equal(read(mail, '報告.log'), '紀錄');
});

test('accepts a message file with BOM and CRLF', () => {
  assert.equal(send('\uFEFF{\r\n"subject": "a",\r\n"text": "b"\r\n}\r\n').status, 0);
});

test('reads a .env with BOM and CRLF, and names what is missing', () => {
  writeFileSync(join(root, '.env'), '\uFEFFCF_TOKEN=secret-value\r\nSENDER_ADDR=a@example.com\r\nDEST_ADDR=\r\n');
  const result = send({ subject: 'a', text: 'b' }, { env: { MAILER_OUTBOX: '' } });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /missing DEST_ADDR\s*$/);
  assert.doesNotMatch(result.stderr, /secret-value/);
});

test('rejects a message without subject or text', () => {
  assert.match(send({ text: 'b' }).stderr, /"subject" is required/);
  assert.match(send({ subject: 'a', text: ' ' }).stderr, /"text" is required/);
  assert.equal(mails().length, 0);
});

test('rejects a missing attachment and the .env file', () => {
  assert.match(send({ subject: 'a', text: 'b', attachments: ['none.log'] }).stderr, /not a file: none\.log/);
  assert.match(send({ subject: 'a', text: 'b', attachments: ['.env'] }).stderr, /Refusing to attach/);
  assert.equal(mails().length, 0);
});

test('sends one interruption notice, and only for an armed session', () => {
  const input = JSON.stringify({ session_id: 's1', cwd: join(root, 'proj'), error: 'rate_limit' });
  assert.equal(run(['on-stop-failure'], { input }).status, 0);
  assert.equal(mails().length, 0);

  assert.match(run(['arm', 's1', data]).stdout, /: enabled/);
  assert.equal(run(['on-stop-failure'], { input }).status, 0);
  assert.equal(run(['on-stop-failure'], { input }).status, 0);
  assert.equal(mails().length, 1);
  assert.match(read(mails()[0], 'mail.txt'), /^From: Claude Code\n.*proj：Claude 因 rate_limit[\s\S]*claude --resume s1/);
});

test('arm reports a problem without failing', () => {
  const result = run(['arm', 's1']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /NOT enabled/);
});
