export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: unknown;

  constructor(code: string, message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ApiError('INVALID_RESPONSE', 'Server trả về dữ liệu không hợp lệ.', response.status);
  }
}

/** Map a { error } envelope to an ApiError, or throw INVALID_RESPONSE when the body is not a record. */
function toApiError(json: unknown, status: number): ApiError {
  const error = isRecord(json) && isRecord(json.error) ? json.error : {};
  const code = typeof error.code === 'string' ? error.code : 'HTTP_ERROR';
  const message = typeof error.message === 'string' ? error.message : 'Yêu cầu không thành công.';
  return new ApiError(code, message, status, error.details);
}

/** Shared fetch + envelope handling. Returns the whole success envelope (data + siblings). */
async function send(path: string, init: RequestInit = {}): Promise<Record<string, unknown> | undefined> {
  const hasBody = init.body !== undefined;
  const response = await fetch(path, {
    ...init,
    credentials: 'include',
    headers: {
      ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  });

  if (response.status === 204) return undefined;

  const json = await readJson(response);
  if (!response.ok) {
    throw toApiError(json, response.status);
  }
  if (!isRecord(json) || !('data' in json)) {
    throw new ApiError('INVALID_RESPONSE', 'Response không đúng envelope {data}.', response.status);
  }
  return json;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  return (await send(path, init))?.data as T;
}

/** GET trả nguyên envelope, dùng khi cần `pagination`, `previousId`, `nextId`. */
export async function apiEnvelope<T extends { data: unknown }>(path: string): Promise<T> {
  return (await send(path)) as T;
}

export async function apiRequestVoid(path: string, init: RequestInit = {}): Promise<void> {
  await send(path, init);
}

export const api = {
  get: <T>(path: string): Promise<T> => apiRequest<T>(path),
  post: <T>(path: string, body?: unknown): Promise<T> =>
    apiRequest<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) }),
  patch: <T>(path: string, body?: unknown): Promise<T> =>
    apiRequest<T>(path, { method: 'PATCH', body: body === undefined ? undefined : JSON.stringify(body) }),
};
