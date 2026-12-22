import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { call } from './accounts';
import { DetailDialog } from './detail-dialog';
import { ResponsiveNav } from './workspace-nav';

const links = [
  ['/admin', 'Admin overview'], ['/admin/users', 'Users'], ['/admin/taxonomy', 'Taxonomy'],
  ['/admin/reports', 'Reports'], ['/admin/ai', 'AI operations'], ['/admin/audit', 'Audit log'],
] as const;
const types = ['INDUSTRY', 'PROFESSION', 'SPECIALIZATION', 'SKILL_CATEGORY', 'SKILL', 'SYNONYM', 'PROJECT_FIELD'] as const;
const labels: Record<string, string> = {
  users: 'Accounts', projects: 'Projects', openReports: 'Open reports', queued: 'Queued jobs', processing: 'Processing jobs',
  INDUSTRY: 'Industry', PROFESSION: 'Profession', SPECIALIZATION: 'Specialization', SKILL_CATEGORY: 'Skill category',
  SKILL: 'Canonical skill', SYNONYM: 'Synonym', PROJECT_FIELD: 'Project field',
};
type Overview = { users: number; projects: number; openReports: number; queued: number; processing: number; role: string };
type User = { id: string; name: string; email: string; status: string; role: string };
type Entry = { id: string; name: string; kind: typeof types[number]; active: boolean };
type Report = { id: string; slug: string; target: string; reason: string; details: string; status: string; resolution?: string };
type Operations = { adapter: string; counts: Record<string, number>; jobs: { id: string; status: string; attempt: number; updatedAt: string }[] };
type Audit = { id: string; actorId: string; action: string; target: string; note: string; createdAt: string };
type Data = Overview | User[] | Entry[] | Report[] | Operations | Audit[];

const panel = 'rounded-xl border border-line bg-white p-5';
const title = 'font-display text-2xl font-semibold';
const statusText = (value: string) => value.toLowerCase().replaceAll('_', ' ');
const date = (value: string) => new Date(value).toLocaleString();

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Try again.';
}

function Action({ actions, submit, working }: {
  actions: [string, string][]; submit: (values: Record<string, FormDataEntryValue>) => void; working: boolean;
}) {
  if (!actions.length) return null;
  return <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={event => {
    event.preventDefault();
    submit(Object.fromEntries(new FormData(event.currentTarget)));
  }}>
    <label>Action<select className="account-input" name="action">
      {actions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select></label>
    <label className="min-w-0 grow">Reason<input className="account-input" name="reason" minLength={5} maxLength={250} required /></label>
    <button className="account-button" disabled={working}>Apply</button>
  </form>;
}

function TaxonomyForm({ entry, save, working }: {
  entry?: Entry; save: (body: { name: string; kind: string; active: boolean }, id?: string) => void; working: boolean;
}) {
  return <form className="flex flex-wrap items-end gap-3" onSubmit={event => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    save({ name: String(fields.get('name')), kind: String(fields.get('kind')), active: fields.get('active') === 'on' }, entry?.id);
  }}>
    <label>Type<select className="account-input" name="kind" defaultValue={entry?.kind}>
      {types.map(kind => <option key={kind} value={kind}>{labels[kind]}</option>)}
    </select></label>
    <label className="min-w-0 grow">Name<input className="account-input" name="name" defaultValue={entry?.name} maxLength={100} required /></label>
    <label className="self-center"><input type="checkbox" name="active" defaultChecked={entry?.active ?? true} /> Active</label>
    <button className="account-button" disabled={working}>{entry ? 'Save entry' : 'Add entry'}</button>
  </form>;
}

function List({ children, empty }: { children: ReactNode[]; empty: string }) {
  return children.length ? <div className="grid gap-4">{children}</div> : <p className="text-muted">{empty}</p>;
}

export function AdminPage({ path }: { path: string }) {
  const selected = links.find(([href]) => href === path);
  const [data, setData] = useState<Data>();
  const [role, setRole] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [working, setWorking] = useState(false);
  const [revision, setRevision] = useState(0);
  const [query, setQuery] = useState('');
  const [auditFilter, setAuditFilter] = useState('');
  const endpoint = path === '/admin' ? '/admin/overview' : path;
  const listing = path === '/admin/users' && query ? endpoint + '?q=' + encodeURIComponent(query) : endpoint;

  useEffect(() => {
    if (!selected) return;
    let active = true;
    setError('');
    async function load() {
      try {
        const admin = await call<Overview>('/admin/overview', 'GET', undefined, true);
        const result = endpoint === '/admin/overview' ? admin : await call<Data>(listing, 'GET', undefined, true);
        if (active) {
          setRole(admin.role);
          setData(result);
        }
      } catch (error) {
        if (active) {
          setData(undefined);
          setError(errorMessage(error));
        }
      }
    }
    void load();
    return () => { active = false; };
  }, [endpoint, listing, revision, selected]);

  async function mutate(target: string, method: string, body: object) {
    setWorking(true);
    setError('');
    setNotice('');
    try {
      await call(target, method, body, true);
      setRevision(value => value + 1);
      setNotice('Change saved.');
    } catch (error) {
      setError(errorMessage(error));
    } finally { setWorking(false); }
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setQuery(String(new FormData(event.currentTarget).get('q') ?? '').trim());
  }

  let content: ReactNode = null;
  if (data && path === '/admin') {
    const { role: _, ...counts } = data as Overview;
    content = <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Object.entries(counts).map(([key, count]) => <section className={panel} key={key}>
        <h2 className="text-muted">{labels[key]}</h2><p className="font-display text-4xl font-semibold text-brand">{count}</p>
      </section>)}
    </div>;
  }
  if (data && path === '/admin/users') {
    content = <>
      <form onSubmit={search} className="mb-4 flex flex-wrap items-end gap-3">
        <label className="min-w-0 grow">Search by name or email<input name="q" type="search" className="account-input" maxLength={254} /></label>
        <button className="account-button">Search</button>
      </form>
      <List empty="No accounts found.">{(data as User[]).map(user => {
        const actions: [string, string][] = [];
        if (user.role !== 'SUPER_ADMIN' && user.status !== 'DELETED' && (user.role !== 'ADMIN' || role === 'SUPER_ADMIN')) {
          if (user.status === 'ACTIVE') actions.push(['suspend', 'Suspend account'], ['revoke-sessions', 'Revoke sessions']);
          if (user.status === 'SUSPENDED') actions.push(['reactivate', 'Reactivate account']);
          if (role === 'SUPER_ADMIN' && user.role === 'ADMIN') actions.push(['remove-admin', 'Remove admin role']);
          if (role === 'SUPER_ADMIN' && user.role === 'PROFESSIONAL' && user.status === 'ACTIVE') actions.push(['grant-admin', 'Grant admin role']);
        }
        return <section className={panel} key={user.id}>
          <h2 className={title}>{user.name || user.email}</h2>
          <p className="text-muted">{user.email} · {statusText(user.role)} · {statusText(user.status)}</p>
          <DetailDialog title={user.name || user.email} trigger="View account details">
            <p className="break-all">{user.email}</p>
            <p className="mt-2 text-muted">{statusText(user.role)} · {statusText(user.status)}</p>
            {error && <p role="alert" className="mt-3 text-red-800">{error}</p>}
            {notice && <p role="status" className="mt-3 text-brand">{notice}</p>}
            <Action actions={actions} working={working} submit={values => void mutate('/admin/users/' + user.id, 'PATCH', values)} />
          </DetailDialog>
        </section>;
      })}</List>
    </>;
  }
  if (data && path === '/admin/taxonomy') {
    const save = (input: { name: string; kind: string; active: boolean }, id?: string) => {
      void mutate('/admin/taxonomy' + (id ? '/' + id : ''), id ? 'PATCH' : 'POST', input);
    };
    content = <div className="grid gap-4">
      <section className={panel}><h2 className={title}>Add taxonomy entry</h2><TaxonomyForm key={revision} save={save} working={working} /></section>
      <List empty="No taxonomy entries yet.">{(data as Entry[]).map(entry => <section className={panel} key={entry.id}>
        <h2 className={title}>{entry.name}</h2><p className="text-muted">{entry.active ? 'Active' : 'Archived'}</p>
        <TaxonomyForm key={entry.id + '-' + revision} entry={entry} save={save} working={working} />
      </section>)}</List>
    </div>;
  }
  if (data && path === '/admin/reports') {
    content = <List empty="No reports yet.">{(data as Report[]).map(report => <section className={panel} key={report.id}>
      <h2 className={title}>{report.slug}</h2>
      <p className="text-muted">{statusText(report.target)} · {statusText(report.reason)} · {statusText(report.status)}</p>
      <DetailDialog title="Report details" trigger="Review report">
      <p className="text-muted">{report.slug} · {statusText(report.reason)} · {statusText(report.status)}</p>
      <p className="mt-2 whitespace-pre-line break-words">{report.details}</p>
      {error && <p role="alert" className="mt-3 text-red-800">{error}</p>}
      {notice && <p role="status" className="mt-3 text-brand">{notice}</p>}
      {report.resolution && <p className="mt-2">Resolution: {report.resolution}</p>}
      {report.status === 'OPEN' && <Action actions={[[ 'dismiss', 'Dismiss report' ], [ 'unpublish', 'Unpublish reported portfolio' ]]}
        working={working} submit={values => void mutate('/admin/reports/' + report.id, 'PATCH', values)} />}
      </DetailDialog>
    </section>)}</List>;
  }
  if (data && path === '/admin/ai') {
    const ops = data as Operations;
    content = <div className="grid gap-4">
      <section className={panel}><h2 className={title}>{ops.adapter}</h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {['QUEUED', 'PROCESSING', 'SUCCEEDED', 'FAILED'].map(status => <div key={status}>
            <dt className="capitalize">{statusText(status)}</dt><dd className="font-bold">{ops.counts[status] ?? 0}</dd>
          </div>)}
        </dl>
      </section>
      <List empty="No analysis jobs yet.">{ops.jobs.map(job => <section className={panel} key={job.id}>
        <h2 className="break-all font-bold">{job.id}</h2>
        <p className="text-muted">{statusText(job.status)} · Attempt {job.attempt} · {date(job.updatedAt)}</p>
        {ops.adapter !== 'Disabled' && job.status === 'FAILED' && job.attempt < 3 && <Action actions={[[ 'retry', 'Retry job' ]]}
          working={working} submit={values => void mutate('/admin/ai/' + job.id + '/retry', 'POST', { reason: values.reason })} />}
      </section>)}</List>
    </div>;
  }
  if (data && path === '/admin/audit') {
    const audits = (data as Audit[]).filter(row => [row.action, row.target, row.actorId, date(row.createdAt)]
      .some(field => field.toLowerCase().includes(auditFilter.toLowerCase())));
    content = <>
      <label className="mb-4 block">Filter by action, actor, target, or date
        <input className="account-input" type="search" value={auditFilter} onChange={event => setAuditFilter(event.target.value)} />
      </label>
      <List empty="No matching audit entries.">{audits.map(row => <article className={panel} key={row.id}>
        <h2 className="font-bold capitalize">{statusText(row.action)}</h2>
        <p className="mt-1 text-sm text-muted">{date(row.createdAt)}</p>
        <DetailDialog title="Audit entry" trigger="View audit details">
        <p>{row.note}</p>
        <dl className="mt-2 grid gap-1 text-sm text-muted">
          <div><dt className="inline font-bold">Actor </dt><dd className="inline break-all">{row.actorId}</dd></div>
          <div><dt className="inline font-bold">Target </dt><dd className="inline break-all">{row.target}</dd></div>
          <div><dt className="inline font-bold">Time </dt><dd className="inline">{date(row.createdAt)}</dd></div>
        </dl>
        </DetailDialog>
      </article>)}</List>
    </>;
  }

  return <div className="workspace-grid">
    <aside className="workspace-sidebar admin-sidebar">
      <a href="/app/dashboard" className="mb-2 block px-3 py-2 text-sm underline">Back to workspace</a>
      <ResponsiveNav items={links} current={path} label="Administration" />
    </aside>
    <main className="min-w-0">
      <h1 className="mb-5 font-display text-4xl font-semibold">{selected?.[1] ?? 'Admin page not found'}</h1>
      {!data && !error && selected && <p role="status">Loading…</p>}
      {error && <p className="mb-4 text-red-800" role="alert">{error}</p>}
      {notice && <p className="mb-4 text-brand" role="status">{notice}</p>}
      {content}
    </main>
  </div>;
}

export function ReportPortfolio({ slug }: { slug: string }) {
  const [working, setWorking] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function report(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setWorking(true);
    setError('');
    try {
      await call('/public/portfolios/' + encodeURIComponent(slug) + '/reports', 'POST', values);
      setSent(true);
    } catch (error) {
      setError(errorMessage(error));
    } finally { setWorking(false); }
  }

  return <DetailDialog title="Report this portfolio" trigger="Report this portfolio">
    {sent ? <p className="mt-3" role="status">Report submitted.</p> : <form className="mt-4 grid gap-3" onSubmit={report}>
      {error && <p role="alert" className="text-red-800">{error}</p>}
      <label>What are you reporting?<select className="account-input" name="target">
        <option value="PORTFOLIO">Portfolio</option><option value="CASE_STUDY">Featured case study</option>
      </select></label>
      <label>Reason<select className="account-input" name="reason">
        <option value="PRIVACY">Privacy or confidential information</option><option value="COPYRIGHT">Copyright concern</option>
        <option value="MISLEADING">Misleading content</option><option value="OTHER">Other</option>
      </select></label>
      <label>Details<textarea className="account-input" name="details" required minLength={5} maxLength={1500} /></label>
      <button className="account-button justify-self-start" disabled={working}>Submit report</button>
    </form>}
  </DetailDialog>;
}
