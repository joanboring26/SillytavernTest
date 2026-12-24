import { readFile } from 'node:fs/promises';
import { analyze } from './ai.js';
import { path } from './config.js';
import { buildEmail } from './email.js';

/** Turn one conversation into an email to the owner. */
export async function handleConversation({ config, mailer }, { name, phone, messages, newMessages }) {
  const analysis = await analyze(config.ai, {
    name,
    messages,
    newIds: new Set(newMessages.map((m) => m.id)),
    business: await readFile(path('business.md'), 'utf8'),
  });
  if (!analysis.needsProposal) {
    console.log(`No proposal needed for ${name}: ${analysis.summary}`);
    return;
  }
  await mailer.sendToMe(buildEmail({ name, phone, newMessages, analysis }));
  console.log(`Proposal draft for ${name} emailed to you.`);
}
