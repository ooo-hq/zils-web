import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { docsUrl } from '@/lib/shared';
import { RedesignShell } from '@/components/redesign/shell';
import { Z3Showcase } from '@/components/redesign/z3-showcase';
import s from '@/components/redesign/redesign.module.css';

export const metadata: Metadata = {
  title: 'z3 — The Zils decision-model line',
  description:
    'Four decision-model lineages (z3-lite, z3-mini, z3-flash, z3). z3-lite v1 and z3-mini v1 are the founding baselines; nightly greedy soups compete for subsequent releases.',
  alternates: { canonical: 'https://zils.ai/z3' },
};

const WEIGHTS =
  'https://huggingface.co/zils-ai/z3-mini-v1/tree/c9b7515250c0444192767fc00975402f12421413';

const RELEASE_STEPS = [
  {
    n: '01',
    title: 'Submit',
    body: 'Miners commit a full model body on chain for the tier they trained it for, keeping the tier’s answer layer and runtime fixed.',
    artifact: 'On-chain commitment + HF weights',
  },
  {
    n: '02',
    title: 'Nightly soup',
    body: 'Validators grade every candidate on a seeded private exam slice, rebuild each tier’s greedy soup of up to five bodies, and pay its seats.',
    artifact: 'Daily soup + seat payouts',
  },
  {
    n: '03',
    title: 'Release window',
    body: 'Every 14 to 28 days, a candidate soup must beat the current release on two disjoint sealed draws 12 hours apart and pass the customer adapter regression suite.',
    artifact: 'Two-draw sealed gate',
  },
  {
    n: '04',
    title: 'Official release',
    body: 'A reviewed promotion publishes the next version with its checkpoint, recorded evidence, and member list of each seat’s hotkey and body hash.',
    artifact: 'Versioned lineage release',
  },
] as const;

export default function Z3Page() {
  return (
    <RedesignShell current="z3">
      <section className={s.subHero}>
        <div>
          <h1>z3: decision models improved through competition.</h1>
          <p className={s.subMeta}>Four tiers · Log-scale monoliths · Open Apache-2.0 checkpoints</p>
        </div>
        <p className={s.subHeroLead}>
          Start from the current founding baseline. Miners train bodies, validators grade them on sealed exams, and qualifying greedy soups become the next release in each lineage.
        </p>
      </section>

      <section aria-label="z3 flagship model explorer" style={{ paddingBottom: 56 }}>
        <Z3Showcase />
      </section>

      <section className={s.sectionMajor}>
        <div className={s.twoCol}>
          <div>
            <h2>v1 today, a greedy soup next.</h2>
            <p className={s.heroLead}>
              z3-mini v1 is the current release. It uses the unchanged upstream <code>vllm-sr/d3-mini</code> weights selected as the founding baseline—not trained by Zils or elected as a miner winner.
            </p>
            <p className={s.evaluateSub}>
              The next version starts from five open house models (v1 among them) plus any miner bodies that measurably improve the average. Because v1 is included in every mini soup, a soup that nothing lifts past v1 cannot clear the release bar.
            </p>
            <div className={s.heroActions}>
              <a href={`${docsUrl}/getting-started/models`} className={s.btnPrimary}>
                Read the model guide
              </a>
              <Link href="/miners" className={s.btnSecondary}>
                Start mining
              </Link>
            </div>
          </div>

          <dl className={s.rateLedger} style={{ border: '1px solid var(--ink)' }}>
            <div className={s.rateRow}>
              <dt>Current release<span>Founding mini baseline</span></dt>
              <dd className={s.rateAccent}>z3-mini v1</dd>
            </div>
            <div className={s.rateRow}>
              <dt>Parameters<span>Qwen3.5-4B + 0.33B vision tower</span></dt>
              <dd>4.54B</dd>
            </div>
            <div className={s.rateRow}>
              <dt>Input ceiling<span>No silent truncation</span></dt>
              <dd>4,096 tok</dd>
            </div>
            <div className={s.rateRow}>
              <dt>Modalities<span>Text, images, and video</span></dt>
              <dd>4 img / 1 vid</dd>
            </div>
            <div className={s.rateRow}>
              <dt>Weights<span>Byte-identical mirror · Apache-2.0</span></dt>
              <dd>
                <a href={WEIGHTS} className={s.textLink} style={{ fontSize: 14 }}>
                  Hugging Face <ArrowUpRight size={14} aria-hidden="true" />
                </a>
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <section className={s.sectionMajor}>
        <div className={s.sectionIntro}>
          <h2>Each new release earns its place.</h2>
          <p>
            A submitted candidate is not an official release, and a win in one parameter tier never qualifies another tier.
          </p>
        </div>
        <ol className={s.stepGrid}>
          {RELEASE_STEPS.map((step) => (
            <li key={step.n} className={s.stepCard}>
              <span className={s.stepNum}>{step.n}</span>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
              <span className={s.stepArtifact}>{step.artifact}</span>
            </li>
          ))}
        </ol>
        <div className={s.evaluateLinks} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 24 }}>
          <Link href="/soup" className={s.textLink}>
            How the greedy soup is made <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
          <Link href="/merge" className={s.textLink}>
            Merge a soup locally <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
          <Link href="/model" className={s.textLink}>
            Read the research &amp; evidence <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </section>
    </RedesignShell>
  );
}
