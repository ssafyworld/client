const BASE_URL = import.meta.env.VITE_API_BASE_URL
const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS']

export type FieldErrors = Record<string, string[]>

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly fields: FieldErrors,
  ) {
    super(Object.values(fields).flat()[0] ?? `요청에 실패했습니다. (${status})`)
  }
}

function readCookie(name: string) {
  return document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${name}=`))
    ?.slice(name.length + 1)
}

async function csrfToken() {
  if (!readCookie('csrftoken')) {
    await fetch(`${BASE_URL}/api/auth/csrf/`, { credentials: 'include' })
  }
  return readCookie('csrftoken') ?? ''
}

function toMessages(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(toMessages)
  if (value && typeof value === 'object') return Object.values(value).flatMap(toMessages)
  return [String(value)]
}

function toFieldErrors(data: unknown): FieldErrors {
  if (!data || typeof data !== 'object') return {}
  return Object.fromEntries(Object.entries(data).map(([key, value]) => [key, toMessages(value)]))
}

export interface RequestOptions {
  timeoutMs?: number
}

export async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  options: RequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (!SAFE_METHODS.includes(method)) headers['X-CSRFToken'] = await csrfToken()

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    credentials: 'include',
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: options.timeoutMs === undefined ? undefined : AbortSignal.timeout(options.timeoutMs),
  })

  if (response.status === 204) return undefined as T
  const data: unknown = await response.json().catch(() => ({}))
  if (!response.ok) throw new ApiError(response.status, toFieldErrors(data))
  return data as T
}

export function sendKeepalive(method: string, path: string) {
  fetch(`${BASE_URL}${path}`, {
    method,
    keepalive: true,
    credentials: 'include',
    headers: { 'X-CSRFToken': readCookie('csrftoken') ?? '' },
  }).catch(() => {})
}

export function formErrors(error: unknown, fields: readonly string[]): FieldErrors {
  if (!(error instanceof ApiError)) return { form: ['서버에 연결할 수 없습니다.'] }
  const result: FieldErrors = {}
  const form: string[] = []
  for (const [key, messages] of Object.entries(error.fields)) {
    if (fields.includes(key)) result[key] = messages
    else form.push(...messages)
  }
  if (form.length === 0 && Object.keys(result).length === 0) form.push(error.message)
  return { ...result, form }
}
