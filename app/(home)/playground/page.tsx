import type { Metadata } from 'next';
import Link from 'next/link';
import { Playground } from '@/components/playground';
import { SignedInOnly } from '@/components/signed-in-only';
import { playgroundConfig, userApiUrl } from '@/lib/playground-server';
import { trainingConfig } from '@/lib/training-config';
import { RedesignShell } from '@/components/redesign/shell';
import s from '@/components/redesign/redesign.module.css';
import pg from '@/components/redesign/playground-shell.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Zils — Playground',
  description: 'Send a request to a Zils model and see the calibrated answers it returns.',
  robots: { index: false, follow: false },
};

const WORKSPACE_TABS = [
  { label: 'Playground', href: '/playground', active: true },
  { label: 'Dashboard', href: '/dashboard', active: false },
  { label: 'Train', href: '/train', active: false },
  { label: 'Models', href: '/models', active: false },
  { label: 'Gateway', href: '/gateway', active: false },
  { label: 'API Keys', href: '/keys', active: false },
  { label: 'Billing', href: '/billing', active: false },
] as const;

export default function PlaygroundPage() {
  const config = trainingConfig();

  return (
    <RedesignShell>
      <section className={s.subHero}>
        <div>
          <h1>Playground</h1>
          <p className={s.subMeta}>Live decision tester · Stock &amp; private models · Calibrated probabilities</p>
        </div>
        <p className={s.subHeroLead}>
          Send a context and typed questions directly to a Zils model and inspect the exact probabilities it returns.
        </p>
      </section>

      <nav className={pg.workspaceNav} aria-label="Workspace shortcuts">
        {WORKSPACE_TABS.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            className={tab.active ? `${pg.workspaceLink} ${pg.workspaceLinkActive}` : pg.workspaceLink}
            aria-current={tab.active ? 'page' : undefined}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      <div className={`zs ${pg.host}`}>
        <SignedInOnly auth={config ? { url: config.url, key: config.key } : undefined}>
          <Playground {...playgroundConfig()} apiUrl={userApiUrl()} />
          <p className={pg.fine}>
            Answers come only from the selected Zils model; there is no fallback model. One example is not an evaluation.
          </p>
        </SignedInOnly>
      </div>
    </RedesignShell>
  );
}
