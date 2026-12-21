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

const TITLE = 'Small models for the decisions your LLM shouldn’t make.';
const DESCRIPTION =
  'Call hosted models for tool approval, claim verification, and memory writes in 180–235 ms, or train a private LoRA on your own traffic with $0 warm-hosting fees and confidence-gated handoff.';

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
    body: 'Run zils fit scan locally with zero network calls to find typed classification, routing, and yes/no calls.',
    artifact: 'questions.json',
  },
  {
    n: '02',
    title: 'Replay & inspect',
    body: 'Wrap a function with @record or bring historical labels to inspect every disagreement before training.',
    artifact: 'Disagreement report',
  },
  {
    n: '03',
    title: 'Train private LoRA',
    body: 'Train on your own examples at $0.20/M training tokens ($2 min) or free open miners, calibrated on held-out splits.',
    artifact: 'Callable model ID ($0 warm fee)',
  },
  {
    n: '04',
    title: 'Answer only when sure',
    body: 'Call the API directly or route through the Learning Gateway—uncertain calls stay with your provider with 5% spot checks.',
    artifact: 'Cutoff + auto-stop',
  },
] as const;

const API_TYPES: {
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
    question: '“Which team, action, or category applies?”',
    detail: 'Scores every option in one pass and returns the top label plus full calibrated probabilities.',
    href: `${docsUrl}/api/reference`,
  },
  {
    id: 'YesNo',
    name: 'Yes / No',
    apiKind: 'noul · binary probability',
    question: '“Does this break policy or need review?”',
    detail: 'Returns a single calibrated 0–1 probability so your code owns the action threshold.',
    href: `${docsUrl}/api/reference`,
  },
  {
    id: 'Score',
    name: 'Score',
    apiKind: 'score · ordered numeric scale',
    question: '“How well does this match the request?”',
    detail: 'Returns the calibrated expected score and probability across every level of your scale.',
    href: `${docsUrl}/api/reference`,
  },
];

export default function HomePage() {
  return (
    <RedesignShell current="home">
      <section className={s.hero}>
        <div className={s.heroCopy}>
          <h1>Small models for the decisions your LLM shouldn’t make.</h1>
          <p className={s.heroLead}>
            Call hosted models for tool approval, claim verification, and memory writes in 180–235 ms—or scan your codebase with <code>zils fit</code> to train a private LoRA on your own logs and answer only when confidence clears your cutoff.
          </p>
          <div className={s.heroActions}>
            <Link href="/sign-in" className={s.btnPrimary}>
              Start building
            </Link>
            <a href="#primitives" className={s.btnSecondary}>
              Inspect live traces
            </a>
            <a href="#evaluate" className={s.heroTextLink}>
              Or bring us one decision <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          </div>
          <p className={s.heroFootnote}>
            Pay-As-You-Go live · ${BETA_PRICING.millionInputTokens.toFixed(2)} / 1M logical input tokens · $0 warm-hosting fee for custom LoRAs · ${BETA_PRICING.startingCredit} top-up includes your first private training run
          </p>
        </div>
        <FitSpecimen defaultMode="gate" />
      </section>

      <section id="primitives" className={s.sectionMajor} aria-labelledby="zils-primitives-heading">
        <div className={s.benchHead}>
          <div>
            <h2 id="zils-primitives-heading">Zils Primitives. Ready-made checks for tools, claims, and memory.</h2>
            <p>
              Inspect real live traces across two production workflows: gating tool calls and claims with hosted defaults, and controlling agent memory state without rewriting your storage stack.
            </p>
          </div>
          <a href={`${docsUrl}/sdks/primitives`} className={s.textLink}>
            Read Zils Primitives docs <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        </div>
        <PrimitivesShowcase />
      </section>

      <section id="ledger" className={s.sectionMajor} aria-labelledby="workflow-heading">
        <div className={s.sectionIntro}>
          <h2 id="workflow-heading">When generic models miss your rules, train a private LoRA.</h2>
          <p>
            Zero-shot decision models plateau on app-specific schemas, wording traps, and custom label sets. Scan your repo locally, train a private adapter hosted at $0 warm fee, and graduate traffic through the Learning Gateway with live spot checks.
          </p>
        </div>
        <ol className={`${s.stepGrid} ${s.stepGridTight}`}>
          {WORKFLOW_STEPS.map((step) => (
            <li key={step.n} className={s.stepCard}>
              <span className={s.stepNum}>{step.n}</span>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
              <span className={s.stepArtifact}>{step.artifact}</span>
            </li>
          ))}
        </ol>
        <div className={s.ledgerSpacer}>
          <HandoffLedger />
        </div>
      </section>

      <section id="fit" className={s.sectionMajor} aria-labelledby="fit-heading">
        <div className={s.sectionIntro}>
          <h2 id="fit-heading">Where Zils earns its keep—and where it does not.</h2>
          <p>
            Single-pass decision models pay off when a judgment repeats at volume, latency or calibration matters, and your team can tell when an answer is wrong.
          </p>
        </div>
        <div className={s.compareGrid}>
          <div className={s.compareCol}>
            <h3>Worth running on Zils</h3>
            <ul>
              <li>
                <strong>Agent tool, claim, and memory gates.</strong> Call hosted <code>approve()</code>, <code>verify()</code>, or <code>commit()</code> in 180–235 ms instead of burning a second frontier LLM turn.
              </li>
              <li>
                <strong>Multi-tenant routing &amp; policy QA.</strong> Each customer or product line has its own rules and historical outcomes you can train and replay on (with $0 warm-hosting fees per LoRA).
              </li>
              <li>
                <strong>Online trace evaluation.</strong> Point Langfuse or LangSmith’s System One evaluator at Zils for high-volume claim and tool-call audits.
              </li>
              <li>
                <strong>Replacing slow or brittle classifier prompts.</strong> Bring existing labeled examples to measure exact coverage and disagreements before switching traffic.
              </li>
            </ul>
          </div>
          <div className={`${s.compareCol} ${s.compareColMuted}`}>
            <h3>Keep your current setup when</h3>
            <ul>
              <li>
                <strong>Deterministic code solves it.</strong> Exact IDs, regexes, ACLs, and schema validators are cheaper and stricter than any model—run them first via <code>guardTool({'{ policy }'})</code>.
              </li>
              <li>
                <strong>An off-the-shelf prompt already clears your bar at low volume.</strong> Under a few thousand calls a month, switching rarely pays back integration time.
              </li>
              <li>
                <strong>The task requires open-ended prose.</strong> Zils answers typed questions (choice, yes/no, score); it does not generate paragraphs or replace general chat models.
              </li>
              <li>
                <strong>No one can label what “right” means yet.</strong> Start with hosted defaults or log outcomes first before training a custom adapter.
              </li>
            </ul>
          </div>
        </div>

        <div className={s.apiTypesBlock}>
          <div className={s.apiTypesHead}>
            <div>
              <h3>Every primitive compiles to three typed API questions.</h3>
              <p>No prose parsing—send your state and typed question over HTTPS and receive calibrated probabilities in one pass.</p>
            </div>
            <a href={`${docsUrl}/api/reference`} className={s.textLink}>
              Read Decision API reference <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          </div>
          <div className={s.benchGrid}>
            {API_TYPES.map((item) => (
              <a key={item.id} href={item.href} className={s.benchCell}>
                <div className={s.benchTop}>
                  <h4>{item.name}</h4>
                  <ArrowUpRight size={15} aria-hidden="true" />
                </div>
                <span className={s.primitiveKind}>{item.apiKind}</span>
                <PrimitiveGlyph kind={item.id} />
                <p className={s.benchScope}>{item.question}</p>
                <span className={s.benchMetric}>{item.detail}</span>
              </a>
            ))}
          </div>
        </div>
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
            <span>Hosted API by model ID ($0 warm fee) + downloadable qualifying private weights.</span>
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
            <h2 id="pricing-heading">Simple usage pricing. $0 warm-hosting fee for custom models.</h2>
            <p>
              Pay-As-You-Go top-ups are live today at ${BETA_PRICING.millionInputTokens.toFixed(2)} per 1M logical input tokens across hosted primitives, stock models, and your private LoRA adapters. Start with a ${BETA_PRICING.startingCredit} credit (first standard private training run included), or talk to us for Production ($299/mo incl. $150 credit) and Dedicated VPC.
            </p>
            <p style={{ marginTop: 14 }}>
              <Link href="/pricing" className={s.textLink}>
                Compare Pay-As-You-Go, Production &amp; Dedicated tiers <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </p>
          </div>
          <div className={s.pricingRates}>
            <div>
              <span className={s.rateNum}>${BETA_PRICING.millionInputTokens.toFixed(2)}</span>
              <span className={s.rateDesc}>per 1M logical input tokens (primitives, stock &amp; custom)</span>
            </div>
            <div>
              <span className={s.rateNum}>$0</span>
              <span className={s.rateDesc}>output tokens &amp; warm-hosting fee for custom LoRAs</span>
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
              <Link href="/pricing" className={s.textLink}>
                See pricing, cost-per-1M table &amp; tiers <ArrowUpRight size={15} aria-hidden="true" />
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
