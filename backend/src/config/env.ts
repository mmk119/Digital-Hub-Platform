import dotenv from 'dotenv'

dotenv.config({ quiet: true })

function readEnv(name: string): string {
  const value = process.env[name]

  if (!value) {
    throw new Error(`${name} must be set in .env.`)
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

export const env = {
  // Application
  nodeEnv: process.env.NODE_ENV ?? 'development',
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
}

export const isProduction = env.nodeEnv === 'production'
