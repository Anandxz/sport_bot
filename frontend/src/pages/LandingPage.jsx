import { Link } from 'react-router-dom';
import GameSummary from '../components/games/GameSummary.jsx';

const workflow = [
  {
    number: '01',
    title: 'Create your game',
    description: 'Tell PlayNear where and when you are playing, and how many spots remain.',
  },
  {
    number: '02',
    title: 'We find nearby players',
    description: 'Players are matched by sport, location, and their notification radius.',
  },
  {
    number: '03',
    title: 'Fill the remaining spots',
    description: 'Interested players join until your lineup is ready and the game is full.',
  },
];

export default function LandingPage() {
  return (
    <>
      <section className="hero content-width" aria-labelledby="hero-title">
        <div className="hero__copy">
          <p className="eyebrow">Built for the final few spots</p>
          <h1 id="hero-title">Your game is booked.<br />Find the missing players.</h1>
          <p className="hero__description">
            Create a game, reach nearby players who already want to play, and fill the
            remaining spots without chasing group chats.
          </p>
          <div className="hero__actions">
            <Link className="button button--primary" to="/games/new">
              Organize a game
              <span aria-hidden="true">→</span>
            </Link>
            <Link className="button button--secondary" to="/inbox">View player inbox</Link>
            <Link className="button button--whatsapp" to="/whatsapp">
              <span className="button__chat-mark" aria-hidden="true">●</span>
              Try WhatsApp-style demo
            </Link>
          </div>
          <p className="hero__note">No group-chat chasing. No public phone lists.</p>
        </div>
        <div className="hero__preview">
          <div className="hero__preview-accent" aria-hidden="true" />
          <GameSummary
            preview
            sport="Football"
            venueName="Pulse Arena"
            locationLabel="Koramangala, Bengaluru"
            dateLabel="Today · 7:00 PM"
            initialSpots={2}
            availableSpots={0}
            status="FULL"
            participants={['Aman', 'Rohit']}
          />
          <p className="hero__preview-caption">
            Nearby players notified. Lineup confirmed.
          </p>
        </div>
      </section>

      <section className="workflow content-width" aria-labelledby="workflow-title">
        <div className="workflow__heading">
          <p className="eyebrow">How it works</p>
          <h2 id="workflow-title">From booked venue to full lineup.</h2>
        </div>
        <ol className="workflow__steps">
          {workflow.map((step) => (
            <li key={step.number}>
              <span className="workflow__number">{step.number}</span>
              <h3>{step.title}</h3>
              <p>{step.description}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
