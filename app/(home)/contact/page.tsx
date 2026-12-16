import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { ContactForm } from '@/components/contact-form';
import { docsUrl } from '@/lib/shared';
import { RedesignShell } from '@/components/redesign/shell';
import s from '@/components/redesign/redesign.module.css';

export const metadata: Metadata = {
  title: 'Contact Zils — Evaluate One Decision',
  description:
    'Bring one recurring decision your software makes. We will help you replay it against your current setup and return a concrete coverage, error, and cost report.',
  alternates: { canonical: 'https://zils.ai/contact' },
};

export default function ContactPage() {
  return (
    <RedesignShell current="contact">
      <section className={s.subHero}>
        <div>
          <h1>Bring us one decision.</h1>
          <p className={s.subMeta}>No dataset export needed to start · Reply by email</p>
        </div>
        <p className={s.subHeroLead}>
          Tell us the question your software asks over and over, the choices it can return, roughly how often it runs, and what a wrong answer costs.
        </p>
      </section>

      <section className={s.sectionMajor}>
        <div className={s.evaluateSplit}>
          <div>
            <h2>What a 1-decision evaluation looks like.</h2>
            <ol className={s.evalSteps}>
              <li>
                <span>01</span>
                <div>
                  <strong>Qualify the decision first</strong>
                  <p>We review the exact rule, available choices, and how your team knows when an answer was wrong—no data upload required.</p>
                </div>
              </li>
              <li>
                <span>02</span>
                <div>
                  <strong>Agree on success criteria</strong>
                  <p>Set your acceptable error bar, review budget, latency target, and cutoff before running any training job.</p>
                </div>
              </li>
              <li>
                <span>03</span>
                <div>
                  <strong>Replay on a later period</strong>
                  <p>Compare your current rules or LLM, stock Zils, and a private trained Zils model on the same held-out cases while your live system stays untouched.</p>
                </div>
              </li>
              <li>
                <span>04</span>
                <div>
                  <strong>Decide from the report</strong>
                  <p>See what share Zils handles, every disagreement, fallback volume, and total monthly cost—and stop if a simpler setup wins.</p>
                </div>
              </li>
            </ol>

            <div className={s.evaluateLinks}>
              <Link href="/sign-in" className={s.textLink}>
                Prefer self-serve? Sign in &amp; top up $5 <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
              <a href={`${docsUrl}/getting-started/learning-gateway`} className={s.textLink}>
                Read Learning Gateway documentation <ArrowUpRight size={15} aria-hidden="true" />
              </a>
              <Link href="/privacy" className={s.textLink}>
                Review data &amp; privacy handling <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className={`zs ${s.formWrap}`}>
            <ContactForm />
          </div>
        </div>
      </section>
    </RedesignShell>
  );
}
