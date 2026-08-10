import { apiRequest } from './client.js';

export async function getDemoUsers(options = {}) {
  const response = await apiRequest('/users', options);
  return Array.isArray(response?.data) ? response.data : [];
}

export async function getUserPreferences(userId, options = {}) {
  const response = await apiRequest(`/users/${encodeURIComponent(userId)}/preferences`, options);
  return response.data;
}

export async function createSubscription(input) {
  const response = await apiRequest('/users/subscriptions', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return response.data;
}

export async function updateUserPreferences(userId, input) {
  const response = await apiRequest(`/users/${encodeURIComponent(userId)}/preferences`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return response.data;
}

export async function unsubscribeUser(userId) {
  const response = await apiRequest(`/users/${encodeURIComponent(userId)}/unsubscribe`, {
    method: 'POST',
  });
  return response.data;
}
