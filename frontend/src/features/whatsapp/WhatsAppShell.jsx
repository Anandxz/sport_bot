import BusinessChatHeader from './BusinessChatHeader.jsx';
import ChatSidebar from './ChatSidebar.jsx';

export default function WhatsAppShell({
  personas,
  selectedPersona,
  selectedPersonaId,
  personaStatus,
  onPersonaChange,
  drawerOpen,
  onOpenSidebar,
  onCloseSidebar,
  invitationCount,
  timeline,
  composer,
}) {
  return (
    <div className="wa-experience">
      <div className="wa-experience__top" aria-hidden="true" />
      <div className="wa-window">
        {drawerOpen && <button className="wa-drawer-scrim" type="button" onClick={onCloseSidebar} aria-label="Close chats" />}
        <ChatSidebar
          personas={personas}
          selectedPersona={selectedPersona}
          selectedPersonaId={selectedPersonaId}
          personaStatus={personaStatus}
          onPersonaChange={onPersonaChange}
          drawerOpen={drawerOpen}
          onClose={onCloseSidebar}
          invitationCount={invitationCount}
        />
        <main className="wa-chat" aria-label="ABC Sports conversation">
          <BusinessChatHeader selectedPersona={selectedPersona} onOpenSidebar={onOpenSidebar} />
          {timeline}
          {composer}
        </main>
      </div>
    </div>
  );
}
