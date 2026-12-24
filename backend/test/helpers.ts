import type { Server } from 'node:http'
import type { Express } from 'express'
import type { Pool } from 'pg'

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

// SCRUM-99: attendance is never taken on a holiday, and some tests take today's and yesterday's.
// A real holiday on those two days is taken off the list for the run; npm run db:reset puts it back.
export async function clearRecentHolidays(db: Pool): Promise<void> {
  await db.query(
    `DELETE FROM Holidays WHERE HolidayDate BETWEEN (now() AT TIME ZONE 'Asia/Beirut')::date - 1
       AND (now() AT TIME ZONE 'Asia/Beirut')::date`,
  )
}
