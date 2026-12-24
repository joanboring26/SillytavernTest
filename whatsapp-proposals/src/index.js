import qrcode from 'qrcode-terminal';
import whatsapp from 'whatsapp-web.js';
import { loadConfig, path } from './config.js';
import { createMailer } from './email.js';
import { Inbox } from './inbox.js';
import { isClientChat, toStored } from './message.js';
import { handleConversation } from './proposal.js';

// This program only reads WhatsApp. Do not add calls that send messages.
const { Client, LocalAuth } = whatsapp;

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

let config;
try {
  config = loadConfig();
} catch (error) {
  fail(error.message);
}
const mailer = createMailer(config.email);
await mailer.verify().catch((error) => fail(`Cannot log in to your email account: ${error.message}`));

const inbox = new Inbox({
  file: path('data/inbox.json'),
  quietMs: config.quietMs,
  handle: (conversation) => handleConversation({ config, mailer }, conversation),
});

const client = new Client({
  authStrategy: new LocalAuth({ dataPath: path('data/session') }),
  puppeteer: { headless: !config.showBrowser, executablePath: config.chromePath },
});

async function record(msg) {
  const chatId = msg.fromMe ? msg.to : msg.from;
  if (!isClientChat(chatId)) return;
  const message = toStored(msg);
  if (!message) return;

  let name, phone;
  if (!msg.fromMe) {
    // Names are optional: WhatsApp updates sometimes break this lookup.
    const contact = await msg.getContact().catch(() => null);
    name = contact?.name || contact?.pushname || contact?.number;
    phone = contact?.number;
  }
  inbox.add(chatId, { name, phone, message });
}

/** Pick up messages that arrived while the program was off. */
async function catchUp(since) {
  const chats = await client.getChats();
  for (const chat of chats) {
    if (!isClientChat(chat.id._serialized) || !(chat.timestamp >= since)) continue;
    try {
      for (const msg of await chat.fetchMessages({ limit: 40 })) {
        if (msg.timestamp >= since) await record(msg);
      }
    } catch (error) {
      console.error(`Could not check older messages from ${chat.name}: ${error.message}`);
    }
  }
}

// Read before any live message can move it forward.
const since = inbox.lastSeen;

client.on('qr', (qr) => {
  console.log('On your phone: WhatsApp Business > Linked devices > Link a device, then scan:');
  qrcode.generate(qr, { small: true });
});
client.on('auth_failure', (reason) => fail(`WhatsApp login failed: ${reason}`));
client.on('disconnected', (reason) => fail(`WhatsApp disconnected: ${reason}. Run npm start again.`));
client.on('message_create', (msg) => {
  record(msg).catch((error) => console.error(`Could not record a message: ${error.message}`));
});

let started = false;
client.on('ready', async () => {
  if (started) return;
  started = true;
  console.log(`Connected. Proposal drafts go to ${config.email.to}. Press Ctrl+C to stop.`);
  inbox.resume();
  await catchUp(since).catch((error) =>
    console.error(`Could not check messages that arrived while this was off: ${error.message}`),
  );
});

process.on('SIGINT', async () => {
  await client.destroy().catch(() => {});
  process.exit(0);
});

await client.initialize().catch((error) => fail(`Could not open WhatsApp Web: ${error.message}`));
