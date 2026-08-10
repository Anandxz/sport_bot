import { Link, NavLink } from 'react-router-dom';
import PersonaSwitcher from './PersonaSwitcher.jsx';

const navigation = [
  { to: '/', label: 'Discover', end: true },
  { to: '/games/new', label: 'Organize' },
  { to: '/inbox', label: 'Inbox' },
  { to: '/organizer', label: 'Dashboard' },
];

export default function SiteHeader() {
  return (
    <header className="site-header">
      <div className="content-width site-header__inner">
        <Link className="wordmark" to="/" aria-label="PlayNear home">
          <span className="wordmark__mark" aria-hidden="true">
            <svg viewBox="0 0 28 28">
              <path d="M14 3.5a7.25 7.25 0 0 0-7.25 7.25c0 5.15 7.25 13.75 7.25 13.75s7.25-8.6 7.25-13.75A7.25 7.25 0 0 0 14 3.5Z" />
              <path d="M10.5 11.25h7M14 7.75v7" />
            </svg>
          </span>
          <span className="wordmark__type">Play<span>Near</span></span>
        </Link>
        <nav className="primary-nav" aria-label="Primary navigation">
          {navigation.map((item) => (
            <NavLink
              key={item.to}
              className={({ isActive }) => `nav-link${isActive ? ' nav-link--active' : ''}`}
              end={item.end}
              to={item.to}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <PersonaSwitcher />
      </div>
    </header>
  );
}
