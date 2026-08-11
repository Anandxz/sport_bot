import { mapSport } from '../utils/responseMappers.js';

export function createSportController(sportService) {
  return {
    async listSports(_req, res) {
      const sports = await sportService.listActiveSports();
      res.json({ data: sports.map(mapSport) });
    },
  };
}
