import { mapOrganizerDashboard } from '../utils/responseMappers.js';

export function createOrganizerController(organizerService) {
  return {
    async getDashboard(req, res) {
      const dashboard = await organizerService.getDashboard(
        req.validated.params.organizerId,
      );
      res.json({ data: mapOrganizerDashboard(dashboard) });
    },
  };
}
