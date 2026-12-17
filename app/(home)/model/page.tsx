import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { RedesignShell } from '@/components/redesign/shell';
import s from '@/components/redesign/redesign.module.css';

export const metadata: Metadata = {
  title: 'Zils Research — Recorded Studies & Evidence',
  description:
    'Published decision-model experiments, d3-mini sealed exam evidence, base promotion rules, and model-merging prior art with explicit limits.',
  alternates: { canonical: 'https://zils.ai/model' },
};

const STUDIES = [
  {
    date: '16 Nov 2026',
    title: 'Learning Gateway live answering (Banking77)',
    summary: '255 of 500 unseen messages handled by private Zils adapter at 0.98 cutoff; 253/255 agreed with Claude Haiku 5.5, 245/255 matched dataset labels, 0.38s vs 1.37s median.',
    href: '/#ledger',
    linkLabel: 'Inspect live ledger',
  },
  {
    date: 'Dec 2026',
    title: 'Structured Decision Index (benchmark.zils.ai)',
    summary: 'Open, PR-friendly evaluations across Choice, Span, Box, Keep, Match, and Supersession (ooo-hq/structured-decision-index)—never collapsed into one opaque headline number.',
    href: 'https://benchmark.zils.ai',
    linkLabel: 'Open benchmark.zils.ai',
  },
  {
    date: 'Oct 2026',
    title: 'Mate-in-one chess & flight delay studies',
    summary: 'Task-tuned 4B decision models evaluated on held-out chess tactics and tabular flight-delay risk with calibration comparisons.',
    href: '/model/chess-study',
    linkLabel: 'Read chess study',
  },
  {
    date: 'Oct 2026',
    title: 'B300 full-weight vs. LoRA follow-up',
    summary: 'Full-weight training on H2O Lightning 4B trailed small LoRA adapters at equal data (79.8% vs. 84.4% ABCD test accuracy).',
    href: '/model/b300-study',
    linkLabel: 'Read B300 study',
  },
] as const;

const D3_EVIDENCE = [
  [
    'First sealed draw (round-one holdout, validator rule)',
    'Brier 0.184 · 87.7% acc',
    'Brier 0.142 · 89.8% acc',
    'Eligible on first draw; reproduced exactly through validator code.',
  ],
  [
    'Confirmation draw (disjoint sealed set, 1,156 test cases, 12h later)',
    'Brier 0.1794 · 88.5% acc',
    'Brier 0.1790 · 88.6% acc',
    'No winner confirmed: +0.0004 gain (95% CI −0.022 to +0.023), short of the 0.01 bar.',
  ],
  [
    'Adapter regression suite (ABCD reference job)',
    'Brier 0.2801 · 81.6%',
    'Brier 0.2515 · 84.0%',
    'Passed on the single checked reference job.',
  ],
  [
    '500-case ABCD test cohort (frozen recipe, 4,096 examples, 2 seeds)',
    '83.0%',
    '83.4%',
    'Statistical tie (confidence interval includes zero).',
  ],
  [
    'Historical ABCD cohort',
    '83.6%',
    '86.6%',
    'd3-mini ahead (95% interval +0.6 to +5.4 points).',
  ],
] as const;

const MERGING_LITERATURE = [
  {
    paper: 'Model Soups (Wortsman et al., 2022)',
    href: 'https://arxiv.org/abs/2203.05482',
    finding: 'Averaging weights of models fine-tuned from one pretrained base often beats the best single checkpoint at zero extra inference cost.',
    limit: 'No-worse guarantee holds on the selection split, not unseen traffic—requiring fresh private subsets nightly.',
  },
  {
    paper: 'Command A Technical Report (Cohere, 2025)',
    href: 'https://cohere.com/research/papers/command-a-technical-report.pdf',
    finding: 'Plain linear averaging of specialists matched more elaborate merge schemes; evaluation—not merging—was the bottleneck.',
    limit: 'All specialists came from one trusted internal team, not open competing contributors.',
  },
  {
    paper: 'ColD Fusion (Don-Yehiya et al., 2022)',
    href: 'https://arxiv.org/abs/2212.01378',
    finding: 'Independent fine-tunes fused into the next shared checkpoint across repeated rounds.',
    limit: 'Cooperative contributors with no adversarial reward dynamics.',
  },
  {
    paper: 'WARM (Ramé et al., 2024)',
    href: 'https://arxiv.org/abs/2401.12187',
    finding: 'Weight-averaged reward models proved more robust under distribution shift than individual checkpoints.',
    limit: 'Reward models rather than calibrated multi-class decision models.',
  },
] as const;

export default function ModelPage() {
  return (
    <RedesignShell current="model">
      <section className={s.subHero}>
        <div>
          <h1>Recorded research and honest limits.</h1>
          <p className={s.subMeta}>Single-source flags · Confirmation draws · Reproducible code</p>
        </div>
        <p className={s.subHeroLead}>
          Every Zils experiment states its dataset, date, comparator, and where gains failed to carry over—including draws that tied.
        </p>
      </section>

      <section aria-label="Published studies" style={{ paddingBottom: 56 }}>
        <div className={s.compareGrid}>
          {STUDIES.map((study, i) => (
            <div
              key={study.title}
              className={s.compareCol}
              style={{
                borderTop: i >= 2 ? '1px solid var(--ink)' : undefined,
                borderLeft: i % 2 === 1 ? '1px solid var(--ink)' : undefined,
              }}
            >
              <span className={s.stepNum}>{study.date}</span>
              <h3 style={{ marginTop: 10 }}>{study.title}</h3>
              <p style={{ margin: '0 0 18px', fontSize: 15, color: 'var(--slate)', lineHeight: 1.55 }}>
                {study.summary}
              </p>
              <Link href={study.href} className={s.textLink}>
                {study.linkLabel} <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </div>
          ))}
        </div>
      </section>

      <section className={s.sectionMajor}>
        <div className={s.sectionIntro}>
          <h2>d3-mini vs. H2O Lightning: sealed exam record.</h2>
          <p>
            d3-mini cleared the first sealed draw, tied on the confirmation draw 12 hours later, and was adopted by explicit operator override for its vision support and adapter training gains—not as a rule win.
          </p>
        </div>
        <div className={s.dataTableWrap}>
          <table className={s.dataTable}>
            <thead>
              <tr>
                <th>Evaluation</th>
                <th>H2O (prior incumbent)</th>
                <th>d3-mini (z3-mini v1)</th>
                <th>Outcome &amp; limit</th>
              </tr>
            </thead>
            <tbody>
              {D3_EVIDENCE.map(([evalName, h2o, d3, note]) => (
                <tr key={evalName}>
                  <td><strong>{evalName}</strong></td>
                  <td><code>{h2o}</code></td>
                  <td><code>{d3}</code></td>
                  <td>{note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={s.sectionMajor}>
        <div className={s.sectionIntro}>
          <h2>Model-merging prior art (and what it does not prove for Zils).</h2>
          <p>
            Our nightly greedy soup draws on published weight-averaging work while keeping explicit track of the gap between cooperative lab runs and open miner competitions.
          </p>
        </div>
        <div className={s.dataTableWrap}>
          <table className={s.dataTable}>
            <thead>
              <tr>
                <th>Paper</th>
                <th>Published finding</th>
                <th>What it does not establish for Zils</th>
              </tr>
            </thead>
            <tbody>
              {MERGING_LITERATURE.map((item) => (
                <tr key={item.paper}>
                  <td>
                    <a href={item.href} className={s.textLink} style={{ fontSize: 14 }}>
                      {item.paper}
                    </a>
                  </td>
                  <td>{item.finding}</td>
                  <td>{item.limit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className={s.evaluateLinks} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 24 }}>
          <Link href="/model/flight-study" className={s.textLink}>
            Flight delay study <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
          <a href="https://github.com/ooo-hq/zils" className={s.textLink}>
            Model &amp; evaluation source on GitHub <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        </div>
      </section>
    </RedesignShell>
  );
}
