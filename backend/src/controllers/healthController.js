export function createHealthController(healthService) {
  return {
    async getHealth(_req, res) {
      await healthService.checkConnection();
      res.json({
        status: 'ok',
        service: 'playnear-api',
        database: 'connected',
      });
    },
  };
}
