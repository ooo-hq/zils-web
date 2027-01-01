import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { docsUrl } from '@/lib/shared';
import { RedesignShell } from '@/components/redesign/shell';
import { FitSpecimen } from '@/components/redesign/fit-specimen';
import { GatewaySchematic, PrimitiveGlyph, type PrimitiveGlyphId } from '@/components/redesign/diagrams';
import s from '@/components/redesign/redesign.module.css';

export const metadata: Metadata = {
  title: 'Zils Product — Zils Fit, Custom Training & Learning Gateway',
  description:
    'Find typed decisions in your codebase, train private decision models on your examples, and hand off high-confidence calls through the Learning Gateway.',
  alternates: { canonical: 'https://zils.ai/product' },
};

const PRIMITIVES: { id: PrimitiveGlyphId; name: string; kind: string; desc: string }[] = [
  {
    id: 'Choice',
    name: 'Choice',
    kind: 'choice · up to 255 options',
    desc: 'Pick one option from a fixed list and receive calibrated probabilities for every candidate.',
  },
  {
    id: 'YesNo',
    name: 'Yes / No',
    kind: 'noul · 0 to 1 probability',
    desc: 'Answer a binary policy, safety, or escalation check with a single calibrated score.',
  },
  {
    id: 'Score',
    name: 'Score',
    kind: 'score · ordered numeric scale',
    desc: 'Rate relevance, urgency, or quality across discrete levels with expected value and distribution.',
  },
];

export default function ProductPage() {
  return (
    <RedesignShell current="product">
      <section className={s.subHero}>
        <div>
          <h1>One loop from repo scan to live handoff.</h1>
          <p className={s.subMeta}>Zils Fit · Custom Training · Learning Gateway · Decision API</p>
        </div>
        <p className={s.subHeroLead}>
          Every piece of Zils exists to get a team from an existing LLM call to a calibrated small model—without building your own evaluation harness or serving stack.
        </p>
      </section>

      <nav className={s.anchorBar} aria-label="Product sections">
        <a href="#fit" className={s.anchorLink}>01 Zils Fit</a>
        <a href="#training" className={s.anchorLink}>02 Custom Training</a>
        <a href="#gateway" className={s.anchorLink}>03 Learning Gateway</a>
        <a href="#api" className={s.anchorLink}>04 Decision API &amp; Integrations</a>
      </nav>

      <section id="fit" className={s.sectionMajor}>
        <div className={s.twoCol}>
          <div>
            <h2>01. Zils Fit</h2>
            <p className={s.heroLead}>
              Find which LLM calls in your codebase are actually typed decisions—and measure disagreements before changing anything in production.
            </p>
            <ul className={s.specList}>
              <li>
                <strong>Local static scan</strong>
                <span><code>zils fit scan .</code> reads Python and TypeScript source locally with zero network calls and skips free-text generation.</span>
              </li>
              <li>
                <strong>Coding agent skill</strong>
                <span>Install with <code>npx -y @zils/cli fit agent</code> for Claude Code, Cursor, or Codex to draft questions and inspect mismatches.</span>
              </li>
              <li>
                <strong>Non-invasive logging</strong>
                <span>Wrap an existing call with <code>@record</code> to log real inputs and answers without changing application behavior.</span>
              </li>
              <li>
                <strong>Honest boundaries</strong>
                <span>Logged provider answers measure agreement; verified human or system outcomes measure accuracy.</span>
              </li>
            </ul>
          </div>
          <FitSpecimen />
        </div>
      </section>

      <section id="training" className={s.sectionMajor}>
        <div className={s.sectionIntro}>
          <h2>02. Custom Training</h2>
          <p>
            Train a specialized adapter on your own labeled examples, calibrate probabilities on a separate split, and evaluate on held-out cases before anything becomes callable.
          </p>
        </div>
        <div className={s.compareGrid}>
          <div className={s.compareCol}>
            <h3>Private training (B2B default)</h3>
            <ul>
              <li><strong>Zils workers only.</strong> Your training examples are never sent to network miners.</li>
              <li><strong>$0.20 / 1M training tokens ($2 minimum).</strong> First standard run is included with a $5 prepaid top-up.</li>
              <li><strong>Portable artifacts.</strong> Qualifying private models get a callable API model ID and can be downloaded.</li>
              <li><strong>Explicit acceptance criteria.</strong> Held-out evaluation compares your candidate against its base; always compare against your incumbent too.</li>
            </ul>
          </div>
          <div className={`${s.compareCol} ${s.compareColMuted}`}>
            <h3>Open tier (network miners)</h3>
            <ul>
              <li><strong>Free to run.</strong> Up to 3 runs per day per account (up to 5,000 examples and 5M training tokens per run).</li>
              <li><strong>Data shared with miners.</strong> Approved network miners receive only the learning split under a 7-day deletion rule that Zils cannot verify.</li>
              <li><strong>Best for non-sensitive workloads.</strong> Use public, synthetic, or authorized non-sensitive datasets.</li>
              <li><strong>Hosted inference.</strong> Ready models are served through the Zils API at $0.04 / 1M logical input tokens.</li>
            </ul>
          </div>
        </div>
      </section>

      <section id="gateway" className={s.sectionMajor}>
        <div className={s.sectionIntro}>
          <h2>03. Learning Gateway</h2>
          <p>
            Let your trained model answer only when its confidence clears your cutoff, while every uncertain call stays with your existing provider.
          </p>
        </div>

        <GatewaySchematic
          cutoff="0.98"
          handledPct={51.0}
          deferredPct={49.0}
          agreementText="253/255 agreed"
          isLive
        />

        <ul className={s.specList}>
          <li>
            <strong>Activation floor</strong>
            <span>Answering is off by default per question and is not offered until at least 1,000 compared answers exist (with at least 300 at or above the chosen cutoff).</span>
          </li>
          <li>
            <strong>Confidence promises</strong>
            <span>Choose 99% (default), 98%, or 95% provider-match targets. Answered requests return the <code>X-Zils-Answered</code> header.</span>
          </li>
          <li>
            <strong>5% live checks &amp; auto-stop</strong>
            <span>5% of high-confidence calls are still sent silently to your provider. If 5+ checks differ in the last 400 checks and exceed 2× the allowed share, answering turns itself off automatically.</span>
          </li>
          <li>
            <strong>Current scope limits</strong>
            <span>Supports fixed-answer yes/no and single-field structured output calls, plus multi-question eligible Jev requests. Streamed requests and automatic retraining are not built yet.</span>
          </li>
        </ul>
      </section>

      <section id="api" className={s.sectionMajor}>
        <div className={s.benchHead}>
          <div>
            <h2>04. Decision API &amp; Ecosystem Integrations</h2>
            <p>
              Three typed primitives over HTTPS, plus drop-in System One compatibility for evaluation and agent observability tools.
            </p>
          </div>
          <a href={`${docsUrl}/api/reference`} className={s.textLink}>
            Read API reference <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        </div>

        <div className={s.benchGrid}>
          {PRIMITIVES.map((item) => (
            <div key={item.id} className={s.benchCell}>
              <div className={s.benchTop}>
                <h3>{item.name}</h3>
              </div>
              <span className={s.primitiveKind}>{item.kind}</span>
              <PrimitiveGlyph kind={item.id} />
              <span className={s.benchMetric}>{item.desc}</span>
            </div>
          ))}
        </div>

        <div style={{ marginTop: 32 }} className={s.compareGrid}>
          <div className={s.compareCol}>
            <h3>Hosted default agent gates (live in v0.4.33)</h3>
            <ul>
              <li>
                <strong><code>approve()</code> &amp; <code>guardTool()</code>.</strong> Routes by default to hosted <code>zils-approve</code> (227 ms warm median; 98.6% ToolSafe unseen). Run deterministic ACLs first via <code>policy</code>, and train a private adapter for domain-specific OOD tool schemas.
              </li>
              <li>
                <strong><code>verify()</code> &amp; <code>guardOutput()</code>.</strong> Routes by default to hosted <code>zils-verify</code> (234 ms warm median; 83.3% on RAGTruth slice vs 70.7% zero-shot Jev 1.16) to catch unsupported claims before replying.
              </li>
              <li>
                <strong><code>commit()</code> (binary write gate).</strong> Routes by default to hosted <code>zils-commit</code> (181 ms warm median; 94.1% on StateMemBench Set A vs 28.0% zero-shot Jev 1.16) to filter durable rules from chatter before writing to your store.
              </li>
            </ul>
          </div>
          <div className={`${s.compareCol} ${s.compareColMuted}`}>
            <h3>Composable &amp; custom-trained primitives</h3>
            <ul>
              <li>
                <strong><code>supersession()</code> &amp; <code>keep()</code>.</strong> Run on your client default (<code>zils-shared</code>, backed by <strong>Zeppelin v1</strong> — also callable as <code>zeppelin-v1</code> or <code>zeppelin</code>) to resolve temporary overrides against stored records or prune 2–64 context blocks.
              </li>
              <li>
                <strong><code>clarify()</code> &amp; experimental <code>firstError()</code>.</strong> Start zero-shot on <code>zils-shared</code> (<strong>Zeppelin v1</strong>); swap in a private LoRA via <code>model</code> once you log real confirmation or failure cases.
              </li>
              <li>
                <strong>One pricing surface.</strong> Hosted default gates, shared <strong>Zeppelin v1</strong> (<code>zils-shared</code>), stock models, and your private adapters all bill at $0.04 / 1M logical input tokens with $0 warm-hosting fee. <Link href="/#primitives" className={s.textLink}>Inspect live traces</Link>
              </li>
            </ul>
          </div>
        </div>

        <div style={{ marginTop: 32 }} className={s.integrationGrid}>
          <div className={s.integrationCard}>
            <h3>Langfuse custom evaluator</h3>
            <p>
              Point Langfuse’s System One decision-model evaluator at Zils to run high-volume trace checks on agent claims and tool outputs.
            </p>
            <code className={s.endpointCode}>https://training.zils.ai/decision/v1</code>
          </div>
          <div className={s.integrationCard}>
            <h3>LangSmith compatible provider</h3>
            <p>
              Configure Zils as a compatible decision-model provider for online evaluations alongside your existing trace datasets.
            </p>
            <code className={s.endpointCode}>https://training.zils.ai/decision</code>
          </div>
          <div className={s.integrationCard}>
            <h3>Vercel AI SDK &amp; CLI</h3>
            <p>
              Call Zils directly from TypeScript, Python, or curl using the System One decision request format—stock or private model ID.
            </p>
            <code className={s.endpointCode}>POST /v1/systemone · model: your-id</code>
          </div>
        </div>

        <div className={s.heroActions}>
          <Link href="/contact" className={s.btnPrimary}>
            Evaluate one decision
          </Link>
          <Link href="/pricing" className={s.btnSecondary}>
            See pricing &amp; calculator
          </Link>
        </div>
      </section>
    </RedesignShell>
  );
}
