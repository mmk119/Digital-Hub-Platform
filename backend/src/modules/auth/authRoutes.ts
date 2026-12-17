// Auth module routes: sign in, refresh, sign out and who am I.
// Login and refresh are open (nobody is signed in yet), so they have a rate limit instead.

import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { HttpError } from '../../errors/HttpError'
import { requireAuth } from '../../middleware/auth'
import { authController } from './authController'

const FIFTEEN_MINUTES = 15 * 60 * 1000

// Blocks one address after too many tries in 15 minutes
function limitTries(limit: number, skipSuccessfulRequests: boolean) {
  return rateLimit({
    windowMs: FIFTEEN_MINUTES,
    limit,
    skipSuccessfulRequests,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new HttpError(429, 'Too many tries. Wait 15 minutes and try again.'))
    },
  })
}

// Only failed sign ins count, but after 10 the address is blocked, even with the right password
const loginLimit = limitTries(10, true)
const refreshLimit = limitTries(100, false)

export const authRoutes: Router = Router()

authRoutes.post('/auth/login', loginLimit, authController.login)
authRoutes.post('/auth/refresh', refreshLimit, authController.refresh)
authRoutes.post('/auth/logout', authController.logout)
authRoutes.get('/auth/me', requireAuth, authController.me)
