import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { ContactForm } from '@/components/contact-form';
import { BETA_PRICING } from '@/lib/pricing';
import { docsUrl } from '@/lib/shared';
import { RedesignShell } from '@/components/redesign/shell';
import { FitSpecimen } from '@/components/redesign/fit-specimen';
import { HandoffLedger } from '@/components/redesign/handoff-ledger';
import { PrimitivesShowcase } from '@/components/redesign/primitives-showcase';
import { WorkflowCalculator } from '@/components/redesign/workflow-calculator';
import { PrimitiveGlyph, type PrimitiveGlyphId } from '@/components/redesign/diagrams';
import s from '@/components/redesign/redesign.module.css';

const TITLE = 'Custom decision models for your product.';
const DESCRIPTION =
  'Scan your codebase for classification, routing, and yes/no calls. Train a small decision model on your examples, inspect disagreements against your current LLM, and answer only when sure.';

export const metadata: Metadata = {
  title: `Zils — ${TITLE}`,
  description: DESCRIPTION,
  alternates: { canonical: 'https://zils.ai' },
  openGraph: {
    title: `Zils — ${TITLE}`,
    description: DESCRIPTION,
    url: 'https://zils.ai',
    siteName: 'Zils',
    type: 'website',
  },
  twitter: { card: 'summary', title: `Zils — ${TITLE}`, description: DESCRIPTION },
};

const WORKFLOW_STEPS = [
  {
    n: '01',
    title: 'Scan locally',
    body: 'Run zils fit scan in your repository. It reads source text locally with zero network requests, flags typed decision calls, and skips free-text generation.',
    artifact: 'questions.json',
  },
  {
    n: '02',
    title: 'Replay and inspect',
    body: 'Wrap a function with @record or bring historical labels. Replay real traffic against Zils and inspect every disagreement before training a single weight.',
    artifact: 'Coverage & disagreement report',
  },
  {
    n: '03',
    title: 'Train and calibrate',
    body: 'Train a private adapter on your examples or use the free open miner tier for non-sensitive data. Every model is calibrated and checked on held-out cases.',
    artifact: 'Private callable model ID',
  },
  {
    n: '04',
    title: 'Answer only when sure',
    body: 'Call the Decision API directly or route supported requests through the Learning Gateway. Uncertain calls stay with your provider, backed by 5% ongoing spot checks.',
    artifact: 'Cutoff + auto-stop guardrail',
  },
] as const;

const DECISION_PRIMITIVES: {
  id: PrimitiveGlyphId;
  name: string;
  apiKind: string;
  question: string;
  detail: string;
  href: string;
}[] = [
  {
    id: 'Choice',
    name: 'Choice',
    apiKind: 'choice · up to 255 options',
    question: '“Which team or category does this belong in?”',
    detail: 'Scores every option in one pass and returns the top label plus full probability distribution.',
    href: `${docsUrl}/api/reference`,
  },
  {
    id: 'YesNo',
    name: 'Yes / No',
    apiKind: 'noul · binary probability',
    question: '“Does this break policy or need human review?”',
    detail: 'Returns a single calibrated probability from 0 to 1 so your code owns the action threshold.',
    href: `${docsUrl}/api/reference`,
  },
  {
    id: 'Score',
    name: 'Score',
    apiKind: 'score · ordered numeric scale',
    question: '“How well does this result match the request?”',
    detail: 'Returns the calibrated expected score and probability across every level of your scale.',
    href: `${docsUrl}/api/reference`,
  },
];

export default function HomePage() {
  return (
    <RedesignShell current="home">
      <section className={s.hero}>
        <div className={s.heroCopy}>
          <h1>Custom decision models for your product.</h1>
          <p className={s.heroLead}>
            Scan your codebase for classification, routing, and yes/no calls. Train a small decision model on your examples, inspect disagreements against your current LLM, and let Zils answer only when its confidence clears your cutoff.
          </p>
          <div className={s.heroActions}>
            <a href="#evaluate" className={s.btnPrimary}>
              Evaluate one decision
            </a>
            <a href="#ledger" className={s.btnSecondary}>
              Inspect live 500-call replay
            </a>
          </div>
          <p className={s.heroFootnote}>
            Prepaid top-ups live · ${BETA_PRICING.startingCredit} starting credit includes your first standard training run · ${BETA_PRICING.millionInputTokens.toFixed(2)} / 1M input tokens
          </p>
        </div>
        <FitSpecimen />
      </section>

      <section id="ledger" className={s.sectionMajor} aria-labelledby="ledger-heading">
        <HandoffLedger />
      </section>

      <section id="workflow" className={s.sectionMajor} aria-labelledby="workflow-heading">
        <div className={s.sectionIntro}>
          <h2 id="workflow-heading">From existing code to verified handoff.</h2>
          <p>
            Start without switching providers or building an evaluation stack. Prove where a small decision model holds up before any production request changes hands.
          </p>
        </div>
        <ol className={s.stepGrid}>
          {WORKFLOW_STEPS.map((step) => (
            <li key={step.n} className={s.stepCard}>
              <span className={s.stepNum}>{step.n}</span>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
              <span className={s.stepArtifact}>{step.artifact}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className={s.sectionMajor} aria-labelledby="fit-heading">
        <div className={s.sectionIntro}>
          <h2 id="fit-heading">Where custom decision models earn their keep.</h2>
          <p>
            Training a private model only pays off when a decision repeats at volume and your team can tell when an answer is wrong.
          </p>
        </div>
        <div className={s.compareGrid}>
          <div className={s.compareCol}>
            <h3>Worth testing on Zils</h3>
            <ul>
              <li>
                <strong>Multi-tenant support routing.</strong> Each customer has different queues and a history of corrected handoffs you can train and replay on.
              </li>
              <li>
                <strong>Product-specific policy review.</strong> Community moderation or compliance checks where confirmed flags and appeals define your rules.
              </li>
              <li>
                <strong>Agent action and claim QA.</strong> High-volume post-conversation checks (including custom System One endpoints in Langfuse or LangSmith) verifying whether an agent did what it told the user.
              </li>
              <li>
                <strong>Replacing deprecated classification fine-tunes.</strong> Bring existing labeled examples to test whether a specialized decision model covers the same workload at predictable cost.
              </li>
            </ul>
          </div>
          <div className={`${s.compareCol} ${s.compareColMuted}`}>
            <h3>Keep your current setup when</h3>
            <ul>
              <li>
                <strong>Deterministic code solves it.</strong> Exact IDs, regexes, or schema checks are cheaper and easier to maintain than any model.
              </li>
              <li>
                <strong>An off-the-shelf prompt already clears your bar.</strong> At low volume, switching rarely pays back the integration work.
              </li>
              <li>
                <strong>The task requires open-ended prose.</strong> Zils answers typed questions (yes/no, pick one, score); it does not write paragraphs or replace general chat models.
              </li>
              <li>
                <strong>No one can label what “right” means yet.</strong> Start by instrumenting outcomes and reviewing a small sample before training.
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section className={s.sectionMajor} aria-labelledby="primitives-heading">
        <div className={s.benchHead}>
          <div>
            <h2 id="primitives-heading">Three typed answers. Calibrated probabilities in one pass.</h2>
            <p>
              No open-ended prose to parse. Send your state and typed questions through the Decision API—every response returns calibrated probabilities your code can act on.
            </p>
          </div>
          <a href="https://benchmark.zils.ai" className={s.textLink}>
            Explore benchmarks on benchmark.zils.ai <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        </div>
        <div className={s.benchGrid}>
          {DECISION_PRIMITIVES.map((item) => (
            <a key={item.id} href={item.href} className={s.benchCell}>
              <div className={s.benchTop}>
                <h3>{item.name}</h3>
                <ArrowUpRight size={15} aria-hidden="true" />
              </div>
              <span className={s.primitiveKind}>{item.apiKind}</span>
              <PrimitiveGlyph kind={item.id} />
              <p className={s.benchScope}>{item.question}</p>
              <span className={s.benchMetric}>{item.detail}</span>
            </a>
          ))}
        </div>
      </section>

      <section id="primitives" className={s.sectionMajor} aria-labelledby="zils-primitives-heading">
        <div className={s.benchHead}>
          <div>
            <h2 id="zils-primitives-heading">Zils Primitives. Your LLM shouldn’t be your agent’s traffic cop.</h2>
            <p>
              Fast, calibrated micro-decisions that keep your agent’s memory clean, gate risky actions before they fire, and upgrade from zero-shot to a private adapter trained on your own failures without changing a line of code.
            </p>
          </div>
          <a href={`${docsUrl}/sdks/primitives`} className={s.textLink}>
            Read Zils Primitives docs <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        </div>
        <PrimitivesShowcase />
      </section>

      <section className={s.sectionMajor} aria-labelledby="privacy-heading">
        <div className={s.sectionIntro}>
          <h2 id="privacy-heading">Know who sees your training examples before you upload.</h2>
          <p>
            You choose private or open training on every run. Neither tier is confidential computing; check your provider’s terms before training on provider-generated answers.
          </p>
        </div>
        <div className={s.privacyTable} role="region" aria-label="Private versus open training comparison">
          <div className={s.privacyRowHead}>
            <span>Dimension</span>
            <span>Private training (B2B default)</span>
            <span>Open tier (network miners)</span>
          </div>
          <div className={s.privacyRow}>
            <strong>Who sees examples</strong>
            <span>Zils workers only. Never sent to network miners.</span>
            <span>Approved Zils miners receive the training split (7-day deletion policy, unverified by Zils).</span>
          </div>
          <div className={s.privacyRow}>
            <strong>Best suited for</strong>
            <span>Authorized company or customer data.</span>
            <span>Public, synthetic, or non-sensitive evaluation data only.</span>
          </div>
          <div className={s.privacyRow}>
            <strong>Training price</strong>
            <span>${BETA_PRICING.millionTrainingTokens.toFixed(2)} / 1M training tokens (${BETA_PRICING.trainingRun} minimum).</span>
            <span>Free (up to 3 runs/day, 5,000 examples per run).</span>
          </div>
          <div className={s.privacyRow}>
            <strong>Portability</strong>
            <span>Hosted API by model ID + downloadable qualifying private weights.</span>
            <span>Hosted through the Zils API only.</span>
          </div>
        </div>
        <p className={s.privacyFoot}>
          <Link href="/privacy" className={s.textLink}>
            Read the full data handling policy <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </p>
      </section>

      <section id="pricing" className={s.sectionMajor} aria-labelledby="pricing-heading">
        <div className={s.pricingTop}>
          <div>
            <h2 id="pricing-heading">Simple usage pricing. Top-ups live today.</h2>
            <p>
              Start with a ${BETA_PRICING.startingCredit} prepaid credit. Your first standard private training run is included, and the full ${BETA_PRICING.startingCredit} remains available for inference. No subscriptions or per-model slot fees.
            </p>
          </div>
          <div className={s.pricingRates}>
            <div>
              <span className={s.rateNum}>${BETA_PRICING.millionInputTokens.toFixed(2)}</span>
              <span className={s.rateDesc}>per 1M input tokens (stock &amp; custom)</span>
            </div>
            <div>
              <span className={s.rateNum}>$0</span>
              <span className={s.rateDesc}>output tokens &amp; model slots</span>
            </div>
            <div>
              <span className={s.rateNum}>${BETA_PRICING.millionTrainingTokens.toFixed(2)}</span>
              <span className={s.rateDesc}>per 1M private training tokens (${BETA_PRICING.trainingRun} min)</span>
            </div>
          </div>
        </div>

        <WorkflowCalculator />
      </section>

      <section id="evaluate" className={s.sectionMajor} aria-labelledby="evaluate-heading">
        <div className={s.evaluateSplit}>
          <div>
            <h2 id="evaluate-heading">Bring us one decision.</h2>
            <p className={s.evaluateLead}>
              Tell us the question your software asks over and over, the choices it can return, rough monthly volume, and what a wrong answer costs.
            </p>
            <p className={s.evaluateSub}>
              We will help you replay one recurring decision and send back a concrete report: which requests Zils can take, what it gets wrong, what stays with your current provider, and the all-in cost of both paths.
            </p>
            <div className={s.evaluateLinks}>
              <Link href="/sign-in" className={s.textLink}>
                Or create an account and top up now <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
              <a href={`${docsUrl}/getting-started/learning-gateway`} className={s.textLink}>
                Read the Learning Gateway docs <ArrowUpRight size={15} aria-hidden="true" />
              </a>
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
