import { Children, isValidElement, type ReactNode } from 'react';
import { RedesignShell } from '@/components/redesign/shell';
import r from '@/components/redesign/redesign.module.css';
import css from './policy-page.module.css';

export const policySlug = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function PolicyPage({ title, children, updated = '6 October 2026' }: { title: string; children: ReactNode; updated?: string }) {
  const items = Children.toArray(children).flatMap(c =>
    isValidElement<{ title: string }>(c) && c.type === PolicySection
      ? [{ id: policySlug(c.props.title), label: c.props.title }]
      : []);
  return (
    <RedesignShell>
      <div className={r.wrap}>
        <header className={css.head}>
          <div>
            <h1 className={css.h1}>{title}</h1>
            <p className={css.meta}>Updated {updated} · Zils at zils.ai</p>
          </div>
          {items.length > 0 && (
            <nav aria-label="On this page" className={css.toc}>
              {items.map((item) => (
                <a key={item.id} href={`#${item.id}`}>
                  {item.label}
                </a>
              ))}
            </nav>
          )}
        </header>
        <article className={css.article}>
          <div className={css.body}>{children}</div>
        </article>
      </div>
    </RedesignShell>
  );
}

export function PolicySection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section id={policySlug(title)} className={css.section}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}
