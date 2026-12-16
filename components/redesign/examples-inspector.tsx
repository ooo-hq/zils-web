'use client';

import { useState } from 'react';
import s from './redesign.module.css';

interface UseCase {
  id: string;
  title: string;
  kind: 'choice' | 'noul' | 'score';
  kindLabel: string;
  question: string;
  inputState: string;
  probabilities: { label: string; pct: number; top?: boolean }[];
  actionRule: string;
  feedbackSource: string;
  stayPutWhen: string;
}

const CASES: UseCase[] = [
  {
    id: 'routing',
    title: 'Support ticket routing',
    kind: 'choice',
    kindLabel: 'choice · multi-tenant queues',
    question: 'Which support team should own this ticket first?',
    inputState: `Customer: Acme Corp (Enterprise)\nSubject: Invoice PDF returns 500 on billing portal\nBody: "Every time our finance team clicks Download Receipt for November, the page crashes."`,
    probabilities: [
      { label: 'billing_ops', pct: 84, top: true },
      { label: 'web_engineering', pct: 13 },
      { label: 'account_mgmt', pct: 2 },
      { label: 'general_support', pct: 1 },
    ],
    actionRule: 'Route automatically above 0.95 confidence; below 0.95 hold in triage or pass to current LLM.',
    feedbackSource: 'Avoidable agent reassignments logged in Zendesk or Intercom ticket audit events.',
    stayPutWhen: 'Routing is already handled cleanly by form dropdowns or deterministic rules.',
  },
  {
    id: 'policy',
    title: 'Community policy review',
    kind: 'noul',
    kindLabel: 'noul · yes / no probability',
    question: 'Does this post contain unsolicited commercial self-promotion under this community’s rules?',
    inputState: `Forum: Self-Hosted DevTools\nAuthor tenure: 2 days · 1 post\nPost: "Great thread! We built FastDeployPro—DM me for 40% off our managed hosting plan."`,
    probabilities: [
      { label: 'yes (violates)', pct: 96, top: true },
      { label: 'no (allowed)', pct: 4 },
    ],
    actionRule: 'Auto-hold posts above 0.94; send 0.55–0.94 into moderator review queue.',
    feedbackSource: 'Confirmed flags, rejected flags, and moderator appeal outcomes (e.g., Discourse reviewables).',
    stayPutWhen: 'Rules change weekly or post volume is low enough for manual moderation.',
  },
  {
    id: 'agent-qa',
    title: 'Agent action & claim QA',
    kind: 'noul',
    kindLabel: 'noul · trace verification',
    question: 'Did the support agent tell the customer an action succeeded when tool logs show it failed or never ran?',
    inputState: `Tool call: refund_order(id="ord_991") -> { status: "error", code: "window_expired" }\nAgent reply: "All set! I have processed your full refund and you will see it in 3–5 days."`,
    probabilities: [
      { label: 'yes (contradicted)', pct: 98, top: true },
      { label: 'no (supported)', pct: 2 },
    ],
    actionRule: 'Rank completed conversations for QA review inside Langfuse or LangSmith alongside tool output.',
    feedbackSource: 'QA reviewer grades and confirmed incident escalations.',
    stayPutWhen: 'Deterministic schema checks on tool responses already catch every failure.',
  },
  {
    id: 'matching',
    title: 'Catalog & search match',
    kind: 'score',
    kindLabel: 'score · 1–5 relevance scale',
    question: 'How closely does the candidate product match the exact sellable item in the query?',
    inputState: `Query item: "Acme Filter Pack — 6-Count HEPA Replacement (Model AF-6)"\nCandidate:  "Acme Filter Pack — 2-Count Standard Replacement (Model AF-2)"`,
    probabilities: [
      { label: '1 · unrelated', pct: 4 },
      { label: '2 · wrong pack/spec', pct: 79, top: true },
      { label: '3 · substitute', pct: 15 },
      { label: '4 · near match', pct: 2 },
      { label: '5 · exact item', pct: 0 },
    ],
    actionRule: 'Block automated repricing on scores below 4.5; route borderline pairs to pricing analysts.',
    feedbackSource: 'Analyst match approvals and rejections on newly discovered product pairs.',
    stayPutWhen: 'Stable UPC/SKU IDs and unit-count rules already resolve almost every pair.',
  },
];

export function ExamplesInspector() {
  const [activeId, setActiveId] = useState<string>('routing');
  const active = CASES.find((c) => c.id === activeId)!;

  return (
    <div>
      <div className={s.exampleTabs} role="tablist" aria-label="Decision use cases">
        {CASES.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={activeId === item.id}
            className={activeId === item.id ? `${s.exampleTab} ${s.exampleTabActive}` : s.exampleTab}
            onClick={() => setActiveId(item.id)}
          >
            <strong>{item.title}</strong>
            <span>{item.kindLabel}</span>
          </button>
        ))}
      </div>

      <div className={s.exampleStage} role="tabpanel">
        <div className={s.exampleLeft}>
          <div className={s.exampleKicker}>
            <span className={s.exampleTag}>{active.kind}</span>
            <span>Illustrative request payload</span>
          </div>
          <p className={s.benchScope}>Question: {active.question}</p>
          <div className={s.inputCard}>{active.inputState}</div>
          <div className={s.exampleNotes}>
            <div>
              <strong>Action rule:</strong> {active.actionRule}
            </div>
            <div>
              <strong>Where labels come from:</strong> {active.feedbackSource}
            </div>
            <div>
              <strong>Skip training when:</strong> {active.stayPutWhen}
            </div>
          </div>
        </div>

        <div className={s.exampleRight}>
          <div className={s.exampleKicker}>
            <span>Calibrated probability output</span>
            <span>Single forward pass</span>
          </div>
          <div className={s.probList}>
            {active.probabilities.map((p) => (
              <div key={p.label} className={s.probRow}>
                <span>{p.label}</span>
                <div className={s.probTrack}>
                  <div
                    className={p.top ? `${s.probFill} ${s.probFillTop}` : s.probFill}
                    style={{ width: `${p.pct}%` }}
                  />
                </div>
                <span className={s.probVal}>{(p.pct / 100).toFixed(2)}</span>
              </div>
            ))}
          </div>
          <div className={s.inputCard}>
            {JSON.stringify(
              {
                model: `private-${active.id}-v1`,
                primitive: active.kind,
                top: active.probabilities.find((p) => p.top)?.label,
                confidence: Number(((active.probabilities.find((p) => p.top)?.pct ?? 0) / 100).toFixed(2)),
              },
              null,
              2,
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
