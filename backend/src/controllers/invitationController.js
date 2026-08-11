import {
  mapInvitation,
  mapInvitationResponse,
} from '../utils/responseMappers.js';

function writeInvitationEvent(res, event) {
  res.write(`id: ${event.id}\n`);
  res.write(`event: ${event.type}\n`);
  res.write(`data: ${JSON.stringify({ reason: event.reason })}\n\n`);
}

export function createInvitationController(
  invitationService,
  invitationEventHub,
  { heartbeatMs = 20_000 } = {},
) {
  return {
    async listPlayerInvitations(req, res) {
      const invitations = await invitationService.listForPlayer(
        req.validated.params.playerId,
      );
      res.json({ data: invitations.map((invitation) => mapInvitation(invitation)) });
    },

    async getInvitation(req, res) {
      const invitation = await invitationService.getInvitation(
        req.validated.params.invitationId,
        req.validated.query.playerId,
      );
      res.json({ data: mapInvitation(invitation.record, invitation.contact) });
    },

    async respond(req, res) {
      const result = await invitationService.respond(
        req.validated.params.invitationId,
        req.validated.body,
      );
      res.json({ data: mapInvitationResponse(result.outcome, result.contact) });
    },

    streamPlayerInvitationEvents(req, res) {
      const { playerId } = req.validated.params;
      res.status(200);
      res.set({
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.flushHeaders?.();
      res.write('retry: 5000\n\n');

      const unsubscribe = invitationEventHub.subscribe(
        playerId,
        (event) => writeInvitationEvent(res, event),
      );
      const heartbeat = setInterval(() => {
        if (!res.writableEnded) res.write(': keep-alive\n\n');
      }, heartbeatMs);

      let closed = false;
      const close = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
      };
      req.once('close', close);
      res.once?.('close', close);
    },
  };
}
