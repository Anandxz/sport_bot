import {
  mapDemoUser,
  mapUnsubscribeResult,
  mapUserPreferences,
} from '../utils/responseMappers.js';

export function createUserController(userService) {
  return {
    async listUsers(_req, res) {
      const users = await userService.listDemoUsers();
      res.json({ data: users.map(mapDemoUser) });
    },

    async createSubscription(req, res) {
      const created = await userService.createSubscription(req.validated.body);
      res.status(201).json({ data: { id: created.userId } });
    },

    async getPreferences(req, res) {
      const user = await userService.getUserPreferences(req.validated.params.userId);
      res.json({ data: mapUserPreferences(user) });
    },

    async updatePreferences(req, res) {
      const user = await userService.updateUserPreferences(
        req.validated.params.userId,
        req.validated.body,
      );
      res.json({ data: mapUserPreferences(user) });
    },

    async unsubscribe(req, res) {
      const user = await userService.unsubscribe(req.validated.params.userId);
      res.json({ data: mapUnsubscribeResult(user) });
    },
  };
}
