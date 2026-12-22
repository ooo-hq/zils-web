import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { z } from 'zod';
import recordedExamples from '@/data/decision-examples.json';
import { RedesignShell } from '@/components/redesign/shell';
import { AgentWorkflowWalkthrough } from '@/components/redesign/agent-workflow-walkthrough';
import { ExamplesInspector } from '@/components/redesign/examples-inspector';
import { HandoffLedger } from '@/components/redesign/handoff-ledger';
import s from '@/components/redesign/redesign.module.css';

export const metadata: Metadata = {
  title: 'Zils Examples — Production Decision Use Cases',
  description:
    'Inspect how Zils handles support routing, community policy review, agent claim QA, and product matching—plus our measured 500-call Banking77 replay.',
  alternates: { canonical: 'https://zils.ai/examples' },
};

const verdict = z.enum(['pass', 'fail']);
const replyIntent = z.enum(['meeting_acceptance', 'pricing_question', 'referral', 'not_now', 'opt_out', 'wrong_person', 'negative']);
const board = z.string().regex(/^[KQRBNPkqrbnp.]{64}$/);
const square = z.string().regex(/^[a-h][1-8]$/);
const move = z.object({
  uci: z.string().regex(/^[a-h][1-8][a-h][1-8]$/),
  label: z.string().min(1),
  fromSquare: square,
  toSquare: square,
  board,
  mate: z.boolean(),
}).refine((row) => row.uci === row.fromSquare + row.toSquare);
const position = z.object({
  id: z.string(),
  title: z.string(),
  side: z.enum(['white', 'black']),
  board,
  moves: z.array(move).min(2),
  zils: z.string(),
  jev: z.string(),
  before: z.string(),
}).refine(
  (row) =>
    row.moves.some((m) => m.uci === row.zils && m.mate) &&
    row.moves.some((m) => m.uci === row.jev && !m.mate) &&
    row.moves.some((m) => m.uci === row.before) &&
    new Set(row.moves.map((m) => m.uci)).size === row.moves.length,
);
const exampleData = z.object({
  examples: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      brand: z.string(),
      tag: z.string(),
      summary: z.string(),
      analysis: z.string(),
      brief: z.string(),
      content: z.string(),
      productionReasoning: z.string(),
      decisions: z.object({ production: verdict, base: verdict, zils: verdict, jev: verdict }),
    }),
  ).min(1),
  scores: z.array(
    z.object({
      name: z.string(),
      note: z.string(),
      matches: z.number().int().nonnegative(),
      total: z.number().int().positive(),
    }).refine((row) => row.matches <= row.total),
  ).min(1),
  replies: z.array(
    z.object({
      id: z.string(),
      content: z.string(),
      previous: z.string().nullable(),
      intent: replyIntent,
      expected: replyIntent,
      jev: replyIntent,
      before: z.string(),
    }).refine((row) => row.intent === row.expected),
  ).min(1),
  chess: z.object({
    examples: z.array(position).min(1),
    scores: z.object({
      trained: z.number().int().nonnegative(),
      shared: z.number().int().nonnegative(),
      jev: z.number().int().nonnegative(),
    }),
    total: z.number().int().positive(),
  }).refine((row) => Object.values(row.scores).every((score) => score <= row.total)),
});

export default function ExamplesPage() {
  const data = exampleData.parse(recordedExamples);

  return (
    <RedesignShell current="examples">
      <section className={s.subHero}>
        <div>
          <h1>Decisions your product already makes.</h1>
          <p className={s.subMeta}>Live 6-step agent workflow · 4 B2B decision shapes · 500-message replay</p>
        </div>
        <p className={s.subHeroLead}>
          Walk through a real multi-turn support agent using Zils Primitives end to end, then inspect recurring B2B classification, policy, and handoff examples.
        </p>
      </section>

      <section id="agent-workflow" aria-labelledby="agent-workflow-heading" style={{ paddingBottom: 64 }}>
        <div className={s.sectionIntro}>
          <h2 id="agent-workflow-heading">One support agent session, six calibrated checks ($0.000091 total).</h2>
          <p>
            Step through a real live trace captured with <code>@zils/sdk v0.4.33</code>: blocking an injected refund tool call, verifying and revising a hallucinated reply, filtering durable rules into memory, and applying a one-invoice override without erasing standing preferences.
          </p>
        </div>
        <AgentWorkflowWalkthrough />
      </section>

      <section className={s.sectionMajor} aria-label="Interactive decision examples" style={{ paddingBottom: 64 }}>
        <div className={s.sectionIntro}>
          <h2>Four recurring B2B decision shapes.</h2>
          <p>
            Illustrative payloads showing the typed question, calibrated probability output, and where real feedback labels come from.
          </p>
        </div>
        <ExamplesInspector />
      </section>

      <section className={s.sectionMajor} aria-labelledby="ledger-heading">
        <HandoffLedger />
      </section>

      <section className={s.sectionMajor} aria-labelledby="archive-heading">
        <div className={s.sectionIntro}>
          <h2 id="archive-heading">Recorded Zils vs. comparator studies.</h2>
          <p>
            Bundled results from earlier recorded decision studies ({data.examples.length} creator reviews, {data.replies.length} sales reply classifications, and {data.chess.total} mate-in-one chess positions).
          </p>
        </div>
        <div className={s.dataTableWrap}>
          <table className={s.dataTable}>
            <thead>
              <tr>
                <th>Model</th>
                <th>Recorded matches</th>
                <th>Scope &amp; notes</th>
              </tr>
            </thead>
            <tbody>
              {data.scores.map((row) => (
                <tr key={row.name}>
                  <td><strong>{row.name}</strong></td>
                  <td><code>{row.matches} / {row.total}</code></td>
                  <td>{row.note}</td>
                </tr>
              ))}
              <tr>
                <td><strong>Chess mate-in-one (trained Zils / shared / JEV)</strong></td>
                <td><code>{data.chess.scores.trained} / {data.chess.scores.shared} / {data.chess.scores.jev} of {data.chess.total}</code></td>
                <td>Held-out mate-in-one positions from the October 2026 chess study.</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className={s.heroActions} style={{ marginTop: 32 }}>
          <Link href="/contact" className={s.btnPrimary}>
            Replay one of your own decisions
          </Link>
          <a href="https://benchmark.zils.ai" className={s.btnSecondary}>
            Browse benchmark.zils.ai <ArrowUpRight size={15} aria-hidden="true" style={{ marginLeft: 6 }} />
          </a>
        </div>
      </section>
    </RedesignShell>
  );
}
