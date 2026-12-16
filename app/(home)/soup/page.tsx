import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { docsUrl } from '@/lib/shared';
import { RedesignShell } from '@/components/redesign/shell';
import s from '@/components/redesign/redesign.module.css';

export const metadata: Metadata = {
  title: 'Greedy Soup — How z3 is made',
  description:
    'Every z3 tier is a greedy soup: up to five fine-tuned bodies averaged into one model and re-evaluated daily against a private exam.',
  alternates: { canonical: 'https://zils.ai/soup' },
};

const DAILY_STEPS = [
  {
    n: '01',
    title: 'Bring a body',
    body: 'Fine-tune your tier’s Qwen base, upload the full body to Hugging Face, and commit its hash on chain before the daily deadline.',
    artifact: 'zils-owner.json + commit',
  },
  {
    n: '02',
    title: 'Calibrate & score',
    body: 'Validators grade every body on a seeded private exam slice through the tier’s fixed answer layer after per-body calibration.',
    artifact: '3-round rolling exam score',
  },
  {
    n: '03',
    title: 'Add greedily',
    body: 'Start with the best body. Add the next best candidate only if the equal-weight average improves the score by at least 0.5 points. Cap at five.',
    artifact: 'Up to 5 seats',
  },
  {
    n: '04',
    title: 'Leave-one-out check',
    body: 'Lift each member out once. What the soup loses without a body is its measured contribution—seats are re-earned every single round.',
    artifact: 'Daily contribution delta',
  },
] as const;

const ENTRY_RULES = [
  ['Compatible bases', 'Qwen3.5-0.8B (lite), Qwen3.5-4B (mini), Qwen3.5-9B (flash), Qwen3.8-27B (z3) with that tier’s body layout.'],
  ['Fixed answer layer', 'You bring the body only. The tier’s answer head, prompt format, and runtime stay fixed.'],
  ['Weight drift cap', 'Stay within ~15% distance from the tier’s base Qwen checkpoint so weights remain safely mergeable.'],
  ['Permissive license', 'Apache-2.0, MIT, or BSD license required, with your hotkey declared in zils-owner.json.'],
  ['Anti-reheat filter', 'Near-exact re-uploads, copies of other miners’ bodies, and duplicate answer profiles are rejected.'],
  ['Round admission cap', 'Up to 20 bodies compete for 5 seats per round (at most 6 newly admitted per round in commitment order).'],
] as const;

export default function SoupPage() {
  return (
    <RedesignShell current="soup">
      <section className={s.subHero}>
        <div>
          <h1>Greedy soup: how z3 is built.</h1>
          <p className={s.subMeta}>Equal-weight averaging · Fixed readout · Re-earned every night</p>
        </div>
        <p className={s.subHeroLead}>
          Every z3 tier is an average of up to five model bodies—chosen greedily each day from open house models and miner submissions. A body keeps its seat only while the soup is stronger with it.
        </p>
      </section>

      <section className={s.sectionMajor}>
        <div className={s.sectionIntro}>
          <h2>Four steps, every day.</h2>
          <p>
            Confidence counts: answers are scored on calibrated probabilities, so sharpening confidence without improving decisions earns nothing.
          </p>
        </div>
        <ol className={s.stepGrid}>
          {DAILY_STEPS.map((step) => (
            <li key={step.n} className={s.stepCard}>
              <span className={s.stepNum}>{step.n}</span>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
              <span className={s.stepArtifact}>{step.artifact}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className={s.sectionMajor}>
        <div className={s.sectionIntro}>
          <h2>Entry rules and guardrails.</h2>
          <p>Upload to a private repo, commit the hash on chain, then make the repo public before the commit deadline so nobody can front-run your body.</p>
        </div>
        <div className={s.dataTableWrap}>
          <table className={s.dataTable}>
            <thead>
              <tr>
                <th>Rule</th>
                <th>Requirement</th>
              </tr>
            </thead>
            <tbody>
              {ENTRY_RULES.map(([rule, req]) => (
                <tr key={rule}>
                  <td><strong>{rule}</strong></td>
                  <td>{req}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className={s.heroActions}>
          <Link href="/merge" className={s.btnPrimary}>
            Try merging locally
          </Link>
          <a href={`${docsUrl}/operations/soup`} className={s.btnSecondary}>
            Read soup operations guide <ArrowUpRight size={15} aria-hidden="true" style={{ marginLeft: 6 }} />
          </a>
        </div>
      </section>
    </RedesignShell>
  );
}
