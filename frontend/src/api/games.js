import { apiRequest } from './client.js';

export async function createGame(input) {
  const response = await apiRequest('/games', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return response.data;
}

export async function getOrganizerDashboard(organizerId, options = {}) {
  const response = await apiRequest(`/organizers/${organizerId}/dashboard`, options);
  return response.data;
}

export async function updateGameStatus(gameId, input) {
  const response = await apiRequest(`/games/${gameId}/status`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return response.data;
}
