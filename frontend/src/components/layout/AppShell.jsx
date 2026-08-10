import { Outlet } from 'react-router-dom';
import MobileNav from './MobileNav.jsx';
import SiteHeader from './SiteHeader.jsx';

export default function AppShell() {
  return (
    <div className="app-shell">
      <SiteHeader />
      <main className="main-content">
        <Outlet />
      </main>
      <footer className="site-footer">
        <div className="content-width site-footer__inner">
          <span className="site-footer__brand">PlayNear</span>
          <span>Built for the final few spots.</span>
          <span className="site-footer__demo">Demo experience · Fictional profiles</span>
        </div>
      </footer>
      <MobileNav />
    </div>
  );
}
