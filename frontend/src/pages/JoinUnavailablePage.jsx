import { useEffect, useRef } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import Alert from '../components/feedback/Alert.jsx';
import EmptyState from '../components/feedback/EmptyState.jsx';
import LoadingState from '../components/feedback/LoadingState.jsx';
import GameSummary from '../components/games/GameSummary.jsx';
import { useDemoPersona } from '../context/DemoPersonaContext.jsx';
import { useInvitation } from '../hooks/useInvitations.js';
import { formatGameStart } from '../utils/dateTime.js';
import { getUnavailableReason, unavailableContent } from '../utils/invitationState.js';

function UnavailableIcon() {
  return <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 5v13M16 24v1" /></svg>;
}

export default function JoinUnavailablePage() {
  const { invitationId } = useParams();
  const [searchParams] = useSearchParams();
  const requestedReason = searchParams.get('reason') || 'GAME_NOT_OPEN';
  const { selectedPersonaId, status: personaStatus } = useDemoPersona();
  const { invitation, status, error, reload } = useInvitation(invitationId, selectedPersonaId);

  const errorReason = ['INVITATION_NOT_FOUND', 'INVITATION_PLAYER_MISMATCH'].includes(error?.code)
    ? error.code
    : requestedReason;
  const reason = invitation ? getUnavailableReason(invitation, requestedReason) : errorReason;
  const content = unavailableContent[reason] ?? unavailableContent.GAME_NOT_OPEN;
  const privateOrMissingError = ['INVITATION_NOT_FOUND', 'INVITATION_PLAYER_MISMATCH'].includes(error?.code);
  const resultRef = useRef(null);

  useEffect(() => {
    if (status === 'ready' || (status === 'error' && privateOrMissingError)) {
      resultRef.current?.focus();
    }
  }, [status, privateOrMissingError]);

  return (
    <div className="product-page content-narrow join-result-page">
      {(personaStatus === 'loading' || status === 'loading') && <LoadingState label="Checking invitation availability" />}

      {personaStatus !== 'loading' && !selectedPersonaId && (
        <EmptyState title="Choose the invited persona" description="Select a demo persona to review this invitation." />
      )}

      {status === 'error' && !privateOrMissingError && (
        <Alert variant="error" title="Availability couldn't be checked">
          <span>Try again to load the current invitation state. </span>
          <button className="text-button" type="button" onClick={reload}>Retry</button>
        </Alert>
      )}

      {status === 'ready' && invitation?.status === 'ACCEPTED' ? (
        <EmptyState
          title="You're already in this game"
          description="The invitation is accepted. Open the confirmed join details instead."
          action={<Link className="button button--primary" to={`/join/${invitationId}/success`}>View join details</Link>}
        />
      ) : status === 'ready' && invitation?.status === 'DECLINED' ? (
        <EmptyState
          title="You passed on this game"
          description="This invitation is declined and no further action is available."
          action={<Link className="button button--secondary" to="/inbox">Back to inbox</Link>}
        />
      ) : (status === 'ready' || (status === 'error' && privateOrMissingError)) && (
        <>
          <section ref={resultRef} className={`join-result-hero join-result-hero--${content.tone}`} tabIndex="-1">
            <span className="join-result-hero__icon"><UnavailableIcon /></span>
            <p className="eyebrow">{content.eyebrow}</p>
            <h1>{content.title}</h1>
            <p>{content.description}</p>
          </section>
          {invitation && (
            <GameSummary
              sport={invitation.game.sport.name}
              venueName={invitation.game.venueName}
              locationLabel={invitation.game.locationLabel}
              dateLabel={formatGameStart(invitation.game.startsAt)}
              initialSpots={invitation.game.initialSpots}
              availableSpots={invitation.game.availableSpots}
              status={invitation.game.status}
            />
          )}
          <Link className="button button--secondary join-result-page__back" to="/inbox">Back to inbox</Link>
        </>
      )}
    </div>
  );
}
