import { useEffect, useState } from 'react';
import { call } from './accounts';
import { WorkspaceNav } from './workspace-nav';

type Project = { id: string; title: string; status: string; updatedAt: string };
type Portfolio = { slug: string | null; choices: { id: string; title: string }[]; publication: object | null };
type Skills = { extracted: { reviewPending: boolean; jobId: string }[] };

export function Dashboard({ name, roles, pending, signOut }: {
  name: string; roles: string[]; pending: boolean; signOut: () => void;
}) {
  const [data, setData] = useState<{ projects?: Project[]; portfolio?: Portfolio; skills?: Skills }>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      call<Project[]>('/projects', 'GET', undefined, true),
      call<Portfolio>('/portfolio', 'GET', undefined, true),
      call<Skills>('/me/skills', 'GET', undefined, true),
    ]).then(([projects, portfolio, skills]) => {
      if (active) setData({
        projects: projects.status === 'fulfilled' ? projects.value : undefined,
        portfolio: portfolio.status === 'fulfilled' ? portfolio.value : undefined,
        skills: skills.status === 'fulfilled' ? skills.value : undefined,
      });
    });
    return () => { active = false; };
  }, [attempt]);

  const drafts = data?.projects?.filter(project => project.status === 'DRAFT');
  const suggestions = data?.skills?.extracted.filter(item => item.reviewPending);
  const published = !!data?.portfolio?.publication;
  const next = !data ? null : suggestions?.length
    ? { title: 'Review suggested skills', detail: 'Check each suggestion against its source evidence.', href: '/app/analysis/' + suggestions[0].jobId }
    : !published && data.portfolio?.choices.length
      ? { title: 'Preview your portfolio', detail: 'Choose an approved case study and review your public page.', href: '/app/portfolio' }
      : drafts?.length
        ? { title: 'Continue your draft', detail: drafts[0].title, href: '/app/projects/' + drafts[0].id }
        : { title: 'Document your next project', detail: 'Save the context, your role, and an outcome.', href: '/app/projects/new' };

  return <div className="workspace-grid">
    <aside className="workspace-sidebar">
      <WorkspaceNav current="/app/dashboard" />
      {roles.some(role => role === 'admin' || role === 'super_admin') && <a className="workspace-link mt-3" href="/admin">Administration</a>}
      <button type="button" className="workspace-link mt-4 text-left" disabled={pending} onClick={signOut}>Sign out</button>
    </aside>
    <main className="min-w-0">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-semibold sm:text-5xl">Workspace overview</h1>
          <p className="mt-1 text-muted">Welcome, {name}.</p>
        </div>
        <a className="account-button" href="/app/projects/new">New project</a>
      </div>
      {!data && <p role="status">Loading your workspace.</p>}
      {data && (!data.projects || !data.portfolio || !data.skills) && <p className="mb-4" role="status">
        Some workspace details are unavailable. <button className="text-brand underline" onClick={() => {
          setData(undefined);
          setAttempt(value => value + 1);
        }}>Try again</button>
      </p>}
      {next && <section className="mb-5 rounded-xl bg-brand p-6 text-white">
        <p className="text-sm font-bold">Next action</p>
        <h2 className="mt-2 font-display text-3xl font-semibold">{next.title}</h2>
        <p className="mt-1">{next.detail}</p>
        <a className="mt-4 inline-block rounded-lg bg-white px-4 py-2 font-bold text-brand" href={next.href}>{next.title}</a>
      </section>}
      <div className="grid gap-4 sm:grid-cols-3">
        <section className="workspace-panel"><h2 className="font-bold">Draft projects</h2>
          <p className="mt-2 font-display text-3xl">{drafts?.length ?? '—'}</p>
          <a className="text-brand underline" href="/app/projects">Open projects</a>
        </section>
        <section className="workspace-panel"><h2 className="font-bold">AI suggestions</h2>
          <p className="mt-2 font-display text-3xl">{suggestions?.length ?? '—'}</p>
          <a className="text-brand underline" href="/app/skills">Open skills</a>
        </section>
        <section className="workspace-panel"><h2 className="font-bold">Portfolio status</h2>
          <p className="my-2">{data?.portfolio ? (published ? 'Published' : 'Unpublished') : '—'}</p>
          <a className="text-brand underline" href="/app/portfolio">Manage portfolio</a>
        </section>
      </div>
      {data?.projects && <section className="workspace-panel mt-5">
        <h2 className="font-display text-2xl font-semibold">Recent projects</h2>
        {data.projects.length === 0 ? <p className="mt-2 text-muted">Your saved projects will appear here.</p> :
          <ul className="mt-3 divide-y divide-line">
            {data.projects.slice(0, 4).map(project => <li key={project.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <a className="font-bold text-brand underline" href={'/app/projects/' + project.id}>{project.title}</a>
              <span className="text-sm capitalize text-muted">{project.status.toLowerCase()}</span>
            </li>)}
          </ul>}
      </section>}
    </main>
  </div>;
}
