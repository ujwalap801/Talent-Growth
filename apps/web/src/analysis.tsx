import { useEffect, useState, type FormEvent } from 'react';
import { call } from './accounts';
import { WorkspaceNav } from './workspace-nav';

const sections = [
  ['objective', 'Objective'], ['challenge', 'Challenge'], ['approach', 'Approach'],
  ['contribution', 'Contribution'], ['outcome', 'Outcome'], ['learnings', 'Learnings'],
] as const;
type Draft = Record<typeof sections[number][0], string>;
type Skill = { name: string; page: number; excerpt: string };
type Decision = { index: number; action: 'accept' | 'edit' | 'reject'; name?: string };
type Review = { decisions: Decision[]; draft: Draft; approve: boolean };
type Job = {
  status: 'QUEUED' | 'PROCESSING' | 'SUCCEEDED' | 'FAILED';
  attempt: number;
  error: string | null;
  result: { skills: Skill[]; draft: Draft; citations?: { field: keyof Draft; page: number; excerpt: string }[];
    source?: { provider: string; model: string; pageCount: number; truncated: boolean } } | null;
  review: Review | null;
  evidence: { projectId: string; originalName: string };
};

function ReviewEditor({ job, endpoint, onSave }: { job: Job; endpoint: string; onSave: (job: Job) => void }) {
  const result = job.result;
  const [decisions, setDecisions] = useState(job.review?.decisions ?? []);
  const [draft, setDraft] = useState(job.review?.draft ?? result?.draft);
  const [step, setStep] = useState<'skills' | 'case-study'>('skills');
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  if (!result || !draft) return null;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    const approve = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'approve';
    setWorking(true);
    setError('');
    setNotice('');
    try {
      onSave(await call<Job>(endpoint + '/review', 'PATCH', { decisions, draft, approve }, true));
      setNotice(approve ? 'Review approved.' : 'Draft saved.');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save your review.');
    } finally {
      setWorking(false);
    }
  }

  function changeDecision(index: number, action: Decision['action'], name?: string) {
    setDecisions(previous => [...previous.filter(item => item.index !== index), { index, action, name }]);
    setNotice('');
  }

  return (
    <section>
      {result.source && <div className="workspace-panel mb-5">
        <p className="font-bold">{job.evidence.originalName}</p>
        <p className="break-words text-sm text-muted">{result.source.provider} · {result.source.model} · {result.source.pageCount} pages</p>
        {result.source.truncated && <p className="mt-2 text-sm">The review covers the first 30,000 characters of extracted text.</p>}
      </div>}
      <div className="mb-5 flex flex-wrap gap-2 rounded-xl border border-line bg-white p-2" aria-label="Review steps">
        <button type="button" className="min-h-11 rounded-lg px-3 text-brand aria-pressed:bg-brand aria-pressed:text-white" aria-pressed={step === 'skills'} onClick={() => setStep('skills')}>AI skill review</button>
        <button type="button" className="min-h-11 rounded-lg px-3 text-brand aria-pressed:bg-brand aria-pressed:text-white" aria-pressed={step === 'case-study'} onClick={() => setStep('case-study')}>Case study editor</button>
      </div>
      {error && <p role="alert" className="mb-4 text-red-800">{error}</p>}
      {notice && <p role="status" className="mb-4 text-brand">{notice}</p>}
      <form onSubmit={save} className="grid gap-5 rounded-xl border border-line bg-white p-4 sm:p-6">
        {step === 'skills' ? (
          <>
            <h2 className="font-display text-3xl font-semibold">Suggested skills</h2>
            {result.skills.map((skill, index) => {
              const choice = decisions.find(item => item.index === index);
              return <fieldset key={skill.name} className="rounded-lg border border-line p-4" disabled={working}>
                <legend className="px-1 font-bold">{skill.name}</legend>
                <p className="text-sm text-muted">{job.evidence.originalName} · Page {skill.page}</p>
                <blockquote className="mt-2">{skill.excerpt}</blockquote>
                <div className="mt-3 flex flex-wrap gap-3">
                  {(['accept', 'edit', 'reject'] as const).map(action => (
                    <label className="flex items-center gap-1 capitalize" key={action}>
                      <input type="radio" name={'skill-' + index} checked={choice?.action === action}
                        onChange={() => changeDecision(index, action, action === 'edit' ? skill.name : undefined)} />
                      {action}
                    </label>
                  ))}
                </div>
                {choice?.action === 'edit' && <label className="mt-2 block">Skill name
                  <input className="account-input" required maxLength={120} value={choice.name ?? ''}
                    onChange={event => changeDecision(index, 'edit', event.target.value)} />
                </label>}
              </fieldset>;
            })}
            <button type="button" className="text-brand underline justify-self-start" onClick={() => setStep('case-study')}>Continue to case study</button>
          </>
        ) : (
          <>
            <h2 className="font-display text-3xl font-semibold">Case study editor</h2>
            <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
              <aside className="rounded-lg border border-line p-4 md:self-start" aria-label="Source excerpts">
                <h3 className="font-bold">Private source excerpts</h3>
                <p className="break-all text-sm text-muted">{job.evidence.originalName}</p>
                {(result.citations ?? result.skills).map((item, index) => <figure key={index} className="mt-3">
                  <figcaption className="text-sm font-bold text-muted">Page {item.page}</figcaption>
                  <blockquote>{item.excerpt}</blockquote>
                </figure>)}
                {!result.citations && <blockquote className="mt-3">{result.draft.outcome}</blockquote>}
              </aside>
              <fieldset disabled={working} className="grid gap-3">
                {sections.map(([key, label]) => <label key={key} className="font-bold">{label}
                  <textarea className="account-input" value={draft[key]} maxLength={2000} required={key === 'objective' || key === 'approach'}
                    onChange={event => {
                      setDraft({ ...draft, [key]: event.target.value });
                      setNotice('');
                    }} />
                  {result.citations?.find(source => source.field === key) && <span className="text-sm font-normal text-muted">Original source · Page {result.citations.find(source => source.field === key)?.page}</span>}
                  {!result.draft[key] && <span className="text-sm font-normal text-muted">No detail found in the source.</span>}
                </label>)}
              </fieldset>
            </div>
          </>
        )}
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <button className="rounded-lg border border-brand px-4 py-2 text-brand" value="save" disabled={working}>Save draft</button>
          {step === 'case-study' && <button className="account-button" value="approve" disabled={working || decisions.length !== result.skills.length}>
            Approve review
          </button>}
          {job.review?.approve && <span className="text-sm text-brand">Saved review approved · <a className="underline" href="/app/portfolio">Preview portfolio</a></span>}
        </div>
      </form>
    </section>
  );
}

export function AnalysisPage({ id }: { id: string }) {
  const endpoint = '/ai/jobs/' + encodeURIComponent(id);
  const [job, setJob] = useState<Job>();
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const next = await call<Job>(endpoint, 'GET', undefined, true);
        if (!active) return;
        setJob(next);
        setError('');
        if (next.status === 'QUEUED' || next.status === 'PROCESSING') timer = setTimeout(load, 5000);
      } catch (error) {
        if (active) setError(error instanceof Error ? error.message : 'Could not load analysis.');
      }
    }
    void load();
    return () => { active = false; clearTimeout(timer); };
  }, [endpoint, reload]);

  return (
    <div className="workspace-grid"><aside className="workspace-sidebar"><WorkspaceNav current="/app/projects" /></aside><main className="min-w-0">
      {job && <a className="text-brand underline" href={'/app/projects/' + job.evidence.projectId}>Back to project</a>}
      <h1 className="mb-5 mt-3 font-display text-4xl font-semibold">Evidence analysis</h1>
      {error && <div role="alert" className="mb-4 text-red-800">{error} <button className="underline" onClick={() => setReload(count => count + 1)}>Check again</button></div>}
      {!job && !error && <p role="status">Loading analysis…</p>}
      {job?.status === 'QUEUED' && <p role="status">Queued for analysis…</p>}
      {job?.status === 'PROCESSING' && <p role="status">Analyzing evidence…</p>}
      {job?.status === 'FAILED' && (
        <div className="rounded-xl border border-line bg-white p-6">
          <p className="mb-4">{job.error ?? 'Analysis failed.'}</p>
          {job.attempt < 3 && <button className="account-button" disabled={working} onClick={async () => {
            setWorking(true);
            setError('');
            try {
              setJob(await call<Job>(endpoint + '/retry', 'POST', undefined, true));
              setReload(count => count + 1);
            } catch (error) {
              setError(error instanceof Error ? error.message : 'Could not retry analysis.');
            } finally {
              setWorking(false);
            }
          }}>Retry analysis</button>}
        </div>
      )}
      {job?.status === 'SUCCEEDED' && <ReviewEditor job={job} endpoint={endpoint} onSave={setJob} />}
    </main></div>
  );
}
