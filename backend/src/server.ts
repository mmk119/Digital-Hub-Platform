import { app } from './app'
import { env } from './config/env'
import { checkDatabase, pool } from './db/database'

async function start(): Promise<void> {
  try {
    await checkDatabase()
  } catch (error) {
    console.error('Failed to connect to the PostgreSQL database. Is docker compose up?', error)
    await pool.end().catch(() => undefined)
    process.exitCode = 1
    return
  }

  const server = app.listen(env.port, () => {
    console.log(`Digital-Hub Platform API listening on http://localhost:${env.port}/api`)
    console.log(`Swagger docs on http://localhost:${env.port}/api/docs`)
  })

  let isShuttingDown = false

  // Ctrl+C or a stop signal: finish open requests, then close the pool
  function shutdown(): void {
    if (isShuttingDown) {
      return
    }

    isShuttingDown = true
    server.close(() => {
      pool
        .end()
        .then(() => console.log('Server stopped.'))
        .catch((error: unknown) => {
          console.error('Failed to close the PostgreSQL connection pool.', error)
          process.exitCode = 1
        })
    })
  }

  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

start().catch((error: unknown) => {
  console.error('Failed to start the server.', error)
  process.exitCode = 1
})
