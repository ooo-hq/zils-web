import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { BETA_PRICING as PRICING } from '@/lib/pricing';
import { RedesignShell } from '@/components/redesign/shell';
import { WorkflowCalculator } from '@/components/redesign/workflow-calculator';
import s from '@/components/redesign/redesign.module.css';

const DESCRIPTION =
  'Start with a $5 prepaid credit (first standard training run included). $0.04/M logical input tokens, free output tokens, zero warm-hosting fees for custom adapters, and $0.20/M private training tokens ($2 min).';

export const metadata: Metadata = {
  title: 'Zils Pricing — $0.04/M logical input tokens',
  description: DESCRIPTION,
  alternates: { canonical: 'https://zils.ai/pricing' },
  openGraph: {
    title: 'Zils Pricing — $0.04/M logical input tokens',
    description: DESCRIPTION,
    url: 'https://zils.ai/pricing',
    siteName: 'Zils',
    type: 'website',
  },
  twitter: { card: 'summary', title: 'Zils Pricing — $0.04/M logical input tokens', description: DESCRIPTION },
};

const REAL_COST_ROWS = [
  {
    workload: 'Approve (ToolSafe unseen)',
    zilsTokens: '606.0',
    jevTokens: '894.2 (+48%)',
    zilsCost: '$24.24',
    jevCost: '$37.56',
    savings: '−35%',
  },
  {
    workload: 'Verify (RAGTruth official slice)',
    zilsTokens: '761.4',
    jevTokens: '1,068.2 (+40%)',
    zilsCost: '$30.45',
    jevCost: '$44.86',
    savings: '−32%',
  },
  {
    workload: 'Commit (StateMemBench Set A)',
    zilsTokens: '378.1',
    jevTokens: '658.4 (+74%)',
    zilsCost: '$15.13',
    jevCost: '$27.65',
    savings: '−45%',
  },
] as const;

const FAQS = [
  {
    q: 'What counts as a logical input token?',
    a: 'Each question is billed for its logical input (the shared state plus that question), so bundling multiple questions in one request costs the same as sending them separately. Output tokens (the model’s structured answer and probabilities) are free, and Zils does not bill hidden prompt-framing tokens.',
  },
  {
    q: 'Why is there no warm-hosting fee for custom models?',
    a: `Zils serves private LoRA adapters from a shared GPU adapter cache, so you do not pay idle GPU or per-model slot fees to keep custom models live. Each private training run costs $${PRICING.millionTrainingTokens.toFixed(2)} per million training tokens ($${PRICING.trainingRun} minimum), and inference is $${PRICING.millionInputTokens.toFixed(2)} per million logical input tokens across stock, hosted primitive, and custom models.`,
  },
  {
    q: 'What is the difference between private and open-tier training?',
    a: `Who sees your training examples. Private runs ($${PRICING.millionTrainingTokens.toFixed(2)}/M tokens, $${PRICING.trainingRun} min) are trained only on Zils workers, never sent to network miners, and qualifying models can be downloaded. Open-tier runs are free (up to 3/day, 5,000 examples per run), trained by Zils network miners who receive your training split under a 7-day deletion policy that Zils cannot verify, and served only through the Zils API.`,
  },
  {
    q: 'Does my prepaid credit expire?',
    a: 'No. Your prepaid credit has no monthly expiration and no recurring subscription fee. Top-ups are live now from your account billing dashboard; Production and Dedicated plans are onboarded directly with our engineering team.',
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
          <h1>$0.04 per million<br />logical input tokens.</h1>
          <p className={s.subMeta}>Free output tokens · Zero warm-hosting fees for custom adapters · Top-ups live today</p>
        </div>
        <p className={s.subHeroLead}>
          One flat inference rate across stock models, hosted primitives, and your own private adapters. Start with ${PRICING.startingCredit} in prepaid credit—your first standard private training run is included.
        </p>
      </section>

      <section className={s.planGrid} aria-label="Pricing schedule">
        <div className={s.planStart}>
          <span className={s.planBadge}>Prepaid top-ups live today</span>
          <p className={s.planPrice}>${PRICING.millionInputTokens.toFixed(2)}</p>
          <p className={s.planNote}>
            Per 1M logical input tokens—stock, hosted primitives, or custom LoRA adapters. Start with ${PRICING.startingCredit} in prepaid credit (first standard private training run included).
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
              Decision inference
              <span>Per 1M logical input tokens across stock, hosted primitives, and custom adapters</span>
            </dt>
            <dd>${PRICING.millionInputTokens.toFixed(2)}</dd>
          </div>
          <div className={s.rateRow}>
            <dt>
              Output tokens &amp; custom model warm hosting
              <span>Structured answers, calibrated probabilities, and hosted LoRA adapters</span>
            </dt>
            <dd className={s.rateAccent}>$0</dd>
          </div>
          <div className={s.rateRow}>
            <dt>
              First custom model
              <span>One standard private training run with your first ${PRICING.startingCredit} top-up</span>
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
              <span>Network miners, up to 3 runs/day &amp; 5,000 examples/run (API-served)</span>
            </dt>
            <dd className={s.rateAccent}>Free</dd>
          </div>
        </dl>
      </section>

      <section className={s.sectionMajor} aria-labelledby="tiers-heading">
        <div className={s.sectionIntro}>
          <h2 id="tiers-heading">Plans for self-serve evaluation through dedicated production.</h2>
          <p>
            Start self-serve with prepaid top-ups today. Upgrade only when you want managed Learning Gateway operations, invoiced billing, or dedicated GPU capacity.
          </p>
        </div>
        <div className={s.tierGrid}>
          <div className={s.tierCard}>
            <div className={s.tierHead}>
              <span className={s.planBadge}>Live today</span>
              <h3>Pay-As-You-Go</h3>
              <p className={s.tierPrice}>
                $0 / mo
                <span>${PRICING.startingCredit} prepaid top-up to start · ${PRICING.millionInputTokens.toFixed(2)}/M tokens</span>
              </p>
            </div>
            <ul className={s.tierList}>
              <li><strong>First private training run included</strong> with your first ${PRICING.startingCredit} top-up.</li>
              <li><strong>${PRICING.millionInputTokens.toFixed(2)} / 1M logical input tokens</strong> across stock, hosted primitives, and custom adapters.</li>
              <li><strong>$0 warm-hosting fee</strong> for custom LoRA adapters and $0 output tokens.</li>
              <li><strong>Free open-tier training</strong> (3 runs/day, up to 5,000 examples/run) and local <code>zils fit</code> replay.</li>
            </ul>
            <div className={s.tierFoot}>
              <Link href="/sign-in" className={s.btnPrimary}>
                Sign in &amp; top up
              </Link>
            </div>
          </div>

          <div className={`${s.tierCard} ${s.tierCardFeatured}`}>
            <div className={s.tierHead}>
              <span className={s.planBadge}>Onboarded with engineering</span>
              <h3>Production</h3>
              <p className={s.tierPrice}>
                $299 / mo
                <span>Includes $150/mo in inference &amp; training credit</span>
              </p>
            </div>
            <ul className={s.tierList}>
              <li><strong>Learning Gateway access:</strong> shadow comparison, calibrated confidence cutoffs, and 5% live audit checks with auto-shutoff.</li>
              <li><strong>Invoiced / recurring billing</strong> with no hard-402 prepaid balance interruptions.</li>
              <li><strong>Higher throughput limits</strong> and priority private training queue.</li>
              <li><strong>Unlimited custom adapters</strong> with $0 warm-hosting fees and drift alerts.</li>
            </ul>
            <div className={s.tierFoot}>
              <Link href="/contact" className={s.btnPrimary}>
                Request Production
              </Link>
            </div>
          </div>

          <div className={s.tierCard}>
            <div className={s.tierHead}>
              <span className={s.planBadge}>Enterprise</span>
              <h3>Dedicated / VPC</h3>
              <p className={s.tierPrice}>
                Custom
                <span>Starting at $2,500/mo · committed capacity</span>
              </p>
            </div>
            <ul className={s.tierList}>
              <li><strong>Dedicated GPU capacity</strong> and committed latency SLAs.</li>
              <li><strong>24-month model &amp; adapter version pinning</strong> so production thresholds never drift silently.</li>
              <li><strong>Zero data retention, private VPC deployment,</strong> or downloadable adapter weights.</li>
              <li><strong>Hands-on calibration</strong> and evaluation setup against your current incumbent.</li>
            </ul>
            <div className={s.tierFoot}>
              <Link href="/contact" className={s.btnSecondary}>
                Talk to engineering
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className={s.sectionMajor} aria-labelledby="compare-heading">
        <div className={s.sectionIntro}>
          <h2 id="compare-heading">Logical token billing changes the real cost per million calls.</h2>
          <p>
            Per-million-token sticker prices omit framing overhead. On identical SDK v0.4.33 requests measured 21 December 2026, Zils billed 29%–43% fewer tokens per call than TypeSafe Jev 1.16.
          </p>
        </div>
        <div className={s.dataTableWrap}>
          <table className={s.dataTable}>
            <thead>
              <tr>
                <th>Measured primitive workload</th>
                <th>Zils avg billed tokens</th>
                <th>Jev 1.16 avg billed tokens</th>
                <th>Zils / 1M calls ($0.04/M)</th>
                <th>Jev 1.16 / 1M calls ($0.042/M list)</th>
                <th>Per-call delta</th>
              </tr>
            </thead>
            <tbody>
              {REAL_COST_ROWS.map((row) => (
                <tr key={row.workload}>
                  <td><strong>{row.workload}</strong></td>
                  <td><code>{row.zilsTokens}</code></td>
                  <td><code>{row.jevTokens}</code></td>
                  <td><strong>{row.zilsCost}</strong></td>
                  <td>{row.jevCost}</td>
                  <td><strong>{row.savings}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={s.compareNote}>
          Scope: 20 stratified matched requests per primitive (10 positive, 10 negative) sent to hosted Zils aliases (<code>zils-approve</code>, <code>zils-verify</code>, <code>zils-commit</code>) and TypeSafe <code>jev-1.16.0</code> on 21 Dec 2026. Zils figures apply the $0.04/M logical input token rate to actual billed tokens; Jev 1.16 figures apply TypeSafe’s posted $0.042/M list rate to API-reported input tokens and exclude temporary promotional discounts, training, and fallback calls.
        </p>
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
