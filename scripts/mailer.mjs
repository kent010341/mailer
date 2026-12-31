// Usage:
//   mailer.mjs send <message.json>        Send a mail to DEST_ADDR
//   mailer.mjs arm <session> <data dir>   Prepare a session: draft folder and interruption notice
//   mailer.mjs on-stop-failure            StopFailure hook: send the notice if the session is armed
import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const ENV_FILE = join(dirname(fileURLToPath(import.meta.url)), '..', '.env');

// Editors on Windows may save these files with a BOM or CRLF.
const readText = (file) => readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n');

function loadConfig() {
  const config = parseEnv(readText(ENV_FILE));
  const missing = ['CF_TOKEN', 'SENDER_ADDR', 'DEST_ADDR'].filter((key) => !config[key]);
  if (missing.length) throw new Error(`.env is missing ${missing.join(', ')}`);
  return config;
}

function loadMessage(file) {
  const { senderName, subject, text, htmlFile, attachments = [] } = JSON.parse(readText(file));
  for (const [key, value] of Object.entries({ subject, text })) {
    if (typeof value !== 'string' || !value.trim()) throw new Error(`"${key}" is required`);
  }
  // Relative paths are relative to the message file, not to wherever the command runs.
  const locate = (path) => resolve(dirname(file), path);
  return {
    senderName,
    subject,
    text,
    html: htmlFile && readText(locate(htmlFile)),
    attachments: attachments.map((path) => {
      const full = locate(path);
      if (!statSync(full, { throwIfNoEntry: false })?.isFile()) throw new Error(`Attachment is not a file: ${path}`);
      if (existsSync(ENV_FILE) && realpathSync(full) === realpathSync(ENV_FILE)) {
        throw new Error('Refusing to attach the .env file that holds the mail token');
      }
      return { filename: basename(full), path: full };
    }),
  };
}

// Tests set MAILER_OUTBOX to look at the mail instead of sending it.
function saveToOutbox(outbox, { senderName, subject, text, html, attachments }) {
  const dir = join(outbox, `mail-${Date.now()}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'mail.txt'), `From: ${senderName}\nSubject: ${subject}\n\n${text}\n`);
  if (html) writeFileSync(join(dir, 'mail.html'), html);
  for (const { filename, path } of attachments) copyFileSync(path, join(dir, filename));
}

async function deliver({ senderName = 'Claude Code', ...message }) {
  if (process.env.MAILER_OUTBOX) return saveToOutbox(process.env.MAILER_OUTBOX, { senderName, ...message });
  const config = loadConfig();
  const { default: nodemailer } = await import('nodemailer');
  const transport = nodemailer.createTransport({
    host: 'smtp.mx.cloudflare.net',
    port: 465,
    secure: true,
    auth: { user: 'api_token', pass: config.CF_TOKEN },
  });
  await transport.sendMail({
    from: { name: senderName, address: config.SENDER_ADDR },
    to: config.DEST_ADDR,
    ...message,
  });
}

const markerFile = (dataDir, session) => join(dataDir, 'armed', basename(session));

async function send(file) {
  if (!file) throw new Error('Usage: mailer.mjs send <message.json>');
  await deliver(loadMessage(file));
  console.log('Mail sent.');
}

// A failing command here would stop the skill from loading, so report the problem and exit normally.
function arm(session, dataDir) {
  try {
    const drafts = join(tmpdir(), 'mailer', session);
    mkdirSync(drafts, { recursive: true });
    console.log(`Draft folder: ${drafts}`);
    const marker = markerFile(dataDir, session);
    mkdirSync(dirname(marker), { recursive: true });
    writeFileSync(marker, '');
    console.log('Interruption notice: enabled.');
  } catch (error) {
    console.log(`Interruption notice: NOT enabled (${error.message}).`);
  }
}

// Not for `claude -p`: it exits right after an API error and kills this before the mail is out.
async function onStopFailure() {
  const event = JSON.parse(readFileSync(0, 'utf8'));
  const marker = markerFile(process.env.CLAUDE_PLUGIN_DATA, event.session_id);
  if (!existsSync(marker)) return;
  await deliver({
    subject: `[中斷] ${basename(event.cwd)}：Claude 因 ${event.error} 停止工作`,
    text: [
      'Claude 因 API 錯誤停止，工作可能尚未完成。',
      '',
      `錯誤：${event.last_assistant_message ?? event.error}`,
      `專案：${event.cwd}`,
      `時間：${new Date().toLocaleString('zh-TW')}`,
      '',
      `接續工作：claude --resume ${event.session_id}`,
    ].join('\n'),
    attachments: [],
  });
  rmSync(marker);
}

const [command, ...args] = process.argv.slice(2);
const commands = { send, arm, 'on-stop-failure': onStopFailure };
try {
  if (!Object.hasOwn(commands, command ?? '')) throw new Error('Commands: send, arm, on-stop-failure');
  await commands[command](...args);
} catch (error) {
  console.error(`Mailer failed: ${error.message}`);
  process.exitCode = 1;
}
