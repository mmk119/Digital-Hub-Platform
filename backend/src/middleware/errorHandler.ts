import type { ErrorRequestHandler } from 'express'
import { MulterError } from 'multer'
import { HttpError } from '../errors/HttpError'
import { fromDatabaseError } from '../errors/pgErrors'
import { MAX_UPLOAD_MB } from '../utils/upload'
import { logServerError } from '../utils/errorLogger'

function isClientError(status: unknown): status is number {
  return typeof status === 'number' && Number.isInteger(status) && status >= 400 && status < 500
}

// Upload errors from multer (file too big, wrong field name...)
function fromUploadError(error: MulterError): HttpError {
  if (error.code === 'LIMIT_FILE_SIZE') {
    return new HttpError(413, `The file is bigger than ${MAX_UPLOAD_MB} MB.`)
  }

  if (error.code === 'LIMIT_UNEXPECTED_FILE' || error.code === 'LIMIT_FILE_COUNT') {
    return new HttpError(400, 'Send one file, in the right form field.')
  }

  return new HttpError(400, 'The upload is not valid.')
}

// Turn the errors we know into an HttpError
function toHttpError(error: unknown): HttpError | null {
  if (error instanceof HttpError) {
    return error
  }

  if (error instanceof MulterError) {
    return fromUploadError(error)
  }

  const databaseError = fromDatabaseError(error)

  if (databaseError) {
    return databaseError
  }

  if (typeof error === 'object' && error !== null) {
    if ('type' in error) {
      if (error.type === 'entity.parse.failed') {
        return new HttpError(400, 'Request body must be valid JSON.')
      }

      if (error.type === 'entity.too.large') {
        return new HttpError(413, 'Request body is too large.')
      }
    }

    if ('status' in error && isClientError(error.status)) {
      return new HttpError(error.status, 'Invalid request.')
    }
  }

  return null
}

// Every error ends here: 4xx keep their message, anything else is a safe 500
export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, next) => {
  if (res.headersSent) {
    return next(error)
  }

  const httpError = toHttpError(error)

  if (httpError && isClientError(httpError.status)) {
    res.status(httpError.status).json({ error: httpError.message, details: httpError.details })
    return
  }

  logServerError(error, req, res)
  res.status(500).json({ error: 'Internal server error.' })
}
