import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const HISTORY = 40;
const MAX_RETRY_MS = 60 * 60_000;

/**
 * Groups messages per chat and calls `handle` once the client has been quiet.
 * State is on disk, so a restart or a failed AI or email call loses nothing.
 */
export class Inbox {
  #timers = new Map();
  #running = new Set();
  #failures = new Map();

  constructor({ file, quietMs, handle, retryMs = 60_000 }) {
    Object.assign(this, { file, quietMs, handle, retryMs });
    try {
      this.state = JSON.parse(readFileSync(file, 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      // First run: start from now instead of answering old chats.
      this.state = { lastSeen: Math.floor(Date.now() / 1000), chats: {} };
      this.#save();
    }
  }

  get lastSeen() {
    return this.state.lastSeen;
  }

  /** Schedule chats left unfinished by the previous run. */
  resume() {
    for (const [id, chat] of Object.entries(this.state.chats)) {
      if (chat.messages.some((m) => m.pending)) this.#schedule(id, this.quietMs);
    }
  }

  add(chatId, { name, phone, message }) {
    const chat = (this.state.chats[chatId] ??= { messages: [] });
    if (chat.messages.some((m) => m.id === message.id)) return;
    if (name) chat.name = name;
    if (phone) chat.phone = phone;

    chat.messages.push({ ...message, pending: !message.fromMe });
    chat.messages.sort((a, b) => a.time - b.time);
    // Trim old history, but never a message that is still waiting.
    const cut = chat.messages.length - HISTORY;
    chat.messages = chat.messages.filter((m, i) => m.pending || i >= cut);

    this.state.lastSeen = Math.max(this.state.lastSeen, message.time);
    this.#save();
    if (!message.fromMe) this.#schedule(chatId, this.quietMs);
  }

  #schedule(chatId, delay) {
    clearTimeout(this.#timers.get(chatId));
    this.#timers.set(chatId, setTimeout(() => this.#run(chatId), delay));
  }

  async #run(chatId) {
    if (this.#running.has(chatId)) return this.#schedule(chatId, this.retryMs);
    const chat = this.state.chats[chatId];
    const newMessages = chat.messages.filter((m) => m.pending);
    if (!newMessages.length) return;

    this.#running.add(chatId);
    try {
      await this.handle({
        name: chat.name || 'Unknown client',
        phone: chat.phone,
        messages: [...chat.messages],
        newMessages,
      });
      for (const m of newMessages) m.pending = false;
      this.#failures.delete(chatId);
      this.#save();
    } catch (error) {
      const failures = (this.#failures.get(chatId) ?? 0) + 1;
      this.#failures.set(chatId, failures);
      const delay = Math.min(this.retryMs * 2 ** (failures - 1), MAX_RETRY_MS);
      console.error(`Failed for ${chat.name || chatId}, retrying in ${Math.round(delay / 1000)}s: ${error.message}`);
      this.#schedule(chatId, delay);
    } finally {
      this.#running.delete(chatId);
    }
  }

  #save() {
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(`${this.file}.tmp`, JSON.stringify(this.state, null, 1), { mode: 0o600 });
    renameSync(`${this.file}.tmp`, this.file);
  }
}
