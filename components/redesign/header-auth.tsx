'use client';

import Link from 'next/link';
import { ChevronDown, LogOut, UserRound } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useAuthSession } from '@/components/auth-session';
import s from './redesign.module.css';

export function HeaderAuth() {
  const { client, session, error: sessionError } = useAuthSession();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!session) {
    return (
      <div className={s.accountWrap}>
        <Link href="/sign-in" className={s.signIn} title={sessionError || undefined}>
          Sign in
        </Link>
        {error && (
          <p className={s.accountErr} role="alert" style={{ position: 'absolute', right: 0, top: 'calc(100% + 8px)', width: 260, background: '#ffffff', border: '1px solid #fecaca', padding: '8px 10px', zIndex: 40 }}>
            {error}
          </p>
        )}
      </div>
    );
  }

  async function signOut() {
    if (!client || busy) return;
    setBusy(true);
    setError('');
    try {
      const { error: err } = await client.auth.signOut({ scope: 'local' });
      if (err) {
        setError('Signed out on this device. Server sign-out could not be confirmed.');
      }
      setOpen(false);
    } catch {
      setError('Signed out on this device. Server sign-out could not be confirmed.');
      setOpen(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div ref={container} className={s.accountWrap}>
      <button
        ref={trigger}
        type="button"
        className={s.accountBtn}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        <UserRound size={14} aria-hidden="true" />
        <span>Account</span>
        <ChevronDown size={13} aria-hidden="true" />
      </button>
      {open && (
        <div id={panelId} role="group" aria-label="Your account" className={s.accountPanel}>
          <div className={s.accountWho}>
            <span>Signed in as</span>
            <strong>{session.user.email || 'Your account'}</strong>
          </div>
          <Link href="/dashboard" className={s.accountItem} onClick={() => setOpen(false)}>
            Your workspace
          </Link>
          <Link href="/billing" className={s.accountItem} onClick={() => setOpen(false)}>
            Billing
          </Link>
          <button type="button" className={s.accountItem} disabled={busy} onClick={signOut}>
            <LogOut size={13} aria-hidden="true" />
            <span>{busy ? 'Signing out…' : 'Sign out'}</span>
          </button>
          {error && (
            <p className={s.accountErr} role="alert">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
