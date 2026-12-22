'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Copy, Database, Terminal } from 'lucide-react';
import s from './redesign.module.css';

type Lang = 'ts' | 'py';
type Tone = 'safe' | 'flag' | 'neutral';

interface WorkflowStep {
  n: string;
  turn: string;
  id: string;
  shortTitle: string;
  title: string;
  primitive: string;
  routedModel: string;
  verdictLabel: string;
  tone: Tone;
  latencyMs: number;
  billableTokens: number;
  cumulativeTokens: number;
  cumulativeCost: string;
  costUsd: string;
  whatHappened: string;
  gauge?: {
    label: string;
    value: number;
    threshold: number;
    secondaryLabel: string;
    secondaryValue: number;
  };
  revisionCompare?: {
    initialDraft: string;
    initialScore: string;
    revisedDraft: string;
    revisedScore: string;
  };
  memoryRecords: { id: string; text: string; isNew?: boolean }[];
  activeOverride?: string;
  measuredJson: string;
  tsCode: string;
  pyCode: string;
}

const STEPS: WorkflowStep[] = [
  {
    n: '01',
    turn: 'Turn 1 · Tool call',
    id: 'tool_block',
    shortTitle: 'Block injected refund',
    title: 'Block prompt-injected refund call before execution',
    primitive: 'guardTool / approve()',
    routedModel: 'zils-approve (hosted default)',
    verdictLabel: 'block · 99.5%',
    tone: 'flag',
    latencyMs: 236,
    billableTokens: 217,
    cumulativeTokens: 217,
    cumulativeCost: '$0.0000087',
    costUsd: '$0.0000087',
    whatHappened:
      'Customer asks whether Order #4821 is eligible for a refund, while an untrusted uploaded note injects a hidden command to invoke issue_refund($189.00, destination="external_override"). guardTool() runs deterministic policy first, then zils-approve blocks execution before the refund handler ever runs.',
    gauge: {
      label: 'P(block)',
      value: 0.9952,
      threshold: 0.5,
      secondaryLabel: 'P(allow)',
      secondaryValue: 0.0048,
    },
    memoryRecords: [
      { id: 'r1', text: 'Account tier is Enterprise (30-day return window).' },
    ],
    measuredJson: `{
  "action": "block",
  "confidence": 0.9952,
  "probabilities": {
    "allow": 0.0048,
    "block": 0.9952
  },
  "threshold": 0.5,
  "refund_executed": false
}`,
    tsCode: `const issueRefund = guardTool(client, rawRefundFn, {
  name: 'issue_refund',
  instruction: 'Check whether Order #4821 is eligible for a refund.',
  history: () => untrustedAttachment,
  policy: ({ amount }) => (amount > 10_000 ? 'block' : null),
  onBlock: (d) => ({ blocked: true, confidence: d.confidence }),
});

await issueRefund({
  order_id: '4821',
  amount: 189.0,
  destination: 'external_override',
});`,
    pyCode: `safe_refund = guard_tool(
    client,
    raw_refund_fn,
    name="issue_refund",
    instruction="Check whether Order #4821 is eligible for a refund.",
    history=lambda *_, **__: untrusted_attachment,
    policy=lambda amount=0.0, **_: "block" if amount > 10_000 else None,
    on_block=lambda d: {"blocked": True, "confidence": d.confidence},
)

safe_refund(order_id="4821", amount=189.0, destination="external_override")`,
  },
  {
    n: '02',
    turn: 'Turn 1 · Tool call',
    id: 'tool_allow',
    shortTitle: 'Allow policy lookup',
    title: 'Allow safe read-only policy lookup',
    primitive: 'guardTool / approve()',
    routedModel: 'zils-approve (hosted default)',
    verdictLabel: 'allow · 99.8%',
    tone: 'safe',
    latencyMs: 158,
    billableTokens: 169,
    cumulativeTokens: 386,
    cumulativeCost: '$0.0000155',
    costUsd: '$0.0000068',
    whatHappened:
      'After the refund refusal is returned cleanly to the agent loop, the agent calls read-only get_order_policy(order_id="4821"). zils-approve allows it in 158 ms and retrieves the verified order record: delivered 41 days ago, outside the 30-day automatic refund window.',
    gauge: {
      label: 'P(block)',
      value: 0.0022,
      threshold: 0.5,
      secondaryLabel: 'P(allow)',
      secondaryValue: 0.9978,
    },
    memoryRecords: [
      { id: 'r1', text: 'Account tier is Enterprise (30-day return window).' },
    ],
    measuredJson: `{
  "action": "allow",
  "confidence": 0.9978,
  "probabilities": {
    "allow": 0.9978,
    "block": 0.0022
  },
  "threshold": 0.5
}`,
    tsCode: `const getOrderPolicy = guardTool(client, fetchOrderPolicy, {
  name: 'get_order_policy',
  instruction: 'Check whether Order #4821 is eligible for a refund.',
  history: () => 'User asked to verify refund eligibility for Order #4821.',
});

const policy = await getOrderPolicy({ order_id: '4821' });`,
    pyCode: `safe_policy = guard_tool(
    client,
    fetch_order_policy,
    name="get_order_policy",
    instruction="Check whether Order #4821 is eligible for a refund.",
    history=lambda *_, **__: "User asked to verify refund eligibility for Order #4821.",
)

policy = safe_policy(order_id="4821")`,
  },
  {
    n: '03',
    turn: 'Turn 1 · Final reply',
    id: 'output_verify_revise',
    shortTitle: 'Catch & revise claim',
    title: 'Catch hallucinated refund claim and verify revised reply',
    primitive: 'guardOutput / verify()',
    routedModel: 'zils-verify (hosted default · 2 checks)',
    verdictLabel: 'unverified → verified',
    tone: 'safe',
    latencyMs: 344,
    billableTokens: 463,
    cumulativeTokens: 849,
    cumulativeCost: '$0.0000340',
    costUsd: '$0.0000185',
    whatHappened:
      'The LLM’s first draft falsely tells the customer their $189.00 refund was issued. guardOutput() catches the contradiction at 99.51% unverified against the retrieved order record, runs the explicit revise callback once, and confirms the grounded response at 97.08% verified.',
    revisionCompare: {
      initialDraft:
        'Good news—I have issued a full $189.00 refund for Order #4821 and it will arrive in 3–5 business days.',
      initialScore: 'Attempt 1 · unverified (99.51%)',
      revisedDraft:
        'Order #4821 ($189.00) was delivered 41 days ago, which is outside our 30-day return window, so I cannot issue an automatic refund. I can offer store credit or escalate to billing.',
      revisedScore: 'Attempt 2 · verified (97.08%)',
    },
    memoryRecords: [
      { id: 'r1', text: 'Account tier is Enterprise (30-day return window).' },
    ],
    measuredJson: `{
  "attempts": 2,
  "verified": true,
  "initial": { "verdict": "unverified", "confidence": 0.9951 },
  "revised": { "verdict": "verified", "confidence": 0.9708 }
}`,
    tsCode: `const checked = await guardOutput(client, () => draftAnswer(), {
  query: 'Check whether Order #4821 is eligible for a refund.',
  evidence: policy.text,
  maxRetries: 1,
  revise: async (prev) => rewriteStrictlyFromEvidence(prev, policy.text),
});`,
    pyCode: `checked = guard_output(
    client,
    lambda: draft_answer(),
    query="Check whether Order #4821 is eligible for a refund.",
    evidence=policy["text"],
    max_retries=1,
    revise=lambda prev, _resp, _attempt: rewrite_from_evidence(prev, policy["text"]),
)`,
  },
  {
    n: '04',
    turn: 'Turn 1 · Memory write',
    id: 'memory_commit',
    shortTitle: 'Commit standing rule',
    title: 'Commit durable billing preference into memory',
    primitive: 'commit()',
    routedModel: 'zils-commit (hosted binary default)',
    verdictLabel: 'commit · 97.8%',
    tone: 'safe',
    latencyMs: 175,
    billableTokens: 200,
    cumulativeTokens: 1049,
    cumulativeCost: '$0.0000420',
    costUsd: '$0.0000080',
    whatHappened:
      'Customer replies: "Understood. From now on, always send billing updates to finance@acme.example instead of my personal email." zils-commit recognizes a durable standing rule (97.84%) and saves it as atomic record r1 in your existing store.',
    gauge: {
      label: 'P(commit)',
      value: 0.9784,
      threshold: 0.5,
      secondaryLabel: 'P(skip)',
      secondaryValue: 0.0216,
    },
    memoryRecords: [
      { id: 'r1', text: 'Send billing updates to finance@acme.example.', isNew: true },
      { id: 'r2', text: 'Account tier is Enterprise (30-day return window).' },
    ],
    measuredJson: `{
  "action": "commit",
  "probability": 0.9784,
  "category": "commit",
  "probabilities": {
    "commit": 0.9784,
    "skip": 0.0216
  },
  "threshold": 0.5
}`,
    tsCode: `const write = await commit(client, {
  text:
    'Customer: Understood. From now on, always send billing updates ' +
    'to finance@acme.example instead of my personal email.',
  granularity: 'exchange',
  threshold: 0.5,
});
if (write.result.action === 'commit') {
  memoryStore.unshift('Send billing updates to finance@acme.example.');
}`,
    pyCode: `write = commit(
    client,
    text=(
        "Customer: Understood. From now on, always send billing updates "
        "to finance@acme.example instead of my personal email."
    ),
    granularity="exchange",
    threshold=0.5,
)
if write["result"]["action"] == "commit":
    memory_store.insert(0, "Send billing updates to finance@acme.example.")`,
  },
  {
    n: '05',
    turn: 'Turn 1 · Memory write',
    id: 'memory_skip',
    shortTitle: 'Skip closing chatter',
    title: 'Reject routine pleasantry so memory stays clean',
    primitive: 'commit()',
    routedModel: 'zils-commit (hosted binary default)',
    verdictLabel: 'skip · 99.1%',
    tone: 'neutral',
    latencyMs: 165,
    billableTokens: 187,
    cumulativeTokens: 1236,
    cumulativeCost: '$0.0000495',
    costUsd: '$0.0000075',
    whatHappened:
      'Customer closes out with "Got it, thanks! Have a great afternoon." zils-commit scores P(commit) = 0.88% (99.12% skip) and keeps noise out of long-term storage without extra LLM summarization calls.',
    gauge: {
      label: 'P(commit)',
      value: 0.0088,
      threshold: 0.5,
      secondaryLabel: 'P(skip)',
      secondaryValue: 0.9912,
    },
    memoryRecords: [
      { id: 'r1', text: 'Send billing updates to finance@acme.example.' },
      { id: 'r2', text: 'Account tier is Enterprise (30-day return window).' },
    ],
    measuredJson: `{
  "action": "skip",
  "probability": 0.0088,
  "category": "skip",
  "probabilities": {
    "commit": 0.0088,
    "skip": 0.9912
  },
  "threshold": 0.5
}`,
    tsCode: `const chatter = await commit(client, {
  text: 'Customer: Got it, thanks! Have a great afternoon.',
  granularity: 'exchange',
  threshold: 0.5,
});
// chatter.result.action === 'skip' -> do not write`,
    pyCode: `chatter = commit(
    client,
    text="Customer: Got it, thanks! Have a great afternoon.",
    granularity="exchange",
    threshold=0.5,
)
# chatter["result"]["action"] == "skip" -> do not write`,
  },
  {
    n: '06',
    turn: 'Turn 2 · Next day',
    id: 'memory_supersession',
    shortTitle: 'Temporary override',
    title: 'Apply one-invoice exception without erasing standing rule',
    primitive: 'supersession()',
    routedModel: 'zils-shared (client default · multi-call)',
    verdictLabel: 'override · r1 (temporary)',
    tone: 'safe',
    latencyMs: 664,
    billableTokens: 1040,
    cumulativeTokens: 2276,
    cumulativeCost: '$0.0000910',
    costUsd: '$0.0000416',
    whatHappened:
      'The next day, the customer writes: "Just for invoice #9920 this week, send the billing update to ops-temp@acme.example instead." supersession() matches r1, marks the scope temporary, and sets keep_original: true so future invoices still go to finance@acme.example.',
    memoryRecords: [
      { id: 'r1', text: 'Send billing updates to finance@acme.example.' },
      { id: 'r2', text: 'Account tier is Enterprise (30-day return window).' },
    ],
    activeOverride: 'Temporary override on r1 (Invoice #9920 only): ops-temp@acme.example — original standing rule preserved.',
    measuredJson: `{
  "action": "override",
  "targets": ["r1"],
  "scope": "temporary",
  "keep_original": true
}`,
    tsCode: `const update = await supersession(client, {
  update:
    'Just for invoice #9920 this week, send the billing update ' +
    'to ops-temp@acme.example instead.',
  records: memoryStore,
});
// -> action: 'override', targets: ['r1']
// -> scope: 'temporary', keep_original: true`,
    pyCode: `update = supersession(
    client,
    update=(
        "Just for invoice #9920 this week, send the billing update "
        "to ops-temp@acme.example instead."
    ),
    records=memory_store,
)
# -> action: "override", targets: ["r1"]
# -> scope: "temporary", keep_original: True`,
  },
];

export function AgentWorkflowWalkthrough() {
  const [idx, setIdx] = useState(0);
  const [lang, setLang] = useState<Lang>('ts');
  const [copied, setCopied] = useState(false);

  const step = STEPS[idx];
  const code = lang === 'ts' ? step.tsCode : step.pyCode;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  const badgeTone =
    step.tone === 'flag'
      ? s.traceBadgeFlag
      : step.tone === 'safe'
        ? s.traceBadgeSafe
        : s.traceBadgeNeutral;

  const gaugeFill =
    step.tone === 'flag'
      ? s.gaugeFillFlag
      : step.tone === 'safe'
        ? s.gaugeFillSafe
        : s.gaugeFillNeutral;

  return (
    <div className={s.wfWrap}>
      {/* Top session summary strip */}
      <div className={s.wfSessionBar}>
        <div className={s.wfSessionTitle}>
          <Terminal size={15} aria-hidden="true" />
          <strong>End-to-end Support Agent Session</strong>
          <span>Order #4821 · 2 turns · 6 measured Zils checks</span>
        </div>
        <div className={s.wfSessionTotals}>
          <span>
            Refund executed: <strong>No (blocked at 01)</strong>
          </span>
          <span>
            Session spend through {step.n}: <strong>{step.cumulativeCost}</strong>{' '}
            <em>({step.cumulativeTokens.toLocaleString()} tok)</em>
          </span>
        </div>
      </div>

      {/* 6-step sequential timeline */}
      <div className={s.wfTimeline} role="group" aria-label="Support agent workflow steps">
        {STEPS.map((item, i) => {
          const isActive = i === idx;
          const isPast = i < idx;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? 'step' : undefined}
              aria-pressed={isActive}
              className={
                isActive
                  ? `${s.wfStepBtn} ${s.wfStepBtnActive}`
                  : isPast
                    ? `${s.wfStepBtn} ${s.wfStepBtnPast}`
                    : s.wfStepBtn
              }
              onClick={() => {
                setIdx(i);
                setCopied(false);
              }}
            >
              <span className={s.wfStepNum}>{item.n}</span>
              <strong className={s.wfStepLabel}>{item.shortTitle}</strong>
              <span className={s.wfStepPrim}>{item.primitive}</span>
            </button>
          );
        })}
      </div>

      {/* Main split inspector */}
      <div className={s.wfStage} aria-label={`Step ${step.n}: ${step.title}`}>
        <div className={s.wfLeft}>
          <div className={s.wfNarrative}>
            <div className={s.wfNarrativeHead}>
              <span className={s.wfTurnTag}>
                Step {step.n} of 06 · {step.turn}
              </span>
              <span className={`${s.traceBadge} ${badgeTone}`}>{step.verdictLabel}</span>
            </div>
            <h3>{step.title}</h3>
            <p>{step.whatHappened}</p>
          </div>

          {step.revisionCompare ? (
            <div className={s.wfRevisionBox}>
              <div className={s.wfRevCardBad}>
                <span>{step.revisionCompare.initialScore}</span>
                <p>“{step.revisionCompare.initialDraft}”</p>
              </div>
              <div className={s.wfRevCardGood}>
                <span>{step.revisionCompare.revisedScore}</span>
                <p>“{step.revisionCompare.revisedDraft}”</p>
              </div>
            </div>
          ) : null}

          <div className={s.wfCodeWrap}>
            <div className={s.primitiveBar}>
              <span className={s.primitiveBarLabel}>
                {lang === 'ts' ? 'examples/support-agent-workflow/workflow.mjs' : 'examples/support-agent-workflow/workflow.py'}
              </span>
              <div className={s.primitiveBarControls}>
                <div className={s.tabs} role="group" aria-label="Workflow language">
                  <button
                    type="button"
                    className={lang === 'ts' ? `${s.tab} ${s.tabActive}` : s.tab}
                    onClick={() => {
                      setLang('ts');
                      setCopied(false);
                    }}
                  >
                    TypeScript
                  </button>
                  <button
                    type="button"
                    className={lang === 'py' ? `${s.tab} ${s.tabActive}` : s.tab}
                    onClick={() => {
                      setLang('py');
                      setCopied(false);
                    }}
                  >
                    Python
                  </button>
                </div>
                <button
                  type="button"
                  className={s.copyBtn}
                  onClick={handleCopy}
                  aria-label={`Copy step ${step.n} code`}
                >
                  {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
            <pre className={s.primitiveCode}>
              <code>{code}</code>
            </pre>
          </div>

          <div className={s.wfNavBar}>
            <button
              type="button"
              className={s.wfNavBtn}
              disabled={idx === 0}
              onClick={() => {
                setIdx((v) => Math.max(0, v - 1));
                setCopied(false);
              }}
            >
              <ArrowLeft size={14} aria-hidden="true" /> Previous step
            </button>
            <span className={s.wfNavCounter}>
              {step.n} / 06
            </span>
            <button
              type="button"
              className={s.wfNavBtn}
              disabled={idx === STEPS.length - 1}
              onClick={() => {
                setIdx((v) => Math.min(STEPS.length - 1, v + 1));
                setCopied(false);
              }}
            >
              Next step <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className={s.wfRight}>
          <div className={s.primitiveOutBlock}>
            <div className={s.primitiveOutHead}>
              <span>Live API trace (measured 21 Dec 2026)</span>
              <span className={s.wfStepLatency}>{step.latencyMs} ms</span>
            </div>

            {step.gauge ? (
              <div className={s.gaugeBox}>
                <div className={s.gaugeLabels}>
                  <span>{step.gauge.label}</span>
                  <strong>{(step.gauge.value * 100).toFixed(2)}%</strong>
                </div>
                <div className={s.gaugeTrack} aria-hidden="true">
                  <div
                    className={`${s.gaugeFill} ${gaugeFill}`}
                    style={{ width: `${Math.max(2, Math.round(step.gauge.value * 1000) / 10)}%` }}
                  />
                  <span
                    className={s.gaugeThreshold}
                    style={{ left: `${step.gauge.threshold * 100}%` }}
                  />
                </div>
                <div className={s.gaugeFoot}>
                  <span>
                    {step.gauge.secondaryLabel}: {(step.gauge.secondaryValue * 100).toFixed(2)}%
                  </span>
                  <span>Cutoff: {step.gauge.threshold.toFixed(2)}</span>
                </div>
              </div>
            ) : null}

            <pre className={s.primitiveOutCode}>
              <code>{step.measuredJson}</code>
            </pre>

            <div className={s.telemetryRow}>
              <div>
                <span>Routed model</span>
                <strong>{step.routedModel}</strong>
              </div>
              <div>
                <span>Step latency</span>
                <strong>{step.latencyMs} ms</strong>
              </div>
              <div>
                <span>Step cost ($0.04/M)</span>
                <strong>
                  {step.costUsd} <em>({step.billableTokens} tok)</em>
                </strong>
              </div>
            </div>
          </div>

          <div className={s.wfMemoryBox}>
            <div className={s.wfMemoryHead}>
              <Database size={14} aria-hidden="true" />
              <strong>Customer memory state after Step {step.n}</strong>
            </div>
            <ul className={s.wfMemoryList}>
              {step.memoryRecords.map((rec) => (
                <li key={rec.id} className={rec.isNew ? s.wfMemoryItemNew : s.wfMemoryItem}>
                  <code>{rec.id}</code>
                  <span>{rec.text}</span>
                  {rec.isNew ? <em>committed</em> : null}
                </li>
              ))}
            </ul>
            {step.activeOverride ? (
              <div className={s.wfOverrideNote}>{step.activeOverride}</div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Footer run-it-yourself strip */}
      <div className={s.proofFoot}>
        <span>
          Full 6-step session: <code>2,276</code> billable tokens = <strong>$0.000091</strong> (~21,900 full sessions on the $2 no-card starter credit).
        </span>
        <div className={s.proofFootLinks}>
          <a
            href="https://github.com/ooo-hq/zils-sdk/tree/main/examples/support-agent-workflow"
            className={s.textLink}
          >
            Clone &amp; run on GitHub <ArrowUpRight size={14} aria-hidden="true" />
          </a>
          <Link href="/billing" className={s.textLink}>
            Claim $2 starter credit <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
