import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const path = (name) => fileURLToPath(new URL(`../${name}`, import.meta.url));

export function loadConfig() {
  if (existsSync(path('.env'))) process.loadEnvFile(path('.env'));
  const env = process.env;

  const provider = (env.AI_PROVIDER || 'gemini').toLowerCase();
  if (!['gemini', 'openai'].includes(provider)) {
    throw new Error(`AI_PROVIDER must be "gemini" or "openai", not "${provider}"`);
  }
  const keyName = provider === 'gemini' ? 'GEMINI_API_KEY' : 'OPENAI_API_KEY';
  const missing = [keyName, 'MY_EMAIL', 'SMTP_USER', 'SMTP_PASS'].filter((name) => !env[name]);
  if (missing.length) throw new Error(`Missing in .env: ${missing.join(', ')}`);

  const quietMinutes = Number(env.QUIET_MINUTES || 3);
  if (!(quietMinutes >= 0)) throw new Error('QUIET_MINUTES must be a number');

  return {
    ai: {
      provider,
      key: env[keyName],
      model:
        provider === 'gemini'
          ? env.GEMINI_MODEL || 'gemini-flash-latest'
          : env.OPENAI_MODEL || 'gpt-5.4-mini',
    },
    email: {
      to: env.MY_EMAIL,
      host: env.SMTP_HOST || 'smtp.gmail.com',
      port: Number(env.SMTP_PORT || 465),
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
    quietMs: quietMinutes * 60_000,
    showBrowser: env.SHOW_BROWSER !== 'false',
    chromePath: env.CHROME_PATH || undefined,
  };
}
