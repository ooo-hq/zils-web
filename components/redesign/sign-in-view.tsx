'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useAuthSession } from '@/components/auth-session';
import { ZilsWordmark } from '@/components/zils-wordmark';
import { GoogleMark } from '@/components/site/auth-frame';
import { sendSignInLink, signInWithGoogle } from '@/lib/training-auth';
import s from './sign-in.module.css';

const LANES = [
  { label: 'Billing', conf: '0.97 · Zils answered' },
  { label: 'Account changes', conf: '0.93 · Zils answered' },
  { label: 'Technical support', conf: '0.95 · Zils answered' },
  { label: 'Needs review', conf: '0.52 · Passed to provider' },
] as const;

const GOOGLE_ENABLED = process.env.NEXT_PUBLIC_ZILS_GOOGLE_AUTH_ENABLED === 'true';

export function SignInView() {
  const router = useRouter();
  const { client, session, error: sessionError } = useAuthSession();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState<'email' | 'google' | null>(null);
  const [lit, setLit] = useState(0);

  const result = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (sent) result.current?.focus();
  }, [sent]);
  useEffect(() => {
    if (session) router.replace('/train');
  }, [session, router]);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setInterval(() => setLit((i) => (i + 1) % LANES.length), 1800);
    return () => clearInterval(id);
  }, []);

  async function emailLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy('email');
    setError('');
    if (!client) {
      setError('Sign-in is unavailable. Please refresh and try again.');
      setBusy(null);
      return;
    }
    try {
      const { error: err } = await sendSignInLink(client, email, window.location.origin);
      if (err) throw err;
      setSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  async function google() {
    if (!client || busy) return;
    setBusy('google');
    setError('');
    try {
      const { error: err } = await signInWithGoogle(client, window.location.origin, '/train');
      if (err) throw err;
    } catch {
      setError('Google sign-in could not start. Please try again or use email.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className={s.auth} data-theme="light">
      <div className={s.left}>
        <div className={s.leftTop}>
          <Link href="/" aria-label="Zils home" className={s.logoLink}>
            <ZilsWordmark className={s.logoMark} />
          </Link>
          <span className={s.sysLabel}>Workspace</span>
        </div>

        <div className={s.pitch}>
          <p className={s.pitchTitle}>Custom decision models for your product.</p>
          <p className={s.pitchSub}>
            Train private models on your examples, inspect held-out disagreements, and manage your Learning Gateway cutoffs from one workspace.
          </p>

          <div className={s.lanes} aria-hidden="true">
            {LANES.map((lane, i) => (
              <div key={lane.label} className={i === lit ? `${s.lane} ${s.laneLit}` : s.lane}>
                <span className={s.laneName}>
                  <i className={s.laneDot} />
                  {lane.label}
                </span>
                <span className={s.laneConf}>{lane.conf}</span>
              </div>
            ))}
          </div>
        </div>

        <div className={s.leftFoot}>Your workspace · training, models, playground, billing</div>
      </div>

      <div className={s.right}>
        <div className={s.rightTop}>
          <Link href="/" className={s.backLink}>
            Back to zils.ai
          </Link>
        </div>

        <main id="main-content" tabIndex={-1} className={s.formShell}>
          {session !== null ? (
            <div aria-busy="true">
              <p className={s.sub}>Opening your workspace…</p>
            </div>
          ) : (
            <>
              <div role="status" ref={result} tabIndex={-1} className={s.status}>
                {sent && (
                  <>
                    <h1>Check your email.</h1>
                    <p className={s.sub}>A sign-in link is on its way.</p>
                  </>
                )}
              </div>

              {!sent && (
                <form onSubmit={emailLink} aria-label="Sign in to Zils" className={s.form}>
                  <h1>Sign in.</h1>
                  <p className={s.sub}>Open your Zils workspace.</p>

                  {(error || sessionError) && (
                    <p role="alert" className={s.alert}>
                      {error || sessionError}
                    </p>
                  )}

                  {GOOGLE_ENABLED && (
                    <>
                      <button
                        type="button"
                        className={s.googleBtn}
                        disabled={busy !== null}
                        onClick={google}
                      >
                        <GoogleMark />
                        Continue with Google
                      </button>
                      <div className={s.or}>
                        <span>or</span>
                      </div>
                    </>
                  )}

                  <div className={GOOGLE_ENABLED ? `${s.field} ${s.fieldCompact}` : s.field}>
                    <label htmlFor="sign-in-email">Email</label>
                    <input
                      id="sign-in-email"
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="you@company.com"
                      maxLength={254}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={busy === 'email'}
                    />
                  </div>

                  <button type="submit" className={s.submitBtn} disabled={busy !== null}>
                    {busy === 'email' ? 'Sending…' : 'Email me a sign-in link'}
                  </button>

                  <p className={s.fine}>New here? Signing in creates your workspace.</p>
                </form>
              )}
            </>
          )}

          <p className={s.legal}>
            By signing in you agree to the <Link href="/terms">Terms</Link> and{' '}
            <Link href="/privacy">Privacy policy</Link>.
          </p>
        </main>
      </div>
    </div>
  );
}
