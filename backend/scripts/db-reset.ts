// Drops the database, creates it again, then runs every migration and seed in order.
// Usage: npm run db:reset   (development only, it deletes all the data)
import fs from 'node:fs'
import path from 'node:path'
import dotenv from 'dotenv'
import { Client } from 'pg'

dotenv.config({ quiet: true })

// Read a required value from .env, or stop with a clear message
function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) {
    console.error(`Missing ${name} in .env (copy .env.example to .env first)`)
    process.exit(1)
  }
  return value
}

const env = {
  NODE_ENV: process.env.NODE_ENV ?? 'development',
  DB_HOST: requireEnv('DB_HOST'),
  DB_PORT: Number(process.env.DB_PORT ?? 5432),
  DB_USER: requireEnv('DB_USER'),
  DB_PASSWORD: requireEnv('DB_PASSWORD'),
  DB_NAME: requireEnv('DB_NAME'),
}

const databaseDir = path.join(__dirname, '..', 'database')
const folders = ['migrations', 'seeds']

function connect(database: string): Client {
  return new Client({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database,
  })
}

// We can't drop the database we are connected to, so we connect to the default "postgres" one
async function recreateDatabase(): Promise<void> {
  const admin = connect('postgres')
  await admin.connect()
  try {
    const name = admin.escapeIdentifier(env.DB_NAME)
    // WITH (FORCE) closes other connections, like an open pgAdmin tab or a running API
    await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`)
    await admin.query(`CREATE DATABASE ${name}`)
  } finally {
    await admin.end()
  }
}

// Files are numbered (001_, 002_) so sorting them gives the right order
async function runSqlFiles(): Promise<void> {
  const client = connect(env.DB_NAME)
  await client.connect()
  try {
    for (const folder of folders) {
      const files = fs
        .readdirSync(path.join(databaseDir, folder))
        .filter((file) => file.endsWith('.sql'))
        .sort()

      for (const file of files) {
        const sql = fs.readFileSync(path.join(databaseDir, folder, file), 'utf8')
        await client.query(sql)
        console.log(`  ran ${folder}/${file}`)
      }
    }
  } finally {
    await client.end()
  }
}

async function main(): Promise<void> {
  if (env.NODE_ENV === 'production') {
    console.error('db:reset deletes all data, it is not allowed when NODE_ENV=production')
    process.exit(1)
  }

  console.log(`Resetting database "${env.DB_NAME}" on ${env.DB_HOST}:${env.DB_PORT}`)
  await recreateDatabase()
  await runSqlFiles()
  console.log('Done.')
}

// A refused connection has an empty message, so say what it usually means
function explain(error: unknown): string {
  const code = (error as { code?: string } | null)?.code

  if (code === 'ECONNREFUSED') {
    return (
      `can't reach PostgreSQL on ${env.DB_HOST}:${env.DB_PORT}. ` +
      'Open Docker Desktop, run "docker compose up -d" in the backend folder, then try again.'
    )
  }

  if (code === '28P01') {
    return 'the database refused DB_USER or DB_PASSWORD. Check them in .env.'
  }

  return error instanceof Error && error.message ? error.message : String(error)
}

main().catch((error: unknown) => {
  console.error(`db:reset failed: ${explain(error)}`)
  process.exit(1)
})
