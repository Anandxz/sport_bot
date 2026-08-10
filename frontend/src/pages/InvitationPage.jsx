import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { respondToInvitation } from '../api/invitations.js';
import Alert from '../components/feedback/Alert.jsx';
import EmptyState from '../components/feedback/EmptyState.jsx';
import LoadingState from '../components/feedback/LoadingState.jsx';
import ConversationList from '../components/inbox/ConversationList.jsx';
import InvitationMessage from '../components/inbox/InvitationMessage.jsx';
import ResponseActions from '../components/inbox/ResponseActions.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import { useDemoPersona } from '../context/DemoPersonaContext.jsx';
import { useInvitation, usePlayerInvitations } from '../hooks/useInvitations.js';
import {
  getUnavailableReason,
  unavailableContent,
  unavailableErrorCodes,
} from '../utils/invitationState.js';

function BackIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12.5 4-6 6 6 6" /></svg>
  );
}

function ResponseState({ variant, title, description, action }) {
  return (
    <div className={`response-state response-state--${variant}`} tabIndex="-1">
      <span className="response-state__mark" aria-hidden="true" />
      <div>
        <strong>{title}</strong>
        <p>{description}</p>
        {action}
      </div>
    </div>
  );
}

export default function InvitationPage() {
  const { invitationId } = useParams();
  const navigate = useNavigate();
  const { selectedPersona, selectedPersonaId, status: personaStatus } = useDemoPersona();
  const listResource = usePlayerInvitations(selectedPersonaId);
  const detailResource = useInvitation(invitationId, selectedPersonaId);
  const [pendingAction, setPendingAction] = useState(null);
  const [actionError, setActionError] = useState(null);
  const stateRef = useRef(null);

  async function handleResponse(response) {
    if (pendingAction || !selectedPersonaId) return;
    setPendingAction(response);
    setActionError(null);
    try {
      await respondToInvitation(invitationId, selectedPersonaId, response);
      if (response === 'ACCEPT') {
        navigate(`/join/${invitationId}/success`);
      } else {
        await detailResource.reload();
        await listResource.reload();
        requestAnimationFrame(() => stateRef.current?.focus());
      }
    } catch (error) {
      if (['ALREADY_ACCEPTED', 'PLAYER_ALREADY_JOINED'].includes(error.code)) {
        navigate(`/join/${invitationId}/success`, { replace: true });
      } else if (error.code === 'ALREADY_DECLINED') {
        await detailResource.reload();
        await listResource.reload();
      } else if (unavailableErrorCodes.has(error.code)) {
        navigate(`/join/${invitationId}/unavailable?reason=${encodeURIComponent(error.code)}`);
      } else if (['INVITATION_PLAYER_MISMATCH', 'INVITATION_NOT_FOUND'].includes(error.code)) {
        navigate(`/join/${invitationId}/unavailable?reason=${encodeURIComponent(error.code)}`, { replace: true });
      } else {
        setActionError("We couldn't update this invitation. Try again.");
      }
    } finally {
      setPendingAction(null);
    }
  }

  const invitation = detailResource.invitation;

  function responseContent() {
    if (!invitation) return null;
    if (invitation.status === 'ACCEPTED') {
      return (
        <ResponseState
          variant="success"
          title="You're in this game"
          description="Your place is confirmed. Organizer contact permissions are available on the success page."
          action={<Link className="text-link" to={`/join/${invitation.id}/success`}>View join details <span aria-hidden="true">→</span></Link>}
        />
      );
    }
    if (invitation.status === 'DECLINED') {
      return (
        <div ref={stateRef} tabIndex="-1">
          <ResponseState
            variant="neutral"
            title="You declined this invitation"
            description="No further action is needed."
            action={<Link className="text-link" to="/inbox">Back to inbox <span aria-hidden="true">→</span></Link>}
          />
        </div>
      );
    }
    if (!invitation.canRespond) {
      const content = unavailableContent[getUnavailableReason(invitation)];
      return (
        <ResponseState
          variant={content.tone}
          title={content.title}
          description={content.description}
          action={<Link className="text-link" to={`/join/${invitation.id}/unavailable`}>View availability <span aria-hidden="true">→</span></Link>}
        />
      );
    }
    return (
      <>
        {actionError && <Alert variant="error" title="Response not sent">{actionError}</Alert>}
        <ResponseActions
          pendingAction={pendingAction}
          onAccept={() => handleResponse('ACCEPT')}
          onDecline={() => handleResponse('DECLINE')}
        />
      </>
    );
  }

  return (
    <div className="product-page inbox-page content-width">
      <PageHeader
        eyebrow="PlayNear / Player inbox"
        title="Nearby games"
        description={selectedPersona ? `Viewing invitations for ${selectedPersona.name}.` : 'Select a demo persona.'}
      />

      <Link className="mobile-back-link" to="/inbox"><BackIcon /> Back to inbox</Link>

      {personaStatus === 'loading' && <LoadingState label="Loading demo persona" />}

      {personaStatus !== 'loading' && !selectedPersonaId && (
        <EmptyState title="Choose a demo persona" description="Select a fictional player from the header to open this invitation." />
      )}

      {selectedPersonaId && (
        <div className="inbox-shell inbox-shell--detail">
          <aside className="conversation-panel">
            <div className="conversation-panel__heading">
              <div><span>Invitations</span><strong>{listResource.status === 'ready' ? listResource.invitations.length : '—'}</strong></div>
              <small>Newest first</small>
            </div>
            {listResource.status === 'error' ? (
              <div className="conversation-panel__error">
                <p>Invitations couldn't be loaded.</p>
                <button className="text-button" type="button" onClick={listResource.reload}>Retry</button>
              </div>
            ) : (
              <ConversationList
                invitations={listResource.invitations}
                selectedId={invitationId}
                loading={listResource.status === 'loading'}
              />
            )}
          </aside>

          <div className="conversation-detail">
            {detailResource.status === 'loading' && (
              <div className="message-loading"><LoadingState label="Loading invitation" /></div>
            )}
            {detailResource.status === 'error' && (
              <EmptyState
                title="Invitation not available"
                description={['INVITATION_PLAYER_MISMATCH', 'INVITATION_NOT_FOUND'].includes(detailResource.error?.code)
                  ? 'This invitation does not belong to the selected demo persona or no longer exists.'
                  : "We couldn't load this invitation. Try again."}
                action={['INVITATION_PLAYER_MISMATCH', 'INVITATION_NOT_FOUND'].includes(detailResource.error?.code)
                  ? <Link className="button button--secondary" to="/inbox">Back to inbox</Link>
                  : <button className="button button--secondary" type="button" onClick={detailResource.reload}>Retry</button>}
              />
            )}
            {detailResource.status === 'ready' && invitation && (
              <InvitationMessage invitation={invitation}>{responseContent()}</InvitationMessage>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
