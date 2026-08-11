function HeaderIcon({ type }) {
  if (type === 'menu') return <svg viewBox="0 0 24 24"><path d="M5 7h14M5 12h14M5 17h14" /></svg>;
  if (type === 'search') return <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path d="m16.5 16.5 4 4" /></svg>;
  return <svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="12" cy="19" r="1" /></svg>;
}

export default function BusinessChatHeader({ selectedPersona, onOpenSidebar }) {
  return (
    <header className="wa-chat-header">
      <button className="wa-icon-button wa-chat-header__menu" type="button" onClick={onOpenSidebar} aria-label="Open chats">
        <HeaderIcon type="menu" />
      </button>
      <span className="wa-business-avatar" aria-hidden="true">ABC</span>
      <div className="wa-chat-header__identity">
        <span><strong>ABC Sports</strong><span className="wa-verified" aria-label="Verified fictional business">✓</span></span>
        <small>Sports community desk · chatting with {selectedPersona?.name ?? 'demo player'}</small>
      </div>
      <button className="wa-icon-button" type="button" disabled aria-label="Search conversation unavailable in demo">
        <HeaderIcon type="search" />
      </button>
      <button className="wa-icon-button" type="button" disabled aria-label="More options unavailable in demo">
        <HeaderIcon type="more" />
      </button>
    </header>
  );
}
