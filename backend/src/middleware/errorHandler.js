import { ApiError } from '../utils/ApiError.js';

export function errorHandler(error, _req, res, _next) {
  let normalizedError = error;

  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    normalizedError = new ApiError(
      400,
      'MALFORMED_JSON',
      'The request body contains malformed JSON.',
    );
  }

  const isExpected = normalizedError instanceof ApiError;
  const status = isExpected ? normalizedError.status : 500;
  const code = isExpected ? normalizedError.code : 'INTERNAL_ERROR';
  const message = isExpected
    ? normalizedError.message
    : 'An unexpected error occurred.';
  const details = isExpected ? normalizedError.details : {};

  if (!isExpected) {
    console.error('Unhandled backend error:', error?.message ?? 'Unknown error');
  }

  res.status(status).json({
    error: {
      code,
      message,
      details,
    },
  });
}
