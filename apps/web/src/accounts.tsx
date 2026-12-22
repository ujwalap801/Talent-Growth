import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Dashboard } from './dashboard';

type Account = { name: string; onboardingComplete: boolean; roles: string[] };

function request(path: string, method: string, body?: object) {
  return fetch('/api/v1' + path, {
    method,
    credentials: 'same-origin',
    headers: method === 'GET' ? {} : { 'Content-Type': 'application/json', 'X-TalentGrowth-CSRF': '1' },
    body: body ? JSON.stringify(body) : undefined,
  });
}

let refreshInFlight: Promise<boolean> | undefined;
export async function call<T>(path: string, method = 'GET', body?: object, refresh = false): Promise<T> {
  let response = await request(path, method, body);
  if (response.status === 401 && refresh) {
    refreshInFlight ??= request('/auth/refresh', 'POST').then(result => result.ok).finally(() => {
      refreshInFlight = undefined;
    });
    if (await refreshInFlight) response = await request(path, method, body);
  }
  if (response.status === 401 && refresh) {
    location.replace('/login');
    throw new Error('Sign in again.');
  }
  if (response.status === 204) return undefined as T;
  const result = await response.json();
  if (!response.ok) throw new Error(result.error?.message ?? 'Something went wrong. Try again.');
  return result;
}

const authPages: Record<string, { title: string; action: string; endpoint: string; message: string }> = {
  '/login': { title: 'Sign in to your portfolio', action: 'Sign in', endpoint: 'login', message: '' },
  '/register': { title: 'Create your account', action: 'Create account', endpoint: 'register', message: '' },
  '/verify-email': { title: 'Verify your email', action: 'Verify email', endpoint: 'verify-email', message: 'Email verified. You can now sign in.' },
  '/forgot-password': { title: 'Forgot your password?', action: 'Send reset link', endpoint: 'forgot-password', message: 'If an eligible account exists, a reset link will be sent.' },
  '/reset-password': { title: 'Choose a new password', action: 'Reset password', endpoint: 'reset-password', message: 'Password reset. Sign in with your new password.' },
};

function Field({ label, name, type = 'text', minLength, maxLength, autoComplete }: {
  label: string; name: string; type?: string; minLength?: number; maxLength?: number; autoComplete?: string;
}) {
  return (
    <label className="grid gap-1 font-bold">
      {label}
      <input className="account-input" type={type} name={name} required
        minLength={minLength} maxLength={maxLength} autoComplete={autoComplete} />
    </label>
  );
}

function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-lg px-6 pb-12">
      <section className="rounded-xl border border-line bg-white p-6 sm:p-8">
        <h1 className="mb-6 font-display text-4xl font-semibold">{title}</h1>
        {children}
      </section>
    </main>
  );
}

function useSubmission() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  async function submit(action: () => Promise<void>) {
    setPending(true);
    setError('');
    setMessage('');
    try {
      await action();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Something went wrong. Try again.');
    } finally {
      setPending(false);
    }
  }
  return { pending, error, message, setMessage, submit };
}

export function AuthPage({ path }: { path: string }) {
  const page = authPages[path];
  const [linkToken] = useState(() => new URLSearchParams(location.hash.slice(1)).get('token'));
  const { pending, error, message, setMessage, submit } = useSubmission();
  const verifying = path === '/verify-email';
  const resetting = path === '/reset-password';
  const resend = verifying && !linkToken;
  const [google, setGoogle] = useState(false);
  useEffect(() => {
    if (path !== '/login' && path !== '/register') return;
    let active = true;
    void call<{ google: boolean }>('/auth/providers')
      .then(providers => { if (active) setGoogle(providers.google); })
      .catch(() => {});
    return () => { active = false; };
  }, [path]);

  useEffect(() => {
    if (linkToken) history.replaceState(null, '', path);
  }, [linkToken, path]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    await submit(async () => {
      const endpoint = resend ? 'resend-verification' : page.endpoint;
      const account = await call<Account>('/auth/' + endpoint, 'POST', {
        ...fields,
        ...((verifying || resetting) && linkToken ? { token: linkToken } : {}),
      });
      if (path === '/login') location.assign(account.onboardingComplete ? '/app/dashboard' : '/onboarding');
      else if (path === '/register') location.assign('/verify-email');
      else setMessage(resend ? 'If verification is pending, a new link will be sent.' : page.message);
    });
  }

  return (
    <Shell title={page.title}>
      {path === '/login' && new URLSearchParams(location.search).get('google') === 'failed' &&
        <p className="mb-4 text-red-800" role="alert">Google sign-in could not be completed. If you already have a password account, sign in with it.</p>}
      {google && <a className="account-button mb-5 block" href="/api/v1/auth/google">Continue with Google</a>}
      {error && <p className="mb-4 text-red-800" role="alert">{error}</p>}
      {message && <p className="mb-4" role="status">{message}</p>}
      {resend && <p className="mb-4">Check your inbox for a verification link or request another below.</p>}
      {resetting && !linkToken ? <a className="underline" href="/forgot-password">Request a new reset link</a> : (
        <form className="grid gap-4" onSubmit={onSubmit}>
          {path === '/register' && <Field label="Full name" name="name" maxLength={100} autoComplete="name" />}
          {(!verifying && !resetting || resend) && <Field label="Email address" name="email" type="email" maxLength={254} autoComplete="email" />}
          {(path === '/register' || path === '/login' || resetting) && (
            <Field label={resetting ? 'New password' : 'Password'} name={resetting ? 'newPassword' : 'password'}
              type="password" minLength={path === '/login' ? undefined : 12} maxLength={128}
              autoComplete={path === '/login' ? 'current-password' : 'new-password'} />
          )}
          <button className="account-button" disabled={pending}>
            {pending ? 'Please wait…' : resend ? 'Resend verification email' : page.action}
          </button>
        </form>
      )}
      <nav className="mt-5 flex flex-wrap gap-4 text-brand underline" aria-label="Account links">
        {path === '/login' ? <><a href="/register">Create account</a><a href="/forgot-password">Forgot password?</a></> : <a href="/login">Sign in</a>}
        {verifying && linkToken && <a href="/verify-email">Request another link</a>}
      </nav>
    </Shell>
  );
}

export function Workspace({ setup }: { setup: boolean }) {
  const [account, setAccount] = useState<Account>();
  const [profession, setProfession] = useState('');
  const [slug, setSlug] = useState('');
  const [checkedSlug, setCheckedSlug] = useState<{ value: string; available: boolean }>();
  const { pending, error, submit } = useSubmission();
  useEffect(() => {
    let active = true;
    void call<Account>('/auth/me', 'GET', undefined, true).then(result => {
      if (!active) return;
      if (!setup && !result.onboardingComplete) location.replace('/onboarding');
      else setAccount(result);
    }).catch(error => {
      if (active) void submit(async () => { throw error; });
    });
    return () => { active = false; };
  }, [setup]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    await submit(async () => {
      await call('/me/profile', 'PATCH', {
        profession: profession === 'Other' ? fields.get('customProfession') : profession,
        specialization: fields.get('specialization'),
        yearsExperience: Number(fields.get('yearsExperience')),
        goal: fields.get('goal'),
        slug: fields.get('slug'),
      }, true);
      location.assign('/app/dashboard');
    });
  }

  function signOut() {
    void submit(async () => {
      await call('/auth/logout', 'POST');
      location.assign('/login');
    });
  }

  if (!setup && account) return <>
    {error && <p role="alert" className="mx-auto max-w-6xl px-6 text-red-800">{error}</p>}
    <Dashboard name={account.name} roles={account.roles} pending={pending} signOut={signOut} />
  </>;

  return (
    <Shell title={setup ? 'Set up your professional profile' : 'Workspace overview'}>
      {error && <p role="alert" className="mb-4 text-red-800">{error}</p>}
      {!account && !error && <p role="status">Loading account…</p>}
      {account && (
        <form className="grid gap-4" onSubmit={save}>
          <label className="grid gap-1 font-bold">
            Profession
            <select className="account-input" required value={profession} onChange={event => setProfession(event.target.value)}>
              <option value="">Choose a profession</option>
              {['Teacher', 'Photographer', 'Marketing professional', 'Interior designer', 'Software developer', 'Other']
                .map(option => <option key={option}>{option}</option>)}
            </select>
          </label>
          {profession === 'Other' && <Field label="Your profession" name="customProfession" maxLength={100} />}
          <label>Specialization<input className="account-input" name="specialization" maxLength={100} /></label>
          <label>Years of experience<input className="account-input" name="yearsExperience" type="number" min="0" max="80" required /></label>
          <label>Portfolio goal<textarea className="account-input" name="goal" maxLength={500} /></label>
          <label>
            Portfolio URL slug
            <input className="account-input" name="slug" minLength={3} maxLength={64} required
              pattern="[a-z0-9]+(?:\x2D[a-z0-9]+)*" value={slug} onChange={event => setSlug(event.target.value)} />
            <span className="text-sm text-muted">Use lowercase letters, numbers, and hyphens.</span>
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="text-brand underline" disabled={pending || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length < 3}
              onClick={() => void submit(async () => {
                const result = await call<{ available: boolean }>('/me/profile/slug-availability?slug=' + encodeURIComponent(slug), 'GET', undefined, true);
                setCheckedSlug({ value: slug, available: result.available });
              })}>Check URL availability</button>
            {checkedSlug?.value === slug && <span role="status">{checkedSlug.available ? 'URL available' : 'This URL is already in use.'}</span>}
          </div>
          <button className="account-button" disabled={pending}>Continue to workspace</button>
        </form>
      )}
      {account && (
        <button className="mt-5 text-brand underline" disabled={pending} onClick={signOut}>Sign out</button>
      )}
    </Shell>
  );
}

export function AccountRoute({ path }: { path: string }) {
  if (path === '/onboarding' || path === '/app/dashboard') return <Workspace setup={path === '/onboarding'} />;
  if (Object.hasOwn(authPages, path)) return <AuthPage path={path} />;
  return <Shell title="Page not found"><a className="underline" href="/">Return to TalentGrowth</a></Shell>;
}
