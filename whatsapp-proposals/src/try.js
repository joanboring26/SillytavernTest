// Runs a made-up client message through the AI and emails you the result, without WhatsApp.
import { loadConfig } from './config.js';
import { createMailer } from './email.js';
import { handleConversation } from './proposal.js';

const text =
  process.argv.slice(2).join(' ') ||
  'Hi! I saw your page. How much would you charge for my project, and could you finish it this month?';
const message = { id: 'try', fromMe: false, time: Math.floor(Date.now() / 1000), text };

try {
  const config = loadConfig();
  await handleConversation(
    { config, mailer: createMailer(config.email) },
    { name: 'Test client', messages: [message], newMessages: [message] },
  );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
