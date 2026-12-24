# WhatsApp proposals

Reads the messages that arrive on your WhatsApp Business number through WhatsApp Web, has Gemini or ChatGPT (OpenAI) analyze them, and emails **you** a proposal draft. It never replies to the client, on WhatsApp or by email.

1. It opens WhatsApp Web in its own Chrome window, linked to your phone like any other device.
2. When a client writes, it waits until they have been quiet for 3 minutes, so several short messages make one email.
3. The AI works out what the client needs, using `business.md`. Greetings, thanks and spam are skipped, with a line in the terminal.
4. You get an email with the client's message, a summary, what to check, and the draft.

## Setup

You need [Node.js](https://nodejs.org) 20.12 or newer on your computer.

1. In this folder, run `npm install`.
2. Copy `.env.example` to `.env` and fill it in: an AI key, your email address and an email app password.
3. Put your services, prices and terms in `business.md`. The AI uses `[PRICE]`-style placeholders for anything not there.
4. Run `npm run try`. It sends a made-up client message through the AI and emails you the result, without WhatsApp. To use your own text: `npm run try -- "Hi, how much is a logo?"`
5. Run `npm start` and scan the QR code from WhatsApp Business > Linked devices. You only scan once.

Leave it running. Messages that arrive while it is off are picked up at the next start (up to the last 40 per chat). Chats from before the first start are ignored.

## Good to know

- **Account risk:** this uses [whatsapp-web.js](https://github.com/pedroslopez/whatsapp-web.js), which is unofficial. WhatsApp does not allow unofficial automation and can block numbers for it. This program only reads, which should lower the risk but does not remove it. The official alternative is Meta's WhatsApp Business Platform.
- **Breakage:** WhatsApp Web changes can stop it working. Try `npm update whatsapp-web.js` first.
- **Privacy:** client names and messages go to the AI provider you choose. Check its data terms, especially on free plans, and whether you need to tell your clients.
- **Local data:** `data/` holds your WhatsApp login and recent messages, and `.env` holds your keys. Git ignores both. Do not share them.
- **Media:** voice notes, images and documents are not read. The draft only knows that one arrived.
- **Groups**, status updates and channels are ignored.
