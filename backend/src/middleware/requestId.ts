import { randomUUID } from 'node:crypto'
import type { RequestHandler } from 'express'

// Give each request an id, so an error in the logs can be matched to it
export const requestId: RequestHandler = (_req, res, next) => {
  res.setHeader('X-Request-ID', randomUUID())
  next()
}
