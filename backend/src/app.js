import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { supabase } from './config/supabase.js';
import { createAiController } from './controllers/aiController.js';
import { createGameController } from './controllers/gameController.js';
import { createHealthController } from './controllers/healthController.js';
import { createInvitationController } from './controllers/invitationController.js';
import { createOrganizerController } from './controllers/organizerController.js';
import { createSportController } from './controllers/sportController.js';
import { createUserController } from './controllers/userController.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFound } from './middleware/notFound.js';
import { createAiRouter } from './routes/aiRoutes.js';
import { createGameRouter } from './routes/gameRoutes.js';
import { createInvitationRouter } from './routes/invitationRoutes.js';
import { createOrganizerRouter } from './routes/organizerRoutes.js';
import { createSportRouter } from './routes/sportRoutes.js';
import { createUserRouter } from './routes/userRoutes.js';
import { createGameService } from './services/gameService.js';
import { createAiService } from './services/ai/aiService.js';
import { createHealthService } from './services/healthService.js';
import { createInvitationService } from './services/invitationService.js';
import { createOrganizerService } from './services/organizerService.js';
import { createSportService } from './services/sportService.js';
import { createUserService } from './services/userService.js';
import { asyncHandler } from './utils/asyncHandler.js';
import { createInvitationEventHub } from './utils/invitationEventHub.js';

export function createApp({
  supabaseClient = supabase,
  services = {},
  invitationEventHub = createInvitationEventHub(),
} = {}) {
  const app = express();
  const healthService = services.healthService ?? createHealthService(supabaseClient);
  const sportService = services.sportService ?? createSportService(supabaseClient);
  const userService = services.userService ?? createUserService(supabaseClient);
  const gameService = services.gameService ?? createGameService(supabaseClient);
  const invitationService = services.invitationService
    ?? createInvitationService(supabaseClient);
  const organizerService = services.organizerService
    ?? createOrganizerService(supabaseClient);
  const aiService = services.aiService ?? createAiService({
    config: env.ai,
    sportService,
  });
  const aiController = createAiController(aiService);
  const healthController = createHealthController(healthService);
  const sportController = createSportController(sportService);
  const userController = createUserController(userService);
  const gameController = createGameController(gameService, invitationEventHub);
  const invitationController = createInvitationController(invitationService, invitationEventHub);
  const organizerController = createOrganizerController(organizerService);

  app.disable('x-powered-by');
  app.use(cors({ origin: env.frontendOrigin }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', asyncHandler(healthController.getHealth));
  app.use('/api/ai', createAiRouter(aiController));
  app.use('/api/sports', createSportRouter(sportController));
  app.use('/api/users', createUserRouter(userController));
  app.use('/api/games', createGameRouter(gameController));
  app.use('/api', createInvitationRouter(invitationController));
  app.use('/api/organizers', createOrganizerRouter(organizerController));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

const app = createApp();

export default app;
