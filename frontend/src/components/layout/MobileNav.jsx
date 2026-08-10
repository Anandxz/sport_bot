import { NavLink } from 'react-router-dom';

const navigation = [
  {
    to: '/',
    label: 'Home',
    end: true,
    path: <path d="M3.5 10.5 10 4l6.5 6.5v6a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-6Z M7.5 17.5v-5h5v5" />,
  },
  {
    to: '/games/new',
    label: 'Organize',
    path: <path d="M10 3.5v13 M3.5 10h13" />,
  },
  {
    to: '/inbox',
    label: 'Inbox',
    path: <path d="M3.5 5.5h13v10h-13z M3.5 12h3l1.5 2h4l1.5-2h3" />,
  },
  {
    to: '/organizer',
    label: 'Dashboard',
    path: <path d="M3.5 3.5h5v5h-5z M11.5 3.5h5v5h-5z M3.5 11.5h5v5h-5z M11.5 11.5h5v5h-5z" />,
  },
];

export default function MobileNav() {
  return (
    <nav className="mobile-nav" aria-label="Mobile navigation">
      <div className="mobile-nav__inner">
        {navigation.map((item) => (
          <NavLink
            key={item.to}
            className={({ isActive }) => `mobile-nav__link${isActive ? ' mobile-nav__link--active' : ''}`}
            end={item.end}
            to={item.to}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              {item.path}
            </svg>
            <span>{item.label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
