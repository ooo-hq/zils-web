import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { BETA_PRICING as PRICING } from '@/lib/pricing';
import { RedesignShell } from '@/components/redesign/shell';
import { WorkflowCalculator } from '@/components/redesign/workflow-calculator';
import s from '@/components/redesign/redesign.module.css';

const DESCRIPTION =
  'Start with a $5 prepaid credit (first standard training run included). $0.06/M input tokens, free output tokens, and $0.20/M private training tokens ($2 min).';

export const metadata: Metadata = {
  title: 'Zils Pricing — Pay as you go',
  description: DESCRIPTION,
  alternates: { canonical: 'https://zils.ai/pricing' },
  openGraph: {
    title: 'Zils Pricing — Pay as you go',
    description: DESCRIPTION,
    url: 'https://zils.ai/pricing',
    siteName: 'Zils',
    type: 'website',
  },
  twitter: { card: 'summary', title: 'Zils Pricing — Pay as you go', description: DESCRIPTION },
};

const FAQS = [
  {
    q: 'What counts as an input token?',
    a: 'Input tokens are the context, questions, and answer choices you send for a decision. Output tokens (the model’s structured answer and probabilities) are free.',
  },
  {
    q: 'Can I train and serve more than one custom model?',
    a: `Yes. There are no subscriptions, model-count tiers, or per-model slot fees. Each additional private training run costs $${PRICING.millionTrainingTokens.toFixed(2)} per million training tokens ($${PRICING.trainingRun} minimum), and you pay $${PRICING.millionInputTokens.toFixed(2)} per million input tokens when calling any stock or custom model.`,
  },
  {
    q: 'What is the difference between private and open-tier training?',
    a: `Who sees your training examples. Private runs ($${PRICING.millionTrainingTokens.toFixed(2)}/M tokens, $${PRICING.trainingRun} min) are trained only on Zils workers, never sent to network miners, and qualifying models can be downloaded. Open-tier runs are free (up to 3/day, 5,000 examples per run), trained by Zils network miners who receive your training split under a 7-day deletion policy that Zils cannot verify, and served only through the Zils API.`,
  },
  {
    q: 'Does my prepaid credit expire?',
    a: 'No. Your prepaid credit has no monthly expiration and no recurring subscription fee. Top-ups are live now from your account billing dashboard.',
  },
  {
    q: 'What happens if a training run fails or misses my target?',
    a: 'If a run fails because of Zils infrastructure, you receive a credit. A completed run pays for the training and evaluation work even if the resulting model does not clear your internal accuracy bar.',
  },
] as const;

export default function PricingPage() {
  return (
    <RedesignShell current="pricing">
      <section className={s.subHero}>
        <div>
          <h1>Usage pricing.<br />Top-ups live today.</h1>
          <p className={s.subMeta}>No subscriptions · No model-slot fees · Free output tokens</p>
        </div>
        <p className={s.subHeroLead}>
          Start with ${PRICING.startingCredit} in prepaid credit. Your first standard training run is included, and the full ${PRICING.startingCredit} stays available for inference.
        </p>
      </section>

      <section className={s.planGrid} aria-label="Pricing schedule">
        <div className={s.planStart}>
          <span className={s.planBadge}>Prepaid top-ups available</span>
          <p className={s.planPrice}>${PRICING.startingCredit}</p>
          <p className={s.planNote}>
            Prepaid credit to start. Includes your first standard private training run with your first top-up—no recurring fee, no seat licenses.
          </p>
          <div className={s.heroActions} style={{ marginTop: 12 }}>
            <Link href="/sign-in" className={s.btnPrimary}>
              Sign in &amp; top up
            </Link>
            <Link href="/contact" className={s.btnSecondary}>
              Evaluate one decision
            </Link>
          </div>
          <p className={s.subMeta} style={{ marginTop: 8 }}>
            <Link href="/billing" className={s.textLink} style={{ fontSize: 13 }}>
              View account billing
            </Link>
          </p>
        </div>

        <dl className={s.rateLedger}>
          <div className={s.rateRow}>
            <dt>
              First custom model
              <span>One standard private training run with your first top-up</span>
            </dt>
            <dd className={s.rateAccent}>Included</dd>
          </div>
          <div className={s.rateRow}>
            <dt>
              Private training
              <span>Per 1M training tokens, Zils workers only (${PRICING.trainingRun} minimum per run)</span>
            </dt>
            <dd>${PRICING.millionTrainingTokens.toFixed(2)}</dd>
          </div>
          <div className={s.rateRow}>
            <dt>
              Open-tier training
              <span>Network miners receive training split · up to 3 runs/day, 5,000 examples</span>
            </dt>
            <dd>Free</dd>
          </div>
          <div className={s.rateRow}>
            <dt>
              Model inference
              <span>Per 1M input tokens across both stock and custom models</span>
            </dt>
            <dd>${PRICING.millionInputTokens.toFixed(2)}</dd>
          </div>
          <div className={s.rateRow}>
            <dt>
              Output tokens &amp; model slots
              <span>Structured answers, calibrated probabilities, and hosted model IDs</span>
            </dt>
            <dd className={s.rateAccent}>$0</dd>
          </div>
        </dl>
      </section>

      <section className={s.sectionMajor} aria-labelledby="calc-heading">
        <div className={s.sectionIntro}>
          <h2 id="calc-heading">Price the full workflow, not just one token rate.</h2>
          <p>
            A gateway only avoids the upstream calls it actually answers. Use the sliders below to see combined monthly spend including fallback calls and 5% live checks.
          </p>
        </div>
        <WorkflowCalculator />
      </section>

      <section className={s.sectionMajor} aria-labelledby="faq-heading">
        <div className={s.sectionIntro}>
          <h2 id="faq-heading">Pricing details and limits.</h2>
        </div>
        <div className={s.faqList}>
          {FAQS.map((item) => (
            <details key={item.q} className={s.faqItem}>
              <summary>
                <span>{item.q}</span>
                <ChevronDown size={17} aria-hidden="true" />
              </summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </section>
    </RedesignShell>
  );
}
