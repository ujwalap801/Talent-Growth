import '@fontsource/crimson-pro/600.css';
import '@fontsource/lato/400.css';
import '@fontsource/lato/700.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AccountRoute } from './accounts';
import { ProjectsPage } from './projects';
import { AnalysisPage } from './analysis';
import { PortfolioEditor, PublicPortfolio } from './portfolio';
import { ProfessionalRoute } from './workspace';
import { AdminPage } from './admin';
import { Landing } from './landing';
import './styles.css';

const path = location.pathname.replace(/\/$/, '') || '/';

function App() {
  return (
    <>
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-6">
        <a className="font-display text-2xl font-semibold text-brand" href="/">TalentGrowth</a>
        {(path === '/' || path.startsWith('/u/')) && <a className="font-bold text-brand underline" href="/login">Sign in</a>}
      </header>
      {path === '/admin' || path.startsWith('/admin/') ? <AdminPage path={path} /> : ['/app/profile', '/app/skills', '/app/portfolio/feedback', '/app/settings'].includes(path) ? <ProfessionalRoute path={path} /> : path === '/app/portfolio' ? <PortfolioEditor /> : path.startsWith('/u/') ? <PublicPortfolio slug={path.slice(3)} /> : path.startsWith('/app/analysis/') ? <AnalysisPage id={path.split('/').at(-1) ?? ''} /> : path === '/app/projects' || path.startsWith('/app/projects/') ? <ProjectsPage path={path} /> : path !== '/' ? <AccountRoute path={path} /> : <Landing />}
    </>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Missing application root');

createRoot(root).render(<StrictMode><App /></StrictMode>);
