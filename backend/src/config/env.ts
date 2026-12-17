import dotenv from 'dotenv'

dotenv.config({ quiet: true })

function readEnv(name: string): string {
  const value = process.env[name]

  if (!value) {
    throw new Error(`${name} must be set in .env.`)
  }

  return value
}

// Secrets must be long, so nobody can guess them
function readSecret(name: string): string {
  const value = readEnv(name)

  if (value.length < 32) {
    throw new Error(`${name} must be at least 32 characters long.`)
  }

  return value
}

function readPort(name: string, fallback: number): number {
  const port = Number(process.env[name] ?? fallback)

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${name} must be an integer between 1 and 65535.`)
  }

  return port
}

const nodeEnv = process.env.NODE_ENV ?? 'development'

export const isProduction = nodeEnv === 'production'

export const env = {
  // Application
  nodeEnv,
  port: readPort('PORT', 3000),

  // PostgreSQL (the same values docker compose uses)
  db: {
    host: readEnv('DB_HOST'),
    port: readPort('DB_PORT', 5433),
    user: readEnv('DB_USER'),
    password: readEnv('DB_PASSWORD'),
    name: readEnv('DB_NAME'),
  },

  // The frontend address allowed by CORS
  clientUrl: process.env.CLIENT_URL ?? 'http://localhost:5173',

  // Where uploaded CVs and JDs are saved, relative to the backend folder
  uploadDir: process.env.UPLOAD_DIR ?? 'uploads',

  // Signs the 15 minute access token
  jwtAccessSecret: readSecret('JWT_ACCESS_SECRET'),

  // The X-Dev-User-Id header for tests and Postman, never in production
  allowDevUserHeader: !isProduction && process.env.ALLOW_DEV_USER_HEADER === 'true',
}
