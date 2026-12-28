import type {
  FormForgeBaseURLParams,
  FormForgeBaseURLParamsInput,
  FormForgeBeforeRequestContext,
  FormForgeClientConfig,
  FormForgeHttpAdapter,
  FormForgeHttpRequest,
  FormForgeHttpResponse,
  FormForgeJsonObject,
  FormForgeJsonValue
} from '../types'
import { normalizeFormForgeClientError, normalizeNetworkFormForgeError } from '../validation/errors'
import { isFormForgeJsonObject } from '../utils/object'

function normalizeBaseUrl(baseURL: string | undefined): string {
  if (baseURL === undefined || baseURL === '') {
    return '/api/formforge/v1'
  }

  if (baseURL.endsWith('/')) {
    return baseURL.slice(0, -1)
  }

  return baseURL
}

function resolveBaseURLParams(input: FormForgeBaseURLParamsInput | undefined): FormForgeBaseURLParams {
  if (input === undefined) {
    return {}
  }

  if (typeof input === 'function') {
    return input()
  }

  return input
}

export function resolveBaseURL(baseURLTemplate: string, paramsInput: FormForgeBaseURLParamsInput | undefined): string {
  if (!baseURLTemplate.includes('{')) {
    return baseURLTemplate
  }

  const params = resolveBaseURLParams(paramsInput)

  return baseURLTemplate.replaceAll(/\{([a-zA-Z0-9_]+)\}/g, (token: string, key: string) => {
    const value = params[key]

    if (value === undefined || value === '') {
      return token
    }

    return encodeURIComponent(String(value))
  })
}

function normalizePath(path: string): string {
  if (path.startsWith('/')) {
    return path
  }

  return `/${path}`
}

function appendQuery(path: string, query: Record<string, string | number | boolean | undefined> | undefined): string {
  if (query === undefined) {
    return path
  }

  const queryParams: URLSearchParams = new URLSearchParams()

  for (const [key, value] of Object.entries(query)) {
    if (value === undefined) {
      continue
    }

    queryParams.set(key, String(value))
  }

  const rawQuery: string = queryParams.toString()
  if (rawQuery.length === 0) {
    return path
  }

  return `${path}?${rawQuery}`
}

function toJsonPayload(text: string): FormForgeJsonValue | null {
  if (text.length === 0) {
    return null
  }

  try {
    return JSON.parse(text) as FormForgeJsonValue
  } catch {
    return null
  }
}

async function parseResponsePayload(response: Response): Promise<FormForgeJsonObject | null> {
  if (response.status === 204) {
    return null
  }

  const text: string = await response.text()
  const jsonPayload: FormForgeJsonValue | null = toJsonPayload(text)

  if (isFormForgeJsonObject(jsonPayload)) {
    return jsonPayload
  }

  if (text.length > 0) {
    return {
      message: text
    }
  }

  return null
}

async function runBeforeRequest(
  callback: FormForgeClientConfig['beforeRequest'],
  request: FormForgeHttpRequest,
  headers: Record<string, string>,
  url: string
): Promise<void> {
  if (callback === undefined) {
    return
  }

  const safeHeaders: Record<string, string> = { ...headers }

  for (const headerName of Object.keys(safeHeaders)) {
    if (headerName.toLowerCase() === 'x-formforge-access-token') {
      safeHeaders[headerName] = '[redacted]'
    }
  }

  const requestHeaders = request.headers === undefined ? undefined : { ...request.headers }

  if (requestHeaders !== undefined) {
    for (const headerName of Object.keys(requestHeaders)) {
      if (headerName.toLowerCase() === 'x-formforge-access-token') {
        requestHeaders[headerName] = '[redacted]'
      }
    }
  }

  const safeRequest: FormForgeHttpRequest = {
    ...request,
    headers: requestHeaders,
    json: request.sensitive && request.json !== undefined ? { redacted: true } : request.json
  }

  const context: FormForgeBeforeRequestContext = {
    request: safeRequest,
    headers: safeHeaders,
    url
  }

  await callback(context)

  for (const headerName of Object.keys(headers)) {
    if (headerName.toLowerCase() !== 'x-formforge-access-token' && safeHeaders[headerName] === undefined) {
      delete headers[headerName]
    }
  }

  for (const [headerName, headerValue] of Object.entries(safeHeaders)) {
    if (headerName.toLowerCase() !== 'x-formforge-access-token') {
      headers[headerName] = headerValue
    }
  }
}

export function createFormForgeHttpAdapter(config: FormForgeClientConfig = {}): FormForgeHttpAdapter {
  const baseURLTemplate: string = normalizeBaseUrl(config.baseURL)
  const fetchImpl: typeof fetch = config.fetch ?? fetch
  const defaultHeaders: Record<string, string> = {
    Accept: 'application/json',
    ...(config.headers ?? {})
  }
  const credentials: RequestCredentials = config.credentials ?? 'include'

  return async function formForgeHttpAdapter<TData>(request: FormForgeHttpRequest): Promise<FormForgeHttpResponse<TData>> {
    const endpointPath: string = normalizePath(request.path)
    const resolvedBaseURL: string = resolveBaseURL(baseURLTemplate, config.baseURLParams)
    const targetPath: string = appendQuery(`${resolvedBaseURL}${endpointPath}`, request.query)

    const headers: Record<string, string> = {
      ...defaultHeaders,
      ...(request.headers ?? {})
    }

    let body: BodyInit | undefined = request.body

    if (request.json !== undefined) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(request.json)
    }

    await runBeforeRequest(config.beforeRequest, request, headers, targetPath)

    let response: Response

    try {
      response = await fetchImpl(targetPath, {
        method: request.method,
        headers,
        credentials,
        body
      })
    } catch {
      throw normalizeNetworkFormForgeError('Network request failed')
    }

    const payload = await parseResponsePayload(response).catch(() => {
      throw normalizeNetworkFormForgeError('Incomplete response')
    })

    if (!response.ok) {
      throw normalizeFormForgeClientError(response.status, payload)
    }

    const data: TData = (payload ?? {}) as TData

    return {
      status: response.status,
      headers: response.headers,
      data
    }
  }
}
