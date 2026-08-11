export function createAiController(aiService) {
  return {
    async parseGame(req, res) {
      const extraction = await aiService.extractGameDetails(req.validated.body.text);
      res.json({ data: extraction });
    },
  };
}
