import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { call } from './accounts';
import { WorkspaceNav } from './workspace-nav';

const profileLists = [
  ['experience', 'Experience'], ['education', 'Education'], ['certifications', 'Certifications'],
  ['achievements', 'Achievements'], ['links', 'External links'],
] as const;
type Details = { headline: string; bio: string } & Record<typeof profileLists[number][0], string[]>;
type Profile = { profession: string; specialization: string; yearsExperience: number; goal: string; slug: string; details: Details | null };
type Skills = {
  manual: { id: string; name: string }[];
  extracted: { name: string; status: 'EVIDENCE_BACKED' | 'AI_SUGGESTED'; project: { id: string; title: string }; jobId: string; page: number }[];
};
type Feedback = { score: number; rubricVersion: string; criteria: { label: string; weight: number; met: boolean; action: string; href: string }[] };
type Settings = { email: string; emailUpdates: boolean; sessions: { id: string; expiresAt: string }[] };

function useWorkspace<T>(endpoint: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [working, setWorking] = useState(false);
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision(current => current + 1);

  useEffect(() => {
    let active = true;
    setError('');
    void call<T>(endpoint, 'GET', undefined, true).then(result => {
      if (active) setData(result);
    }).catch(error => {
      if (active) setError(error instanceof Error ? error.message : 'Cannot load this page.');
    });
    return () => { active = false; };
  }, [endpoint, revision]);

  async function run(action: () => Promise<void>, message?: string) {
    setError('');
    setNotice('');
    setWorking(true);
    try {
      await action();
      if (message) setNotice(message);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Something went wrong. Try again.');
    } finally {
      setWorking(false);
    }
  }

  return { data, setData, error, notice, working, refresh, run };
}

function WorkspaceShell({ title, children, state }: {
  title: string; children: ReactNode;
  state: { data?: unknown; error: string; notice: string; refresh: () => void };
}) {
  return <div className="workspace-grid">
    <aside className="workspace-sidebar"><WorkspaceNav current={location.pathname} /></aside>
    <main className="min-w-0">
      <h1 className="mb-5 font-display text-4xl font-semibold">{title}</h1>
      {!state.data && !state.error && <p role="status">Loading…</p>}
      {state.error && <p className="mb-4 text-red-800" role="alert">{state.error}{' '}
        {!state.data && <button className="underline" onClick={state.refresh}>Try again</button>}
      </p>}
      {state.notice && <p className="mb-4 text-brand" role="status">{state.notice}</p>}
      {children}
    </main>
  </div>;
}
const panel = 'rounded-xl border border-line bg-white p-6';

function ProfilePage() {
  const endpoint = '/me/profile/details';
  const state = useWorkspace<Profile>(endpoint);
  const profile = state.data;
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const arrays = Object.fromEntries(profileLists.map(([key]) => [
      key, String(fields.get(key) ?? '').split(/\r?\n/).map(value => value.trim()).filter(Boolean),
    ]));
    void state.run(async () => {
      state.setData(await call<Profile>(endpoint, 'PATCH', {
        headline: fields.get('headline'), bio: fields.get('bio'), ...arrays,
      }, true));
    }, 'Profile saved.');
  }

  return <WorkspaceShell title="Professional profile" state={state}>
    {!profile && state.error && <a className="text-brand underline" href="/onboarding">Open onboarding</a>}
    {profile && <div className="grid gap-5">
      <section className={panel}>
        <h2 className="font-display text-2xl font-semibold">{profile.profession}</h2>
        <p className="mt-1 text-muted">{[profile.specialization, profile.yearsExperience + ' years of experience'].filter(Boolean).join(' · ')}</p>
        <p className="mt-2 text-muted">Portfolio URL: /u/{profile.slug}</p>
      </section>
      <form className={panel} onSubmit={save}>
        <fieldset disabled={state.working} className="grid gap-4">
          <label className="font-bold">Headline<input name="headline" className="account-input" maxLength={160} defaultValue={profile.details?.headline} /></label>
          <label className="font-bold">Biography<textarea name="bio" className="account-input" maxLength={2000} rows={4} defaultValue={profile.details?.bio} /></label>
          {profileLists.map(([key, label]) => <label className="font-bold" key={key}>{label}
            <textarea name={key} className="account-input" rows={3} defaultValue={profile.details?.[key]?.join('\n')} />
            <span className="text-sm font-normal text-muted">{key === 'links' ? 'Enter up to 10 HTTP or HTTPS URLs, one per line.' : 'Enter up to 20 items, one per line.'}</span>
          </label>)}
          <button className="account-button justify-self-start">Save profile</button>
        </fieldset>
      </form>
    </div>}
  </WorkspaceShell>;
}

function SkillsPage() {
  const state = useWorkspace<Skills>('/me/skills');
  const [name, setName] = useState('');
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void state.run(async () => {
      const skill = await call<Skills['manual'][number]>('/me/skills/manual', 'POST', { name }, true);
      if (state.data && !state.data.manual.some(item => item.id === skill.id)) {
        state.setData({ ...state.data, manual: [...state.data.manual, skill].sort((left, right) => left.name.localeCompare(right.name)) });
      }
      setName('');
    }, 'Skill saved.');
  }
  return <WorkspaceShell title="Skill inventory" state={state}>
    {state.data && <div className="grid gap-5">
      <section className={panel}>
        <h2 className="font-display text-2xl font-semibold">Self-declared skills</h2>
        <form className="my-4 flex flex-wrap items-end gap-3" onSubmit={add}>
          <label className="grow">Skill name<input className="account-input" required maxLength={100} value={name} onChange={event => setName(event.target.value)} /></label>
          <button className="account-button" disabled={state.working}>Add skill</button>
        </form>
        {!state.data.manual.length && <p className="text-muted">No skills added manually.</p>}
        <ul className="divide-y divide-line">
          {state.data.manual.map(item => <li key={item.id} className="flex justify-between gap-3 py-2">
            <span>{item.name}</span><button className="text-brand underline" disabled={state.working} aria-label={'Remove ' + item.name}
              onClick={() => void state.run(async () => {
                await call('/me/skills/manual/' + item.id, 'DELETE', undefined, true);
                state.setData(current => current && { ...current, manual: current.manual.filter(skill => skill.id !== item.id) });
              }, 'Skill removed.')}>Remove</button>
          </li>)}
        </ul>
      </section>
      <section className={panel}>
        <h2 className="font-display text-2xl font-semibold">Skills from project evidence</h2>
        {!state.data.extracted.length && <p className="mt-3 text-muted">Analyze project evidence to see suggestions here.</p>}
        <ul className="mt-3 divide-y divide-line">
          {state.data.extracted.map((item, index) => <li key={item.jobId + '-' + index} className="py-3">
            <p className="font-bold">{item.name}</p>
            <p className="text-sm text-muted">{item.status === 'EVIDENCE_BACKED' ? 'Evidence-backed' : 'AI-suggested'} · {item.project.title} · Page {item.page}</p>
            <a href={'/app/analysis/' + item.jobId} className="text-brand underline">Open evidence review</a>
          </li>)}
        </ul>
      </section>
    </div>}
  </WorkspaceShell>;
}

function FeedbackPage() {
  const state = useWorkspace<Feedback>('/me/portfolio-feedback');
  const data = state.data;
  return <WorkspaceShell title="Portfolio feedback" state={state}>
    {data && <section className={panel}>
      <h2 className="font-display text-2xl font-semibold">Documentation checklist</h2>
      <p className="mt-2 text-muted">This score measures what you documented in your profile and latest approved case study.</p>
      <p className="my-4 font-bold">{data.score} out of 100 points</p>
      <ul className="divide-y divide-line">
        {data.criteria.map(item => <li key={item.label} className="py-3">
          <p className="font-bold">{item.label} · {item.met ? item.weight : 0}/{item.weight}</p>
          {item.met ? <p className="text-muted">Complete</p> : <a className="text-brand underline" href={item.href}>{item.action}</a>}
        </li>)}
      </ul>
    </section>}
  </WorkspaceShell>;
}

function SettingsPage() {
  const state = useWorkspace<Settings>('/me/settings');
  const data = state.data;
  return <WorkspaceShell title="Account settings" state={state}>
    {data && <div className="grid gap-5">
      <section className={panel}>
        <h2 className="font-display text-2xl font-semibold">Email and privacy</h2>
        <p className="mt-1 text-muted">{data.email}</p>
        <label className="mt-4 flex items-center gap-2">
          <input type="checkbox" checked={data.emailUpdates} disabled={state.working} onChange={event => {
            const emailUpdates = event.target.checked;
            void state.run(async () => {
              const result = await call<{ emailUpdates: boolean }>('/me/settings/preferences', 'PATCH', { emailUpdates }, true);
              state.setData({ ...data, ...result });
            }, 'Email preference saved.');
          }} />
          Opt in to product update emails
        </label>
        <a className="mt-3 inline-block text-brand underline" href="/app/portfolio">Manage visibility and unpublish</a>
      </section>
      <section className={panel}>
        <h2 className="font-display text-2xl font-semibold">Active sessions</h2>
        <p className="mt-1 text-muted">Revoking the session you are using will sign you out.</p>
        <ul className="mt-3 divide-y divide-line">
          {data.sessions.map(session => <li key={session.id} className="flex justify-between gap-3 py-2">
            <span>Expires {new Date(session.expiresAt).toLocaleString()}</span>
            <button className="text-brand underline" disabled={state.working} onClick={() => void state.run(async () => {
              await call('/me/settings/sessions/' + session.id, 'DELETE', undefined, true);
              state.refresh();
            }, 'Session revoked.')}>Revoke session</button>
          </li>)}
        </ul>
      </section>
      <section className={panel}>
        <h2 className="font-display text-2xl font-semibold">Account data</h2>
        <p className="mt-1 text-muted">Export your profile, projects, and file inventory as JSON.</p>
        <button className="mt-3 text-brand underline" disabled={state.working} onClick={() => void state.run(async () => {
          const exportData = await call('/me/settings/export', 'POST', undefined, true);
          const url = URL.createObjectURL(new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' }));
          const link = document.createElement('a');
          link.href = url;
          link.download = 'talentgrowth-account.json';
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        })}>Download account data</button>
        <details className="mt-6 border-t border-line pt-4">
          <summary className="cursor-pointer font-bold text-red-800">Close account</summary>
          <p className="my-3">This disables your sign-in, revokes sessions, and takes your portfolio offline. Download any available account data first.</p>
          <form onSubmit={event => {
            event.preventDefault();
            const values = Object.fromEntries(new FormData(event.currentTarget));
            void state.run(async () => {
              await call('/me/settings/close-account', 'POST', values, true);
              location.assign('/');
            });
          }}>
            <fieldset className="grid gap-3" disabled={state.working}>
              <label>Current password<input className="account-input" type="password" name="password" autoComplete="current-password" required maxLength={128} /></label>
              <label>Type DELETE to confirm<input className="account-input" name="confirmation" required pattern="DELETE" /></label>
              <button className="justify-self-start rounded-lg bg-red-800 px-4 py-2 font-bold text-white">Close my account</button>
            </fieldset>
          </form>
        </details>
      </section>
    </div>}
  </WorkspaceShell>;
}

export function ProfessionalRoute({ path }: { path: string }) {
  switch (path) {
    case '/app/profile': return <ProfilePage />;
    case '/app/skills': return <SkillsPage />;
    case '/app/portfolio/feedback': return <FeedbackPage />;
    case '/app/settings': return <SettingsPage />;
    default: return null;
  }
}
