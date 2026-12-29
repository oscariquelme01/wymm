import 'dotenv/config'
import fs from 'node:fs'

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) {
    throw new Error(`Missing required env var: ${name}`)
  }
  return value
}

function readEnableBankingPrivateKey(): string {
  const fromEnv = process.env.ENABLE_BANKING_PRIVATE_KEY
  if (fromEnv) {
    return fromEnv.replace(/\\n/g, '\n')
  }

  const path = process.env.ENABLE_BANKING_PRIVATE_KEY_PATH
  if (path) {
    return fs.readFileSync(path, 'utf8')
  }

  throw new Error(
    'Missing Enable Banking private key: set ENABLE_BANKING_PRIVATE_KEY or ENABLE_BANKING_PRIVATE_KEY_PATH'
  )
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(requireEnv('PORT')), // TODO: should be API_PORT
  frontend: {
    url: requireEnv('FRONTEND_URL'),
  },
  db: {
    host: requireEnv('DB_HOST'),
    port: Number(requireEnv('DB_PORT')),
    name: requireEnv('DB_NAME'),
    password: requireEnv('DB_PASSWORD'),
    username: requireEnv('DB_USERNAME'),
  },
  enableBanking: {
    appId: requireEnv('ENABLE_BANKING_APP_ID'),
    baseUrl:
      process.env.ENABLE_BANKING_BASE_URL ?? 'https://api.enablebanking.com',
    audience: process.env.ENABLE_BANKING_AUDIENCE ?? 'api.enablebanking.com',
    redirectURL: requireEnv('ENABLE_BANKING_REDIRECT_URL'),
    privateKeyPem: readEnableBankingPrivateKey(),
  },
  /** Optional (all three): without them, web push is disabled. */
  push: {
    vapidPublicKey: process.env.VAPID_PUBLIC_KEY || null,
    vapidPrivateKey: process.env.VAPID_PRIVATE_KEY || null,
    vapidSubject: process.env.VAPID_SUBJECT || null,
  },
  /** Optional: without a key, transaction suggestions are skipped. */
  anthropic: {
    apiKey: process.env.ANTHROPIC_API_KEY || null,
    model: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5',
  },
}
