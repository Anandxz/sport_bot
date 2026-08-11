import { Link } from 'react-router-dom';

function SearchIcon() {
  return <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path d="m16.5 16.5 4 4" /></svg>;
}

export default function ChatSidebar({
  personas,
  selectedPersona,
  selectedPersonaId,
  personaStatus,
  onPersonaChange,
  drawerOpen,
  onClose,
  invitationCount,
}) {
  return (
    <aside className={`wa-sidebar${drawerOpen ? ' wa-sidebar--open' : ''}`} aria-label="Chat list">
      <div className="wa-sidebar__profile">
        <div className="wa-persona-avatar" aria-hidden="true">
          {selectedPersona?.name?.slice(0, 1) ?? '?'}
        </div>
        <div className="wa-sidebar__identity">
          <span>Demo persona</span>
          <select
            aria-label="WhatsApp demo persona"
            disabled={personaStatus !== 'ready'}
            value={selectedPersonaId ?? ''}
            onChange={(event) => onPersonaChange(event.target.value)}
          >
            {personas.map((persona) => (
              <option value={persona.id} key={persona.id}>{persona.name}</option>
            ))}
          </select>
        </div>
        <button className="wa-sidebar__close" type="button" onClick={onClose} aria-label="Close chats">×</button>
      </div>

      <div className="wa-sidebar__brand-row">
        <div>
          <strong>Chats</strong>
          <span>PlayNear simulation</span>
        </div>
        <Link to="/" aria-label="Back to classic PlayNear">Classic UI ↗</Link>
      </div>

      <label className="wa-search">
        <SearchIcon />
        <span className="sr-only">Search chats</span>
        <input type="search" placeholder="Search or start a new chat" disabled title="Only one demo business chat is available" />
      </label>

      <button className="wa-chat-row wa-chat-row--active" type="button" onClick={onClose}>
        <span className="wa-business-avatar" aria-hidden="true">ABC</span>
        <span className="wa-chat-row__body">
          <span className="wa-chat-row__top">
            <strong>ABC Sports</strong>
            <time>now</time>
          </span>
          <span className="wa-chat-row__preview">
            <span>✓✓</span> Create games and receive nearby invites
          </span>
        </span>
        {invitationCount > 0 && <span className="wa-unread" aria-label={`${invitationCount} pending invitations`}>{invitationCount}</span>}
      </button>

      <div className="wa-sidebar__notice">
        <span className="wa-lock-mark" aria-hidden="true" />
        <p>This is a fictional in-app demo. It does not send real WhatsApp messages.</p>
      </div>
    </aside>
  );
}
