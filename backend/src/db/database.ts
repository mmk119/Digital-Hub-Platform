import pg from 'pg'
import { env } from '../config/env'

const { Pool, types } = pg

// DATE (1082) and TIMESTAMP (1114) stay as plain text, so dates never shift with the timezone
types.setTypeParser(1082, (value: string) => value)
types.setTypeParser(1114, (value: string) => value)

// NUMERIC (1700) comes back as a string by default, so rates and grades become real numbers
types.setTypeParser(1700, (value: string) => Number.parseFloat(value))

export const pool = new Pool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.name,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
})

pool.on('error', (error) => {
  console.error('Unexpected error on an idle PostgreSQL client.', error)
})

export async function checkDatabase(): Promise<void> {
  await pool.query('SELECT 1')
}
