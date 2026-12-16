import type { Server } from 'node:http'
import type { Express } from 'express'

// Starts an app on a free port and gives back its address and a way to stop it
export async function listen(
  app: Express,
): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  const server: Server = await new Promise((resolve, reject) => {
    const started = app.listen(0, '127.0.0.1', (error) =>
      error ? reject(error) : resolve(started),
    )
  })
  const address = server.address()

  if (!address || typeof address === 'string') {
    throw new Error('The test server has no port.')
  }

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      ),
  }
}
