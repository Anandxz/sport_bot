import { useEffect, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import Alert from '../components/feedback/Alert.jsx';
import EmptyState from '../components/feedback/EmptyState.jsx';
import LoadingState from '../components/feedback/LoadingState.jsx';
import GameSummary from '../components/games/GameSummary.jsx';
import { useDemoPersona } from '../context/DemoPersonaContext.jsx';
import { useInvitation } from '../hooks/useInvitations.js';
import { formatGameStart } from '../utils/dateTime.js';

function SuccessIcon() {
  return <svg viewBox="0 0 32 32" aria-hidden="true"><path d="m7 16 6 6L26 9" /></svg>;
}

export default function JoinSuccessPage() {
  const { invitationId } = useParams();
  const { selectedPersonaId, status: personaStatus } = useDemoPersona();
  const { invitation, status, error, reload } = useInvitation(invitationId, selectedPersonaId);
  const resultRef = useRef(null);

  useEffect(() => {
    if (status === 'ready' && invitation?.status === 'ACCEPTED') {
      resultRef.current?.focus();
    }
  }, [status, invitation]);

  return (
    <div className="product-page content-narrow join-result-page">
      {(personaStatus === 'loading' || status === 'loading') && <LoadingState label="Confirming your place" />}

      {personaStatus !== 'loading' && !selectedPersonaId && (
        <EmptyState title="Choose the invited persona" description="Select a demo persona to confirm this invitation." />
      )}

      {status === 'error' && (
        ['INVITATION_PLAYER_MISMATCH', 'INVITATION_NOT_FOUND'].includes(error?.code)
          ? <EmptyState title="Invitation not available" description="This invitation is not available to the selected demo persona." action={<Link className="button button--secondary" to="/inbox">Back to inbox</Link>} />
          : <Alert variant="error" title="Join details couldn't be loaded"><button className="text-button" type="button" onClick={reload}>Retry</button></Alert>
      )}

      {status === 'ready' && invitation?.status !== 'ACCEPTED' && (
        <EmptyState
          title="Join not confirmed"
          description="The invitation source of truth does not show a successful join. Review its current status in the inbox."
          action={<Link className="button button--secondary" to={`/inbox/${invitationId}`}>View invitation</Link>}
        />
      )}

      {status === 'ready' && invitation?.status === 'ACCEPTED' && (
        <>
          <section ref={resultRef} className="join-result-hero" tabIndex="-1">
            <span className="join-result-hero__icon"><SuccessIcon /></span>
            <p className="eyebrow">Place confirmed</p>
            <h1>You're in</h1>
            <p>Your spot is confirmed for {invitation.game.sport.name} at {invitation.game.venueName}.</p>
          </section>
          <GameSummary
            sport={invitation.game.sport.name}
            venueName={invitation.game.venueName}
            locationLabel={invitation.game.locationLabel}
            dateLabel={formatGameStart(invitation.game.startsAt)}
            initialSpots={invitation.game.initialSpots}
            availableSpots={invitation.game.availableSpots}
            status={invitation.game.status}
          />
          <section className="organizer-contact" aria-labelledby="organizer-contact-title">
            <div>
              <p className="eyebrow">Organizer</p>
              <h2 id="organizer-contact-title">{invitation.game.organizer?.name ?? 'Game organizer'}</h2>
              <p>{invitation.game.organizer?.locationLabel}</p>
            </div>
            {invitation.contact?.canViewOrganizerPhone ? (
              <div className="organizer-contact__phone">
                <span>Shared contact</span>
                <strong>{invitation.contact.organizerPhone}</strong>
              </div>
            ) : (
              <p className="organizer-contact__unavailable">Organizer contact isn't available for this game.</p>
            )}
          </section>
          <Link className="button button--primary join-result-page__back" to="/inbox">Back to inbox</Link>
        </>
      )}
    </div>
  );
}
