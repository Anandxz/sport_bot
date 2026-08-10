import { useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { updateGameStatus } from '../api/games.js';
import Alert from '../components/feedback/Alert.jsx';
import EmptyState from '../components/feedback/EmptyState.jsx';
import LoadingState from '../components/feedback/LoadingState.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import OrganizerGameDetail from '../components/organizer/OrganizerGameDetail.jsx';
import OrganizerGameList from '../components/organizer/OrganizerGameList.jsx';
import { useDemoPersona } from '../context/DemoPersonaContext.jsx';
import { useOrganizerDashboard } from '../hooks/useOrganizerDashboard.js';

const conflictCodes = new Set([
  'GAME_STATUS_CONFLICT',
  'INVALID_GAME_STATUS_TRANSITION',
  'GAME_NOT_ELAPSED',
]);

function lifecycleErrorMessage(error, requestedStatus) {
  if (error.code === 'GAME_NOT_ELAPSED') return 'This game has not started yet, so it cannot be completed.';
  if (error.code === 'ORGANIZER_MISMATCH') return 'This game belongs to a different demo organizer.';
  if (['GAME_STATUS_CONFLICT', 'INVALID_GAME_STATUS_TRANSITION'].includes(error.code)) {
    return 'The game status changed before this action completed. The dashboard has been refreshed.';
  }
  return requestedStatus === 'CANCELLED'
    ? "We couldn't cancel this game. Try again."
    : "We couldn't complete this game. Try again.";
}

function DashboardSkeleton() {
  return (
    <div className="organizer-dashboard-skeleton" role="status" aria-label="Loading organizer dashboard">
      <div className="skeleton-block organizer-dashboard-skeleton__list" />
      <div className="skeleton-block organizer-dashboard-skeleton__detail" />
    </div>
  );
}

function DashboardSummary({ games }) {
  const totals = useMemo(() => ({
    activeGames: games.filter((game) => ['OPEN', 'FULL'].includes(game.status)).length,
    joined: games.reduce((total, game) => total + game.joinedCount, 0),
    openSpots: games.reduce((total, game) => total + (game.status === 'OPEN' ? game.availableSpots : 0), 0),
  }), [games]);

  return (
    <dl className="dashboard-summary" aria-label="Organizer game summary">
      <div><dt>Active games</dt><dd>{totals.activeGames}</dd></div>
      <div><dt>Players joined</dt><dd>{totals.joined}</dd></div>
      <div><dt>Open spots</dt><dd>{totals.openSpots}</dd></div>
    </dl>
  );
}

export default function OrganizerDashboardPage() {
  const { selectedPersona, selectedPersonaId, status: personaStatus, retry: retryPersonas } = useDemoPersona();
  const { data, status, reload } = useOrganizerDashboard(selectedPersonaId);
  const [searchParams, setSearchParams] = useSearchParams();
  const [feedback, setFeedback] = useState(null);
  const [actionPending, setActionPending] = useState(false);
  const currentPersonaRef = useRef(selectedPersonaId);
  currentPersonaRef.current = selectedPersonaId;

  const games = data?.games ?? [];
  const requestedGameId = searchParams.get('game');
  const selectedGame = games.find((game) => game.id === requestedGameId) ?? games[0] ?? null;

  function selectGame(gameId) {
    setFeedback(null);
    setSearchParams({ game: gameId });
    if (window.matchMedia('(max-width: 768px)').matches) {
      window.requestAnimationFrame(() => {
        document.getElementById('organizer-game-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }

  async function handleRefresh() {
    setFeedback(null);
    await reload({ quiet: true });
  }

  async function handleUpdateStatus(requestedStatus) {
    if (!selectedGame || actionPending) return;
    const actionOrganizerId = selectedPersonaId;
    const actionGameId = selectedGame.id;
    setActionPending(true);
    setFeedback(null);
    try {
      await updateGameStatus(actionGameId, {
        organizerId: actionOrganizerId,
        status: requestedStatus,
      });
      if (currentPersonaRef.current !== actionOrganizerId) return;
      await reload({ quiet: true });
      setFeedback({
        variant: 'success',
        title: requestedStatus === 'CANCELLED' ? 'Game cancelled' : 'Game completed',
        message: requestedStatus === 'CANCELLED'
          ? 'The game is closed to new joins. Participant history remains available.'
          : 'The game is now closed to further joins.',
      });
    } catch (error) {
      if (currentPersonaRef.current !== actionOrganizerId) return;
      if (conflictCodes.has(error.code)) await reload({ quiet: true });
      setFeedback({
        variant: 'error',
        title: 'Status not changed',
        message: lifecycleErrorMessage(error, requestedStatus),
      });
    } finally {
      setActionPending(false);
    }
  }

  const refreshButton = selectedPersonaId && data ? (
    <button className="button button--secondary dashboard-refresh" type="button" disabled={status === 'refreshing'} onClick={handleRefresh}>
      {status === 'refreshing' ? 'Refreshing...' : 'Refresh'}
    </button>
  ) : null;

  return (
    <div className="product-page content-width organizer-dashboard-page">
      <PageHeader
        eyebrow="PlayNear / Dashboard"
        title="Organizer dashboard"
        description={selectedPersona ? `Manage ${selectedPersona.name}'s games and joined players.` : 'Manage your games and joined players.'}
        action={refreshButton}
      />

      {personaStatus === 'loading' && <LoadingState label="Loading demo personas" />}
      {personaStatus === 'error' && (
        <Alert variant="error" title="Demo personas couldn't be loaded">
          <button className="text-button" type="button" onClick={retryPersonas}>Retry</button>
        </Alert>
      )}
      {personaStatus === 'empty' && (
        <EmptyState title="Choose an organizer" description="No demo personas are available yet." />
      )}

      {selectedPersonaId && status === 'loading' && <DashboardSkeleton />}

      {selectedPersonaId && status === 'error' && !data && (
        <EmptyState
          title="We couldn't load your games."
          description="Check the PlayNear API connection, then try again."
          action={<button className="button button--primary" type="button" onClick={() => reload()}>Retry</button>}
        />
      )}

      {feedback && <Alert variant={feedback.variant} title={feedback.title}>{feedback.message}</Alert>}
      {status === 'error' && data && (
        <Alert variant="warning" title="Refresh unsuccessful">Your existing dashboard is still shown. Try refreshing again.</Alert>
      )}

      {data && games.length === 0 && (
        <EmptyState
          icon="+"
          title="No games organized yet"
          description="Create a game and PlayNear will find nearby players who match the sport and distance."
          action={<Link className="button button--primary" to="/games/new">Organize a game</Link>}
        />
      )}

      {data && games.length > 0 && selectedGame && (
        <>
          <DashboardSummary games={games} />
          <div className="organizer-dashboard-layout">
            <OrganizerGameList games={games} selectedGameId={selectedGame.id} onSelect={selectGame} />
            <OrganizerGameDetail
              game={selectedGame}
              actionPending={actionPending}
              onUpdateStatus={handleUpdateStatus}
            />
          </div>
        </>
      )}
    </div>
  );
}
