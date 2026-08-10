import { Link } from 'react-router-dom';
import Alert from '../components/feedback/Alert.jsx';
import EmptyState from '../components/feedback/EmptyState.jsx';
import LoadingState from '../components/feedback/LoadingState.jsx';
import ConversationList from '../components/inbox/ConversationList.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import { useDemoPersona } from '../context/DemoPersonaContext.jsx';
import { usePlayerInvitations } from '../hooks/useInvitations.js';

function InboxIcon() {
  return (
    <svg viewBox="0 0 24 24">
      <path d="M4 5h16v14H4z M4 14h4l2 2h4l2-2h4" />
    </svg>
  );
}

export default function InboxPage() {
  const { selectedPersona, selectedPersonaId, status: personaStatus } = useDemoPersona();
  const { invitations, status, reload } = usePlayerInvitations(selectedPersonaId);

  return (
    <div className="product-page inbox-page content-width">
      <PageHeader
        eyebrow="PlayNear / Player inbox"
        title="Nearby games"
        description={selectedPersona
          ? `Game invitations matched for ${selectedPersona.name}.`
          : 'Select a demo persona to see their nearby invitations.'}
        action={<Link className="button button--secondary" to="/subscribe">Review preferences</Link>}
      />

      {personaStatus === 'loading' && <LoadingState label="Loading demo persona" />}

      {personaStatus !== 'loading' && !selectedPersonaId && (
        <EmptyState
          icon={<InboxIcon />}
          title="Choose a demo persona"
          description="Select a fictional player from the header to open their invitation inbox."
        />
      )}

      {selectedPersonaId && status === 'error' && (
        <Alert variant="error" title="We couldn't load your invitations">
          <span>Check the API connection and try again. </span>
          <button className="text-button" type="button" onClick={reload}>Retry</button>
        </Alert>
      )}

      {selectedPersonaId && status === 'ready' && invitations.length === 0 && (
        <EmptyState
          icon={<InboxIcon />}
          title="No game invites yet"
          description="Once a nearby game matches your sports and distance preferences, it will appear here."
          action={<Link className="button button--secondary" to="/subscribe">Review preferences</Link>}
        />
      )}

      {selectedPersonaId && (status === 'loading' || invitations.length > 0) && (
        <div className="inbox-shell inbox-shell--list">
          <aside className="conversation-panel">
            <div className="conversation-panel__heading">
              <div>
                <span>Invitations</span>
                <strong>{status === 'ready' ? invitations.length : '—'}</strong>
              </div>
              <small>Newest first</small>
            </div>
            <ConversationList invitations={invitations} loading={status === 'loading'} />
          </aside>
          <section className="inbox-selection" aria-label="Invitation selection">
            <div className="inbox-selection__mark" aria-hidden="true"><InboxIcon /></div>
            <h2>Select an invitation</h2>
            <p>Open a conversation to review the game and respond.</p>
          </section>
        </div>
      )}
    </div>
  );
}
