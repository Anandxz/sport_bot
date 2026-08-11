const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL || '/api';
const API_BASE_URL = configuredBaseUrl.replace(/\/$/, '');

export function apiUrl(path) {
  return `${API_BASE_URL}${path}`;
}

export class ApiClientError extends Error {
  constructor(message, { code = 'REQUEST_FAILED', status = 0, details = {} } = {}) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response;
  try {
    response = await fetch(apiUrl(path), { ...options, headers });
  } catch (error) {
    if (error.name === 'AbortError') {
      throw error;
    }
    throw new ApiClientError('PlayNear could not reach the API.', {
      code: 'NETWORK_ERROR',
    });
  }

  const text = await response.text();
  let payload = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      throw new ApiClientError('The API returned an unreadable response.', {
        code: 'INVALID_RESPONSE',
        status: response.status,
      });
    }
  }

  if (!response.ok) {
    throw new ApiClientError(
      payload?.error?.message || 'The request could not be completed.',
      {
        code: payload?.error?.code,
        status: response.status,
        details: payload?.error?.details ?? {},
      },
    );
  }

  return payload;
}
