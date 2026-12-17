// Auth module controller: reads the cookies and the body, calls the service, sets the cookies.
// Sign in answers are never cached (Cache-Control: no-store).

import type { Request, Response } from 'express'
import { HttpError } from '../../errors/HttpError'
import { authService } from './authService'
import { clearSignInCookies, readRefreshCookie, setSignInCookies } from './authTokens'

export const authController = {
  async login(req: Request, res: Response): Promise<void> {
    const result = await authService.login(req.body)

    setSignInCookies(res, result.accessToken, result.refreshToken)
    res.set('Cache-Control', 'no-store').json({ data: result.user })
  },

  async refresh(req: Request, res: Response): Promise<void> {
    const result = await authService.refresh(readRefreshCookie(req))

    // A missing, used, expired or revoked token: remove the cookies so the browser stops trying
    if (!result) {
      clearSignInCookies(res)
      throw new HttpError(401, 'Please sign in again.')
    }

    setSignInCookies(res, result.accessToken, result.refreshToken)
    res.set('Cache-Control', 'no-store').json({ data: result.user })
  },

  async logout(req: Request, res: Response): Promise<void> {
    await authService.logout(readRefreshCookie(req))

    clearSignInCookies(res)
    res.status(204).end()
  },

  async me(req: Request, res: Response): Promise<void> {
    if (!req.user) {
      throw new HttpError(401, 'Authentication required.')
    }

    const user = await authService.getSignedInUser(req.user.id)
    res.set('Cache-Control', 'no-store').json({ data: user })
  },
}
