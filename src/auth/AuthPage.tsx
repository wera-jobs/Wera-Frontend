import { useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ArrowRight, LoaderCircle } from 'lucide-react';
import { useAuthConfig, useAuthMutation, useMe } from '../api/auth';
import { errorOrNull } from '../api/client';
import { useDocumentTitle } from '../lib/useDocumentTitle';
import { ThemeToggle } from '../lib/theme';
import { Logo } from '../components/Logo';
import { INPUT_CLS } from '../lib/styles';
import { Field } from '../components/Field';
import { GoogleSignIn } from './GoogleButton';

/**
 * Where to go after logging in or signing up. A new account goes to setup,
 * except when it was made to connect the extension: connect first, then
 * set up (#435).
 */
function afterAuth(mode: 'login' | 'signup', from: string): [string, { replace: true; state?: { next: string } }] {
  if (mode === 'login') return [from, { replace: true }];
  if (from === '/connect-extension') return [from, { replace: true, state: { next: '/welcome' } }];
  return ['/welcome', { replace: true }];
}

/** Login and signup share one card; `mode` picks the form. */
export default function AuthPage({ mode }: { mode: 'login' | 'signup' }) {
  useDocumentTitle(mode === 'login' ? 'Log in' : 'Sign up');
  const me = useMe();
  const auth = useAuthMutation(mode);
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/';
  // Switching between log in and sign up keeps where the user was going.
  const keep = from === '/' ? undefined : { from };
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const emailRef = useRef<HTMLInputElement>(null);
  const mailEnabled = useAuthConfig().data?.mail_enabled ?? false;

  // Signed in already, or just now: the answer sets the cached user, so
  // this sends the user on (a new account to setup, #435).
  if (me.data) {
    const [to, opts] = auth.isSuccess ? afterAuth(mode, from) : [from, { replace: true as const }];
    return <Navigate to={to} {...opts} />;
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    auth.mutate({ email, password, name: mode === 'signup' ? name : undefined });
  };
  const error =
    errorOrNull(auth.error);

  return (
    <main className="relative flex min-h-svh items-center justify-center px-4 py-10">
      <ThemeToggle className="absolute top-4 right-4" />
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="sr-only">{mode === 'login' ? 'Log in to Wera' : 'Create your Wera account'}</h1>
          <Logo size="lg" />
          <p className="mt-2 text-sm text-muted">
            {mode === 'login'
              ? 'Welcome back.'
              : 'Jobs from 8,000+ employers, from startups and hospitals to the Fortune 500, scored against your resume.'}
          </p>
        </div>
        <form
          onSubmit={submit}
          className="anim-rise space-y-4 rounded-card border border-border bg-surface p-5"
        >
          <GoogleSignIn onComingSoon={() => emailRef.current?.focus()} />
          {mode === 'signup' && (
            <Field label="Name">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                className={INPUT_CLS}
                placeholder="Your name"
              />
            </Field>
          )}
          <Field label="Email">
            <input
              ref={emailRef}
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              className={INPUT_CLS}
              placeholder="you@example.com"
            />
          </Field>
          <Field
            label="Password"
            hint={mode === 'signup' ? 'At least 10 characters.' : undefined}
          >
            <input
              type="password"
              required
              minLength={mode === 'signup' ? 10 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              className={INPUT_CLS}
            />
          </Field>
          {mode === 'login' && mailEnabled && (
            <Link to="/forgot-password" className="-mt-2 block text-right text-[11px] text-muted hover:text-accent">Forgot password?</Link>
          )}
          {error && (
            <p role="alert" className="rounded-lg bg-bad/10 px-3 py-2 text-xs text-bad">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={auth.isPending}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-bg transition-colors duration-150 hover:bg-accent/85 disabled:opacity-60"
          >
            {auth.isPending ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <ArrowRight className="size-4" />
            )}
            {mode === 'login' ? 'Log in' : 'Create account'}
          </button>
          {mode === 'signup' && (
            <p className="text-center text-[11px] leading-relaxed text-muted">
              By creating an account, you agree to the{' '}
              <Link to="/terms" className="underline underline-offset-2 hover:text-text">terms of service</Link> and{' '}
              <Link to="/privacy" className="underline underline-offset-2 hover:text-text">privacy policy</Link>.
            </p>
          )}
        </form>
        <p className="mt-4 text-center text-xs text-muted">
          {mode === 'login' ? (
            <>
              New here?{' '}
              <Link to="/signup" state={keep} className="font-medium text-accent underline decoration-current/40 underline-offset-2 hover:decoration-current">
                Create an account
              </Link>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <Link to="/login" state={keep} className="font-medium text-accent underline decoration-current/40 underline-offset-2 hover:decoration-current">
                Log in
              </Link>
            </>
          )}
        </p>
      </div>
    </main>
  );
}
