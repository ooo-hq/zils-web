import Link from 'next/link';
import { RedesignShell } from '@/components/redesign/shell';
import r from '@/components/redesign/redesign.module.css';

export default function NotFound() {
  return (
    <RedesignShell>
      <div className={r.wrap}>
        <section style={{ padding: '96px 0 112px', maxWidth: 640 }}>
          <div
            style={{
              fontFamily: 'var(--font-plex-mono), ui-monospace, monospace',
              fontSize: 12,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: '#4338ca',
              marginBottom: 16,
            }}
          >
            404 · Not found
          </div>
          <h1
            style={{
              margin: 0,
              fontSize: 'clamp(40px, 5vw, 64px)',
              fontWeight: 700,
              letterSpacing: '-0.035em',
              lineHeight: 1.02,
              color: '#0a0a0c',
            }}
          >
            No decision for this page.
          </h1>
          <p
            style={{
              margin: '18px 0 0',
              fontSize: 16,
              lineHeight: 1.55,
              color: '#52525b',
            }}
          >
            The link may be old, or the page has moved.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 32 }}>
            <Link href="/" className={r.btnPrimary}>
              Go home
            </Link>
            <Link href="/examples" className={r.btnSecondary}>
              See examples
            </Link>
          </div>
        </section>
      </div>
    </RedesignShell>
  );
}
