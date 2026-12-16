import type { Request, Response } from 'express'
import { DatabaseError } from 'pg'

const MAX_CAUSE_DEPTH = 4
const MAX_STACK_LENGTH = 12000
const MAX_MESSAGE_LENGTH = 2000

export function redactSensitiveData(value: string): string {
  return value
    .replace(/postgres(?:ql)?:\/\/[^\s"'<>]+/gi, '[REDACTED_DATABASE_URL]')
    .replace(/\b(authorization|cookie|set-cookie)\b["']?\s*[:=][^\r\n]*/gi, '$1=[REDACTED]')
    .replace(/\bBearer\s+[^\s,;]+/gi, 'Bearer [REDACTED]')
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+\b/g, '[REDACTED_JWT]')
    .replace(
      /\b(passwordHash|password|jwtSecret|secret|access_token|refresh_token|tokenHash|accessToken|refreshToken|apiKey)\b["']?\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;}]+)/gi,
      '$1=[REDACTED]',
    )
    .replace(/\b[a-f0-9]{64}\b/gi, '[REDACTED_TOKEN]')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[REDACTED_EMAIL]')
}

interface SerializedError {
  name: string
  message: string
  stack?: string
  code?: string
  cause?: SerializedError
}

function safeStackFrames(error: Error): string | undefined {
  if (!error.stack) return undefined

  const frames = error.stack
    .split('\n')
    .filter((line) => /^\s+at\s/.test(line))
    .join('\n')

  return redactSensitiveData(frames).slice(0, MAX_STACK_LENGTH)
}

export function serializeError(
  error: unknown,
  seen = new WeakSet<object>(),
  depth = 0,
): SerializedError {
  if (!(error instanceof Error)) {
    return {
      name: 'UnknownError',
      message: 'A non-Error value was thrown.',
    }
  }

  if (seen.has(error) || depth >= MAX_CAUSE_DEPTH) {
    return {
      name: 'TruncatedError',
      message: 'Circular reference or cause depth limit reached.',
    }
  }

  seen.add(error)

  // Database messages may contain personal data about trainees.
  const message =
    error instanceof DatabaseError
      ? 'Unexpected database error.'
      : process.env.NODE_ENV === 'production'
        ? 'Unexpected application error.'
        : redactSensitiveData(error.message).slice(0, MAX_MESSAGE_LENGTH)

  const result: SerializedError = {
    name: redactSensitiveData(error.name).slice(0, 100),
    message,
    stack: safeStackFrames(error),
  }

  if (error instanceof DatabaseError && error.code) {
    result.code = error.code
  }

  if ('cause' in error && error.cause !== undefined) {
    result.cause = serializeError(error.cause, seen, depth + 1)
  }

  return result
}

export function logServerError(error: unknown, req: Request, res: Response): void {
  console.error(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: 'error',
      event: 'server_error',
      requestId: res.getHeader('X-Request-ID'),
      method: req.method,
      status: 500,
      error: serializeError(error),
    }),
  )
}
