import { apiRequest } from './client.js';

export async function parseGameDescription(text, options = {}) {
  const response = await apiRequest('/ai/parse-game', {
    ...options,
    method: 'POST',
    body: JSON.stringify({ text }),
  });
  return response.data;
}
