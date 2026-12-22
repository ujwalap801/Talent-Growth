import { useEffect, useState } from 'react';
import { call } from './accounts';
import { ReportPortfolio } from './admin';
import { WorkspaceNav } from './workspace-nav';

const labels = {
  objective: 'Objective', challenge: 'Challenge', approach: 'Approach',
  contribution: 'Contribution', outcome: 'Outcome', learnings: 'Learnings',
} as const;
const themes = { editorial: 'Editorial Warm', paper: 'Clean Paper', forest: 'Forest Slate' } as const;
type Layout = { analysisId: string; theme: keyof typeof themes; firstSection: 'skills' | 'case-study'; includeIntroduction?: boolean };
type Snapshot = Omit<Layout, 'analysisId'> & {
  slug: string; name: string; profession: string; specialization: string; title: string;
  introduction?: { headline: string; bio: string };
  skills: string[]; caseStudy: Record<keyof typeof labels, string>;
};
type Preview = Snapshot & { previewToken: string };
type Publication = { analysisId: string; snapshot: Snapshot; publishedAt: string };
type Settings = { slug: string | null; choices: { id: string; title: string }[]; publication: Publication | null };

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Try again.';
}

function PortfolioContent({ content, preview = false }: { content: Snapshot; preview?: boolean }) {
  const Title = preview ? 'h2' : 'h1';
  const Heading = preview ? 'h3' : 'h2';
  const skills = content.skills.length > 0 && (
    <section className="grid gap-3" key="skills">
      <Heading className="font-display text-3xl font-semibold">Evidence-backed skills</Heading>
      <p className="text-muted">Supported by approved project evidence.</p>
      <ul className="flex flex-wrap gap-2">
        {content.skills.map(skill => <li key={skill} className="rounded-full border border-line px-3 py-1 text-brand">{skill}</li>)}
      </ul>
    </section>
  );
  const caseStudy = <section className="grid gap-4" key="case-study">
    <Heading className="font-display text-3xl font-semibold">{content.title}</Heading>
    <dl className="grid gap-4">
      {Object.entries(labels).map(([key, label]) => {
        const text = content.caseStudy[key as keyof typeof labels];
        return text && <div key={key}>
          <dt className="font-bold">{label}</dt>
          <dd className="mt-1 whitespace-pre-line break-words">{text}</dd>
        </div>;
      })}
    </dl>
  </section>;

  return (
    <article className={'grid gap-8 rounded-xl border border-line p-6 sm:p-9 ' + (content.theme === 'editorial' ? 'bg-canvas' : 'bg-white')}>
      <header className={content.theme === 'forest' ? 'rounded-xl bg-brand p-6 text-white' : 'border-b border-line pb-6'}>
        <Title className="font-display text-5xl font-semibold">{content.name}</Title>
        <p className="mt-2">{[content.profession, content.specialization].filter(Boolean).join(' · ')}</p>
        {content.introduction?.headline && <p className="mt-4 font-bold">{content.introduction.headline}</p>}
        {content.introduction?.bio && <p className="mt-2 max-w-prose whitespace-pre-line leading-relaxed">{content.introduction.bio}</p>}
      </header>
      {content.firstSection === 'skills' ? [skills, caseStudy] : [caseStudy, skills]}
    </article>
  );
}

export function PublicPortfolio({ slug }: { slug: string }) {
  const [content, setContent] = useState<Snapshot>();
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void call<Snapshot>('/public/portfolios/' + encodeURIComponent(slug)).then(result => {
      if (active) setContent(result);
    }).catch(error => { if (active) setError(errorMessage(error)); });
    return () => { active = false; };
  }, [slug]);

  return <main className="mx-auto max-w-4xl px-6 pb-12">
    {error && <p role="alert">{error}</p>}
    {!content && !error && <p role="status">Loading portfolio…</p>}
    {content && <><PortfolioContent content={content} /><ReportPortfolio slug={slug} /></>}
  </main>;
}

export function PortfolioEditor() {
  const [settings, setSettings] = useState<Settings>();
  const [layout, setLayout] = useState<Layout>({ analysisId: '', theme: 'editorial', firstSection: 'skills' });
  const [preview, setPreview] = useState<Preview>();
  const [confirm, setConfirm] = useState(false);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void call<Settings>('/portfolio', 'GET', undefined, true).then(data => {
      if (!active) return;
      setSettings(data);
      const current = data.publication;
      setLayout({
        analysisId: current && data.choices.some(choice => choice.id === current.analysisId)
          ? current.analysisId : data.choices[0]?.id ?? '',
        theme: current?.snapshot.theme ?? 'editorial',
        firstSection: current?.snapshot.firstSection ?? 'skills',
        includeIntroduction: !!current?.snapshot.introduction,
      });
    }).catch(error => { if (active) setError(errorMessage(error)); });
    return () => { active = false; };
  }, []);

  function updateLayout(change: Partial<Layout>) {
    setLayout(current => ({ ...current, ...change }));
    setPreview(undefined);
    setConfirm(false);
    setMessage('');
  }

  async function run(action: () => Promise<void>) {
    setWorking(true);
    setError('');
    setMessage('');
    try { await action(); }
    catch (error) { setError(errorMessage(error)); }
    finally { setWorking(false); }
  }

  const publicPath = settings?.publication && settings.slug ? '/u/' + settings.slug : null;
  return (
<div className="workspace-grid"><aside className="workspace-sidebar"><WorkspaceNav current="/app/portfolio" /></aside><main className="min-w-0">
      <h1 className="mb-5 font-display text-4xl font-semibold">Portfolio preview and publishing</h1>
      {error && <p className="mb-4 text-red-800" role="alert">{error}</p>}
      {message && <p className="mb-4 text-brand" role="status">{message}</p>}
      {!settings && !error && <p role="status">Loading portfolio…</p>}
      {settings && <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
        <section className="rounded-xl border border-line bg-white p-6 lg:self-start">
          <h2 className="mb-4 font-display text-2xl font-semibold">{publicPath ? 'Published' : 'Unpublished'}</h2>
          {publicPath && <div className="mb-5 flex flex-wrap gap-3 text-brand">
            <a className="underline" href={publicPath}>Open public portfolio</a>
            <button className="underline" disabled={working} onClick={() => void run(async () => {
              await navigator.clipboard.writeText(new URL(publicPath, location.origin).href);
              setMessage('Public link copied.');
            })}>Copy link</button>
            <button className="underline" disabled={working} onClick={() => void run(async () => {
              await call('/portfolio/publication', 'DELETE', undefined, true);
              setSettings({ ...settings, publication: null });
              setMessage('Portfolio unpublished.');
            })}>Unpublish</button>
          </div>}
          {!settings.slug && <p className="mb-4"><a className="text-brand underline" href="/onboarding">Complete onboarding</a> to reserve your public URL.</p>}
          {!settings.choices.length ? <p>Approve a case study in <a className="text-brand underline" href="/app/projects">Projects</a> to feature it here.</p> : (
            <fieldset className="grid gap-4" disabled={working}>
              <label>Featured case study
                <select className="account-input" value={layout.analysisId} onChange={event => updateLayout({ analysisId: event.target.value })}>
                  {settings.choices.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
                </select>
              </label>
              <label>Public theme
                <select className="account-input" value={layout.theme} onChange={event => updateLayout({ theme: event.target.value as Layout['theme'] })}>
                  {Object.entries(themes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label className="flex items-start gap-2">
                <input type="checkbox" className="mt-1" checked={!!layout.includeIntroduction}
                  onChange={event => updateLayout({ includeIntroduction: event.target.checked })} />
                Include my saved headline and biography
              </label>
              <label>First section
                <select className="account-input" value={layout.firstSection} onChange={event => updateLayout({ firstSection: event.target.value === 'skills' ? 'skills' : 'case-study' })}>
                  <option value="skills">Evidence-backed skills</option><option value="case-study">Case study</option>
                </select>
              </label>
              <button className="rounded-lg border border-brand px-4 py-2 text-brand" disabled={!settings.slug || !layout.analysisId}
                onClick={() => void run(async () => {
                  setPreview(await call<Preview>('/portfolio/preview', 'POST', layout, true));
                  setConfirm(false);
                })}>Preview</button>
              {preview && !confirm && <button className="account-button" onClick={() => setConfirm(true)}>{publicPath ? 'Update publication' : 'Publish portfolio'}</button>}
              {preview && confirm && <div className="grid gap-3">
                <p>Your name, profession, approved case study, and accepted skills will be public. {preview.introduction && 'Your headline and biography will also be public. '}Evidence files and review notes stay private.</p>
                <button className="account-button" onClick={() => void run(async () => {
                  const publication = await call<Publication>('/portfolio/publish', 'POST', { ...layout, previewToken: preview.previewToken }, true);
                  setSettings({ ...settings, publication });
                  setPreview(undefined);
                  setConfirm(false);
                  setMessage('Portfolio published.');
                })}>Confirm publication</button>
                <button className="text-brand underline" onClick={() => setConfirm(false)}>Cancel</button>
              </div>}
            </fieldset>
          )}
        </section>
        <section aria-label="Portfolio preview">
          {(preview ?? settings.publication?.snapshot)
            ? <PortfolioContent content={(preview ?? settings.publication?.snapshot)!} preview />
            : <p className="rounded-xl border border-line p-6 text-muted">Choose a case study and preview your public page.</p>}
        </section>
      </div>}
    </main></div>
  );
}
