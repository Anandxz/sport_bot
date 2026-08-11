import { Route, Routes } from 'react-router-dom';
import AppShell from './components/layout/AppShell.jsx';
import CreateGamePage from './pages/CreateGamePage.jsx';
import InboxPage from './pages/InboxPage.jsx';
import InvitationPage from './pages/InvitationPage.jsx';
import JoinSuccessPage from './pages/JoinSuccessPage.jsx';
import JoinUnavailablePage from './pages/JoinUnavailablePage.jsx';
import LandingPage from './pages/LandingPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import OrganizerDashboardPage from './pages/OrganizerDashboardPage.jsx';
import SubscribePage from './pages/SubscribePage.jsx';
import WhatsAppExperiencePage from './features/whatsapp/WhatsAppExperiencePage.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/whatsapp" element={<WhatsAppExperiencePage />} />
      <Route element={<AppShell />}>
        <Route index element={<LandingPage />} />
        <Route path="/subscribe" element={<SubscribePage />} />
        <Route path="/games/new" element={<CreateGamePage />} />
        <Route path="/inbox" element={<InboxPage />} />
        <Route path="/inbox/:invitationId" element={<InvitationPage />} />
        <Route path="/join/:invitationId/success" element={<JoinSuccessPage />} />
        <Route path="/join/:invitationId/unavailable" element={<JoinUnavailablePage />} />
        <Route path="/organizer" element={<OrganizerDashboardPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
