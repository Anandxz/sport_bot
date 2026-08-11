import { apiRequest, apiUrl } from './client.js';

export function getInvitationEventsUrl(playerId) {
  return apiUrl(`/players/${encodeURIComponent(playerId)}/invitation-events`);
}

export async function getPlayerInvitations(playerId, options = {}) {
  const response = await apiRequest(
    `/players/${encodeURIComponent(playerId)}/invitations`,
    options,
  );
  return Array.isArray(response?.data) ? response.data : [];
}

export async function getInvitation(invitationId, playerId, options = {}) {
  const query = new URLSearchParams({ playerId });
  const response = await apiRequest(
    `/invitations/${encodeURIComponent(invitationId)}?${query}`,
    options,
  );
  return response.data;
}

export async function respondToInvitation(invitationId, playerId, response) {
  const result = await apiRequest(
    `/invitations/${encodeURIComponent(invitationId)}/respond`,
    {
      method: 'POST',
      body: JSON.stringify({ playerId, response }),
    },
  );
  return result.data;
}
