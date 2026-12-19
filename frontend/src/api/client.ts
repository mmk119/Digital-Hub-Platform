// One way to call our API from every page: cookies included, JSON in and out,
// errors turned into a message people can read, and one retry after refreshing the sign in.

const BASE_URL = `${import.meta.env.VITE_API_URL ?? ''}/api`

export class ApiError extends Error {
  readonly status: number
  readonly details: { field: string; message: string }[]

  constructor(status: number, message: string, details: { field: string; message: string }[] = []) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
  }
}

type Query = Record<string, string | number | boolean | null | undefined>

export interface RequestOptions {
  query?: Query
  // A plain object is sent as JSON, FormData as a file upload
  body?: unknown
  signal?: AbortSignal
}

// Messages for when the server sends no { error } of its own
const FALLBACK_MESSAGES: Record<number, string> = {
  400: 'Some of the details are not right. Check the form and try again.',
  401: 'Please sign in again.',
  403: "You don't have access to this.",
  404: "We couldn't find what you were looking for.",
  409: 'This clashes with something that already exists.',
  413: 'The file is bigger than 5 MB.',
}
const SERVER_ERROR = 'Something went wrong on our side. Try again in a moment.'
const NETWORK_ERROR = "We couldn't reach the server. Check your connection and try again."

// The auth provider sets this to send people back to the sign in page
let onUnauthorized: (() => void) | null = null

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler
}

function buildUrl(path: string, query?: Query): string {
  const url = `${BASE_URL}${path}`
  if (!query) {
    return url
  }

  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    // Empty filters are left out, so "?search=" never reaches the API
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value))
    }
  }

  const text = params.toString()
  return text ? `${url}?${text}` : url
}

function buildInit(method: string, options: RequestOptions): RequestInit {
  const headers = new Headers({ Accept: 'application/json' })
  let body: BodyInit | undefined

  if (options.body instanceof FormData) {
    // The browser sets the multipart boundary itself
    body = options.body
  } else if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json')
    body = JSON.stringify(options.body)
  }

  return { method, headers, body, credentials: 'include', signal: options.signal }
}

async function toApiError(response: Response): Promise<ApiError> {
  let message = response.status >= 500 ? SERVER_ERROR : FALLBACK_MESSAGES[response.status]
  let details: { field: string; message: string }[] = []

  try {
    const data = (await response.json()) as { error?: unknown; details?: unknown }
    if (typeof data.error === 'string' && response.status < 500) {
      message = data.error
    }
    if (Array.isArray(data.details)) {
      details = data.details as { field: string; message: string }[]
    }
  } catch {
    // Not JSON (a proxy page, an empty body): keep the fallback message
  }

  return new ApiError(response.status, message ?? SERVER_ERROR, details)
}

// Several calls can get a 401 at the same time; they all wait for one refresh
let refreshing: Promise<void> | null = null

// The access cookie lasts 15 minutes; this asks the server for a new pair of cookies
function refreshSignIn(): Promise<void> {
  refreshing ??= fetch(buildUrl('/auth/refresh'), buildInit('POST', {}))
    .then(() => undefined)
    .catch(() => undefined)
    .finally(() => {
      refreshing = null
    })

  return refreshing
}

// Sign in, refresh and sign out answer 401 for a reason a refresh can't fix
function canRefresh(path: string): boolean {
  return !['/auth/login', '/auth/refresh', '/auth/logout'].includes(path)
}

async function send(method: string, path: string, options: RequestOptions = {}): Promise<Response> {
  const url = buildUrl(path, options.query)
  let response: Response

  try {
    response = await fetch(url, buildInit(method, options))

    // Refresh, then repeat once, even if our refresh failed: another tab may have just refreshed
    if (response.status === 401 && canRefresh(path)) {
      await refreshSignIn()
      response = await fetch(url, buildInit(method, options))
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error
    }
    throw new ApiError(0, NETWORK_ERROR)
  }

  if (!response.ok) {
    if (response.status === 401 && canRefresh(path)) {
      onUnauthorized?.()
    }
    throw await toApiError(response)
  }

  return response
}

async function sendJson<T>(method: string, path: string, options?: RequestOptions): Promise<T> {
  const response = await send(method, path, options)

  if (response.status === 204) {
    return undefined as T
  }

  return (await response.json()) as T
}

// Reads the file name from Content-Disposition, ex: attachment; filename="Cohort-4.xlsx"
function fileNameFrom(response: Response, fallback: string): string {
  const header = response.headers.get('Content-Disposition') ?? ''
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(header)
  return match ? decodeURIComponent(match[1]) : fallback
}

export const api = {
  get: <T>(path: string, options?: Omit<RequestOptions, 'body'>) =>
    sendJson<T>('GET', path, options),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    sendJson<T>('POST', path, { ...options, body }),
  put: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    sendJson<T>('PUT', path, { ...options, body }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    sendJson<T>('PATCH', path, { ...options, body }),
  delete: <T = void>(path: string, options?: RequestOptions) =>
    sendJson<T>('DELETE', path, options),

  // For Excel exports and PDFs: gives the file and the name the server chose
  async download(
    path: string,
    fallbackName: string,
    options?: Omit<RequestOptions, 'body'>,
  ): Promise<{ blob: Blob; fileName: string }> {
    const response = await send('GET', path, options)
    return { blob: await response.blob(), fileName: fileNameFrom(response, fallbackName) }
  },
}

// The server's field errors by field name, ex: { endDate: 'The end date must be after...' }
export function fieldErrorsOf(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) {
    return {}
  }
  return Object.fromEntries(error.details.map((detail) => [detail.field, detail.message]))
}

export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : SERVER_ERROR
}
