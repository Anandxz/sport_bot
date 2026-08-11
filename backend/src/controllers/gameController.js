import { mapGameSummary } from '../utils/responseMappers.js';

export function createGameController(gameService, invitationEventHub) {
  return {
    async createGame(req, res) {
      const created = await gameService.createGame(req.validated.body);
      if (created.invitationCount > 0) {
        if (created.invitationTargetsResolved) {
          invitationEventHub.publish(created.invitedPlayerIds ?? []);
        } else {
          invitationEventHub.broadcast();
        }
      }
      res.status(201).json({
        data: {
          game: mapGameSummary(created.game),
          matching: { invitationCount: created.invitationCount },
        },
      });
    },

    async getGame(req, res) {
      const game = await gameService.getGame(req.validated.params.gameId);
      res.json({ data: mapGameSummary(game) });
    },

    async updateStatus(req, res) {
      const game = await gameService.updateStatus(
        req.validated.params.gameId,
        req.validated.body,
      );
      res.json({ data: mapGameSummary(game) });
    },
  };
}
