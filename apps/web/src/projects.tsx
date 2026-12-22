import { useEffect, useState, type FormEvent } from 'react';
import { call } from './accounts';
import { WorkspaceNav } from './workspace-nav';
import { DetailDialog } from './detail-dialog';

type Evidence = { id: string; originalName: string; sizeBytes: number; consentAt: string | null };
type Project = {
  id: string; title: string; description: string; role: string; startDate: string | null; endDate: string | null;
  challenge: string; approach: string; tools: string; outcome: string; externalUrl: string | null;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'; evidence?: Evidence[];
};
const projectStatuses = { DRAFT: 'Draft', PUBLISHED: 'Published', ARCHIVED: 'Archived' };
const formFields = [
  { name: 'title', label: 'Project title', required: true, maxLength: 160 },
  { name: 'role', label: 'Your role', maxLength: 160 },
  { name: 'startDate', label: 'Start date', type: 'date' },
  { name: 'endDate', label: 'End date', type: 'date' },
  { name: 'description', label: 'Context', multiline: true },
  { name: 'challenge', label: 'Challenge', multiline: true },
  { name: 'approach', label: 'Approach', multiline: true },
  { name: 'tools', label: 'Tools and materials', multiline: true },
  { name: 'outcome', label: 'Outcome', multiline: true },
  { name: 'externalUrl', label: 'External link', type: 'url', maxLength: 2048 },
] as const;

function uploadFile(id: string, file: File, progress: (percent: number) => void) {
  return new Promise<Evidence>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const data = new FormData();
    data.append('file', file);
    xhr.open('POST', '/api/v1/projects/' + id + '/evidence');
    xhr.setRequestHeader('X-TalentGrowth-CSRF', '1');
    xhr.responseType = 'json';
    xhr.timeout = 60_000;
    xhr.upload.onprogress = event => {
      if (event.lengthComputable) progress(Math.round(event.loaded * 100 / event.total));
    };
    xhr.onload = () => {
      if (xhr.status === 201) resolve(xhr.response);
      else reject(new Error(xhr.response?.error?.message ?? (xhr.status === 413 ? 'The file exceeds 10 MB.' : 'Upload failed. Try again.')));
    };
    xhr.onerror = xhr.ontimeout = () => reject(new Error('Upload failed. Check your connection and try again.'));
    xhr.send(data);
  });
}

function message(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Try again.';
}

export function ProjectsPage({ path }: { path: string }) {
  const library = path === '/app/projects';
  const creating = path === '/app/projects/new';
  const endpoint = '/projects' + (library || creating ? '' : '/' + encodeURIComponent(path.split('/').at(-1) ?? ''));
  const [projects, setProjects] = useState<Project[]>([]);
  const [project, setProject] = useState<Project>();
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [file, setFile] = useState<File>();
  const [progress, setProgress] = useState<number>();
  const [confirmArchive, setConfirmArchive] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        if (creating) await call('/auth/me', 'GET', undefined, true);
        else if (library) {
          const items = await call<Project[]>(endpoint, 'GET', undefined, true);
          if (active) setProjects(items);
        } else {
          const item = await call<Project>(endpoint, 'GET', undefined, true);
          if (active) setProject(item);
        }
      } catch (error) {
        if (active) setError(message(error));
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [creating, endpoint, library]);

  async function run(action: () => Promise<void>) {
    setWorking(true);
    setError('');
    setNotice('');
    try { await action(); }
    catch (error) { setError(message(error)); }
    finally { setWorking(false); }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    void run(async () => {
      const updated = await call<Project>(endpoint, creating ? 'POST' : 'PATCH', {
        ...data, startDate: data.startDate || null, endDate: data.endDate || null, externalUrl: data.externalUrl || null,
      }, true);
      if (creating) location.assign('/app/projects/' + updated.id);
      else {
        setProject(updated);
        setNotice('Draft saved.');
      }
    });
  }

  const visible = projects.filter(item => (!status || item.status === status)
    && [item.title, item.description].some(value => value.toLowerCase().includes(search.trim().toLowerCase())));
  const editable = creating || project?.status === 'DRAFT';

  function updateEvidence(items: Evidence[]) {
    setProject(current => current && { ...current, evidence: items });
  }

  return (
    <div className="workspace-grid">
      <aside className="workspace-sidebar"><WorkspaceNav current="/app/projects" /></aside>
      <main className="min-w-0">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-4xl font-semibold">
            {library ? 'Projects' : creating ? 'New project' : 'Project details and evidence'}
          </h1>
          {library ? <a className="account-button" href="/app/projects/new">New project</a>
            : <a className="text-brand underline" href="/app/projects">Back to projects</a>}
        </div>
        {loading && <p role="status">Loading…</p>}
        {error && <p role="alert" className="mb-4 text-red-800">{error}</p>}
        {notice && <p role="status" className="mb-4 text-brand">{notice}</p>}
        {!loading && library && (
          <>
            <div className="mb-5 grid gap-3 sm:grid-cols-2">
              <label>Search projects<input className="account-input" type="search" value={search} onChange={event => setSearch(event.target.value)} /></label>
              <label>Status<select className="account-input" value={status} onChange={event => setStatus(event.target.value)}>
                <option value="">All statuses</option>
                {Object.entries(projectStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select></label>
            </div>
            {visible.length === 0 && !error && <p>{projects.length ? 'No projects match your filters.' : 'Create your first project to start documenting your work.'}</p>}
            <ul className="grid gap-4 sm:grid-cols-2">
              {visible.map(item => <li key={item.id} className="rounded-xl border border-line bg-white p-5">
                <p className="mb-2 text-sm text-muted">{projectStatuses[item.status]}</p>
                <h2 className="font-display text-2xl font-semibold">
                  <a className="text-brand underline" href={'/app/projects/' + item.id}>{item.title}</a>
                </h2>
                {item.description && <p className="mt-2 line-clamp-3">{item.description}</p>}
              </li>)}
            </ul>
          </>
        )}
        {!loading && (creating || project) && (
          <div className="grid gap-6">
            <section className="rounded-xl border border-line bg-white p-6">
              <h2 className="mb-4 font-display text-2xl font-semibold">Project record</h2>
              <form onSubmit={save} className="grid gap-4">
                <fieldset disabled={working || !editable} className="grid gap-4">
                  {formFields.map(field => {
                    const value = project?.[field.name] ?? '';
                    return <label key={field.name} className="font-bold">{field.label}
                      {'multiline' in field
                        ? <textarea name={field.name} className="account-input" maxLength={5000} defaultValue={value} />
                        : <input name={field.name} className="account-input" type={'type' in field ? field.type : 'text'}
                          maxLength={'maxLength' in field ? field.maxLength : undefined} required={'required' in field}
                          defaultValue={'type' in field && field.type === 'date' ? value.slice(0, 10) : value} />}
                    </label>;
                  })}
                  {editable && <button className="account-button justify-self-start">Save draft</button>}
                </fieldset>
              </form>
              {project?.status === 'DRAFT' && (
                confirmArchive ? <div className="mt-5 flex flex-wrap items-center gap-3">
                  <span>Archive this project? It will become read-only.</span>
                  <button className="account-button" disabled={working} onClick={() => void run(async () => {
                    setProject(await call<Project>(endpoint + '/archive', 'POST', undefined, true));
                    setConfirmArchive(false);
                    setNotice('Project archived.');
                  })}>Confirm archive</button>
                  <button className="underline" onClick={() => setConfirmArchive(false)}>Cancel</button>
                </div> : <button className="mt-5 text-brand underline" disabled={working} onClick={() => setConfirmArchive(true)}>Archive project</button>
              )}
            </section>
            {project && <section className="rounded-xl border border-line bg-white p-6">
              <h2 className="font-display text-2xl font-semibold">Evidence files</h2>
              <p className="mt-1 text-muted">Evidence stays private. AI analysis accepts text-based PDFs.</p>
              {editable && <form className="my-4 grid gap-3 rounded-xl border border-dashed border-line bg-canvas p-4 sm:p-5" onSubmit={event => {
                event.preventDefault();
                const form = event.currentTarget;
                if (!file) return;
                void run(async () => {
                  setProgress(0);
                  try {
                    await call('/auth/me', 'GET', undefined, true);
                    const uploaded = await uploadFile(project.id, file, setProgress);
                    updateEvidence([uploaded, ...(project.evidence ?? [])]);
                    setFile(undefined);
                    form.reset();
                    setNotice('File uploaded and quarantined.');
                  } finally { setProgress(undefined); }
                });
              }}>
                <label>Choose PDF, JPEG, or PNG up to 10 MB
                  <input className="account-input" type="file" accept=".pdf,.jpeg,.jpg,.png" required disabled={working}
                    onChange={event => setFile(event.target.files?.[0])} />
                </label>
                {progress !== undefined && <progress className="h-2 w-full accent-brand" aria-label="Evidence upload progress" value={progress} max={100} />}
                <button className="account-button justify-self-start" disabled={working || !file}>
                  {working && progress !== undefined ? 'Uploading…' : file && error ? 'Retry upload' : 'Upload evidence'}
                </button>
              </form>}
              {!project.evidence?.length && <p className="mt-4">No evidence files attached.</p>}
              <ul className="mt-4 grid gap-4">
                {project.evidence?.map(item => <li key={item.id} className="rounded-lg border border-line p-4">
                  <p className="break-all font-bold">{item.originalName}</p>
                  <p className="text-sm text-muted">{Math.ceil(item.sizeBytes / 1024)} KB · Quarantined</p>
                  {editable && <label className="mt-3 flex items-start gap-2">
                    <input type="checkbox" className="mt-1" checked={!!item.consentAt} disabled={working} onChange={event => {
                      const consent = event.target.checked;
                      void run(async () => {
                        const changed = await call<Evidence>(endpoint + '/evidence/' + item.id + '/consent', 'PATCH', { consent }, true);
                        updateEvidence((project.evidence ?? []).map(current => current.id === item.id ? changed : current));
                      });
                    }} />
                    Allow AI analysis of this PDF. When live AI is enabled, extracted text is sent to the configured provider.
                  </label>}
                  {editable && !!item.consentAt && <DetailDialog title="Analyze PDF evidence" trigger="Analyze or open review" disabled={working}>
                    <p className="break-words font-bold">{item.originalName}</p>
                    <p className="my-4 text-muted">Live analysis sends extracted text from this PDF to the configured AI provider. Any existing review will reopen.</p>
                    {error && <p role="alert" className="mb-3 text-red-800">{error}</p>}
                    <button type="button" className="account-button w-full sm:w-auto" disabled={working} onClick={() => void run(async () => {
                      const job = await call<{ id: string }>(endpoint + '/evidence/' + item.id + '/analyze', 'POST', { documentConsent: true }, true);
                      location.assign('/app/analysis/' + job.id);
                    })}>Confirm analysis</button>
                  </DetailDialog>}
                  <button className="mt-3 text-brand underline" disabled={working} onClick={() => {
                    if (!window.confirm('Remove this evidence file from the project?')) return;
                    void run(async () => {
                      await call(endpoint + '/evidence/' + item.id, 'DELETE', undefined, true);
                      updateEvidence((project.evidence ?? []).filter(current => current.id !== item.id));
                      setNotice('Evidence removed.');
                    });
                  }}>Remove file</button>
                </li>)}
              </ul>
            </section>}
          </div>
        )}
      </main>
    </div>
  );
}
