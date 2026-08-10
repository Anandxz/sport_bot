import { apiRequest } from './client.js';

export async function getSports(options = {}) {
  const response = await apiRequest('/sports', options);
  return Array.isArray(response?.data) ? response.data : [];
}
