import type { ReactNode } from 'react';
import Link from 'next/link';
import { ZilsWordmark } from '@/components/zils-wordmark';
import { MobileMenu } from '@/components/mobile-menu';
import { discordUrl, docsUrl } from '@/lib/shared';
import { HeaderAuth } from './header-auth';
import s from './redesign.module.css';

export type RedesignNavId =
  | 'home'
  | 'product'
  | 'examples'
  | 'pricing'
  | 'privacy'
  | 'terms'
  | 'contact'
  | 'z3'
  | 'model'
  | 'miners'
  | 'soup'
  | 'merge';

const NAV_LINKS = [
  { id: 'product', label: 'Product', href: '/product' },
  { id: 'examples', label: 'Examples', href: '/examples' },
  { id: 'benchmarks', label: 'Benchmarks', href: 'https://benchmark.zils.ai' },
  { id: 'pricing', label: 'Pricing', href: '/pricing' },
  { id: 'docs', label: 'Docs', href: docsUrl },
] as const;

const MOBILE_LINKS = [
  ...NAV_LINKS,
  { id: 'sign-in', label: 'Sign in', href: '/sign-in' },
] as const;

export function RedesignShell({
  current,
  children,
}: {
  current?: RedesignNavId;
  children: ReactNode;
}) {
  return (
    <div className={s.page} data-theme="light" id="top">
      <a className={s.skip} href="#main-content">
        Skip to content
      </a>

      <header className={s.header}>
        <div className={s.headerInner}>
          <div className={s.headerLeft}>
            <Link href="/" aria-label="Zils home" className={s.brand}>
              <ZilsWordmark className={s.brandMark} />
            </Link>
            <nav aria-label="Main navigation" className={s.nav}>
              {NAV_LINKS.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  className={current === item.id ? `${s.navLink} ${s.navLinkActive}` : s.navLink}
                  aria-current={current === item.id ? 'page' : undefined}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className={s.headerRight}>
            <div className={`zs ${s.mobileWrap}`}>
              <MobileMenu links={MOBILE_LINKS} current={current} />
            </div>
            <HeaderAuth />
            <Link href="/contact" className={s.headerCta}>
              Evaluate a decision
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1}>
        {children}
      </main>

      <footer className={s.footer}>
        <div className={s.footerTop}>
          <div className={s.footerBrand}>
            <Link href="/" aria-label="Zils home" className={s.footerLogoLink}>
              <ZilsWordmark className={s.footerMark} />
            </Link>
            <p>Custom decision models trained on your examples.</p>
          </div>
          <nav aria-label="Footer" className={s.footerCols}>
            <div>
              <h2>Product</h2>
              <ul>
                <li><Link href="/product">Overview</Link></li>
                <li><Link href="/#primitives">Zils Primitives</Link></li>
                <li><Link href="/product#fit">Zils Fit</Link></li>
                <li><Link href="/product#gateway">Learning Gateway</Link></li>
                <li><Link href="/pricing">Pricing</Link></li>
                <li><a href={docsUrl}>Documentation</a></li>
              </ul>
            </div>
            <div>
              <h2>Evidence</h2>
              <ul>
                <li><Link href="/#ledger">Banking77 live run</Link></li>
                <li><Link href="/examples">Use cases</Link></li>
                <li><a href="https://benchmark.zils.ai">Structured Decision Index</a></li>
                <li><Link href="/model">Research</Link></li>
              </ul>
            </div>
            <div>
              <h2>Network &amp; Open Source</h2>
              <ul>
                <li><Link href="/z3">z3 Models</Link></li>
                <li><Link href="/miners">Miners</Link></li>
                <li><Link href="/soup">Soup</Link></li>
                <li><Link href="/merge">Merge</Link></li>
                <li><a href="https://github.com/ooo-hq/zils">GitHub</a></li>
                <li><a href="https://github.com/ooo-hq/structured-decision-index">Benchmark Repo</a></li>
              </ul>
            </div>
            <div>
              <h2>Company</h2>
              <ul>
                <li><Link href="/privacy">Privacy &amp; Data</Link></li>
                <li><Link href="/terms">Terms</Link></li>
                <li><a href={discordUrl}>Discord</a></li>
                <li><a href="https://x.com/zils_ai">X</a></li>
                <li><Link href="/contact">Contact</Link></li>
              </ul>
            </div>
          </nav>
        </div>
        <div className={s.footerBottom}>
          <span>Your examples. Your cutoff. Your decision model.</span>
          <span>© 2026 Zils</span>
        </div>
      </footer>
    </div>
  );
}
