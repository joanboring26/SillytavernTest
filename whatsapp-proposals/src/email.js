import nodemailer from 'nodemailer';

const bullets = (items) => (items.length ? items.map((item) => `- ${item}`).join('\n') : '- (none)');

export function buildEmail({ name, phone, newMessages, analysis }) {
  return {
    subject: `[Proposal draft] ${name}: ${analysis.summary}`.replace(/\s+/g, ' ').slice(0, 150),
    text: `Only you received this. Nothing was sent to the client.

CLIENT
${name}${phone ? ` (+${phone})` : ''}

THEIR MESSAGE
${newMessages.map((m) => m.text).join('\n')}

SUMMARY
${analysis.summary}

WHAT THEY NEED
${bullets(analysis.clientNeeds)}

CHECK OR FILL IN BEFORE SENDING
${bullets(analysis.missingInfo)}

==================== PROPOSAL DRAFT ====================

Subject: ${analysis.proposalSubject}

${analysis.proposalBody}
`,
  };
}

export function createMailer({ to, host, port, user, pass }) {
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user, pass },
  });
  return {
    verify: () => transport.verify(),
    // The recipient is fixed here, so no caller can address a client.
    sendToMe: (message) => transport.sendMail({ from: user, to, subject: message.subject, text: message.text }),
  };
}
