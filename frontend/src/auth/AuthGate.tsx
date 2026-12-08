import { NotificationProvider } from '../components/NotificationCenter';
import { useState, type ReactNode } from 'react';
import { InstallAppBanner } from '../components/InstallAppBanner';
import { useAuth, type AccessVerificationStatus } from './AuthProvider';
import { ProductBrand } from '../components/ProductBrand';
import { APP_DISPLAY_NAME } from '../appIdentity';

export type AuthGateState =
  | 'authentication-loading'
  | 'authentication-error'
  | 'signed-out'
  | 'access-loading'
  | 'access-unavailable'
  | 'ready';

export function authGateState(input: {
  loading: boolean;
  error: string | null;
  authenticated: boolean;
  accessStatus: AccessVerificationStatus;
}): AuthGateState {
  if (input.loading) return 'authentication-loading';
  if (input.error) return 'authentication-error';
  if (!input.authenticated) return 'signed-out';
  if (input.accessStatus === 'unavailable') return 'access-unavailable';
  if (input.accessStatus !== 'ready') return 'access-loading';
  return 'ready';
}

export function authGateShowsEnvironmentChrome(authMode: string | null): boolean {
  return authMode === 'disabled' || authMode === 'local_review';
}

function FullScreenMessage({ children }: { children: ReactNode }) {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 px-4 py-8 sm:px-6 sm:py-12">
      <img
        alt=""
        className="absolute inset-0 h-full w-full object-cover object-center"
        src="/brand/yardfolio-landscape-home-hero.webp"
      />
      <span className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/75 to-emerald-950/30" />
      <span className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-slate-950/40" />
      <section className="relative grid w-full max-w-5xl overflow-hidden rounded-[2rem] border border-white/15 bg-slate-950/55 text-white shadow-2xl shadow-slate-950/50 backdrop-blur-md lg:grid-cols-[1.15fr_0.85fr]">
        <aside className="hidden min-h-[31rem] flex-col justify-between border-r border-white/10 p-10 text-left lg:flex">
          <ProductBrand className="text-sand" />
          <div>
            <p className="text-xs font-black uppercase tracking-[0.2em] text-emerald-300">
              Built for better care
            </p>
            <h2 className="mt-4 max-w-lg font-display text-5xl font-bold leading-[0.98] tracking-tight">
              Beautiful properties. Better-run days.
            </h2>
            <p className="mt-5 max-w-md text-base font-medium leading-7 text-slate-200">
              Connect the plan, the people, and the proof behind every property you care for.
            </p>
            <div className="mt-7 flex items-center gap-3 text-xs font-black uppercase tracking-[0.16em] text-emerald-200">
              <span>Plan</span>
              <span aria-hidden="true" className="text-emerald-400">•</span>
              <span>Care</span>
              <span aria-hidden="true" className="text-emerald-400">•</span>
              <span>Proof</span>
            </div>
          </div>
        </aside>
        <div className="flex min-h-[27rem] flex-col justify-center p-7 text-center sm:p-10">
          <ProductBrand className="mb-7 justify-center text-sand lg:hidden" />
          {children}
        </div>
      </section>
    </main>
  );
}

export function AuthGate({ children, showInstallBanner = true }: { children: ReactNode; showInstallBanner?: boolean }) {
  const auth = useAuth();
  const state = authGateState(auth);
  const [opening, setOpening] = useState(false);
  const [redirectFailed, setRedirectFailed] = useState(false);
  async function openSignIn() {
    setOpening(true);
    setRedirectFailed(false);
    try {
      await auth.signIn();
    } catch {
      setRedirectFailed(true);
    } finally {
      setOpening(false);
    }
  }

  if (state === 'authentication-loading') {
    return (
      <FullScreenMessage>
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-400">Preparing your workspace</p>
        <h1 className="mt-4 text-2xl font-bold text-white">Bringing today into view…</h1>
        <div className="mx-auto mt-7 h-1.5 w-24 overflow-hidden rounded-full bg-white/10" role="status">
          <span className="block h-full w-2/3 animate-pulse rounded-full bg-emerald-400" />
          <span className="sr-only">Loading secure session</span>
        </div>
      </FullScreenMessage>
    );
  }

  if (state === 'authentication-error') {
    return (
      <FullScreenMessage>
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-rose-400">Sign-in is temporarily unavailable</p>
        <h1 className="mt-4 text-2xl font-bold text-white">We couldn’t start sign-in</h1>
        <p className="mt-3 text-sm text-slate-300">{auth.error}</p>
        <p className="mt-3 text-xs text-slate-400">
          Wait a moment, then try again. You do not need to reload this page.
        </p>
        <button
          className="mt-6 w-full rounded-xl bg-emerald-600 px-5 py-3 font-semibold text-white hover:bg-emerald-500"
          onClick={auth.retryInitialization}
          type="button"
        >
          Try sign-in again
        </button>
      </FullScreenMessage>
    );
  }

  if (state === 'signed-out') {
    return (
      <FullScreenMessage>
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-400">Your workspace is ready</p>
        <h1 className="mt-4 text-3xl font-black tracking-tight text-white">Welcome back.</h1>
        <p className="mt-3 text-sm text-slate-300">
          Sign in to see the properties, work, and next steps that matter to you.
        </p>
        <div className="mt-6 grid grid-cols-3 gap-2 text-xs font-bold text-slate-200">
          <span className="rounded-xl border border-white/10 bg-white/5 px-2 py-3">Clear plans</span>
          <span className="rounded-xl border border-white/10 bg-white/5 px-2 py-3">Field ready</span>
          <span className="rounded-xl border border-white/10 bg-white/5 px-2 py-3">Trusted proof</span>
        </div>
        <button
          className="mt-7 w-full rounded-xl bg-emerald-500 px-5 py-3 font-black text-emerald-950 shadow-lg shadow-emerald-950/30 transition hover:bg-emerald-400"
          disabled={opening}
          onClick={() => void openSignIn()}
        >
          {opening ? 'Opening sign-in…' : 'Sign in'}
        </button>
        {redirectFailed && <p className="mt-3 text-sm text-white" role="alert">The sign-in page couldn’t open. Check your connection and try again.</p>}
        <p className="mt-4 text-xs text-slate-400">Secure access keeps customer and property details protected.</p>
      </FullScreenMessage>
    );
  }

  if (state === 'access-loading') {
    return (
      <FullScreenMessage>
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-400">Checking your access</p>
        <h1 className="mt-4 text-2xl font-bold text-white">Making sure you see the right work…</h1>
        <p className="mt-3 text-sm leading-6 text-slate-300">
          We’ll only show the companies, properties, and tools connected to your account.
        </p>
        <div className="mx-auto mt-7 h-1.5 w-24 overflow-hidden rounded-full bg-white/10" role="status">
          <span className="block h-full w-2/3 animate-pulse rounded-full bg-emerald-400" />
          <span className="sr-only">Checking company and property access</span>
        </div>
      </FullScreenMessage>
    );
  }

  if (state === 'access-unavailable') {
    return (
      <FullScreenMessage>
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-amber-300">We couldn’t confirm your access</p>
        <h1 className="mt-4 text-2xl font-bold text-white">Your information is still protected</h1>
        <p className="mt-3 text-sm leading-6 text-slate-300">
          {APP_DISPLAY_NAME} couldn’t confirm which company or properties this account can open. Nothing has been shown or changed.
        </p>
        <button
          className="mt-6 w-full rounded-xl bg-emerald-500 px-5 py-3 font-black text-emerald-950 hover:bg-emerald-400"
          onClick={() => void auth.refreshAccess()}
          type="button"
        >
          Check access again
        </button>
      </FullScreenMessage>
    );
  }

  const workspace = <NotificationProvider key={auth.userId} actor={auth.userId || ''}>{showInstallBanner && <InstallAppBanner />}{children}</NotificationProvider>;
  if (!authGateShowsEnvironmentChrome(auth.authMode)) {
    return workspace;
  }

  return (
    <>
      <aside className="environment-review-strip relative lg:sticky lg:top-0 z-40 flex flex-wrap items-center justify-between gap-3 border-b border-emerald-900 bg-slate-950 px-4 py-2 text-sm text-slate-200">
        <div className="flex flex-wrap items-center gap-2">
          {auth.authMode !== 'local_review' && <span className="font-semibold text-white">{auth.displayName}</span>}

          {auth.authMode === 'disabled' ? (
            <span className="rounded bg-amber-300 px-2 py-0.5 text-xs font-bold text-amber-950">
              AUTH DISABLED
            </span>
          ) : null}
          {auth.authMode === 'local_review' ? (
            <span className="rounded bg-sky-300 px-2 py-0.5 text-xs font-bold text-sky-950">
              LOCAL REVIEW ONLY
            </span>
          ) : null}
        </div>
        {auth.authMode === 'local_review' ? (
          <label className="grid w-full min-w-0 grid-cols-1 items-center gap-1 min-[361px]:flex min-[361px]:gap-2 text-xs font-bold uppercase tracking-wide text-sky-200 sm:w-auto">
            <span className="shrink-0">Review as</span>
            <select
              aria-label="Local reviewer account"
              className="min-h-11 w-full min-w-0 flex-1 rounded-lg border border-slate-600 bg-slate-900 px-3 text-sm font-semibold normal-case tracking-normal text-white"
              onChange={(event) => auth.selectLocalReviewer(event.target.value)}
              value={auth.activeLocalReviewerId ?? ''}
            >
              {auth.localReviewers.map((reviewer) => (
                <option key={reviewer.reviewer_id} value={reviewer.reviewer_id}>
                  {reviewer.display_name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </aside>
      {workspace}
    </>
  );
}
