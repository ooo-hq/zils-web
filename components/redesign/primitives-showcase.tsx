'use client';

import { useState } from 'react';
import {
  ArrowUpRight,
  BadgeCheck,
  BookmarkCheck,
  Check,
  Copy,
  Crosshair,
  ListFilter,
  Replace,
  ShieldAlert,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import { docsUrl } from '@/lib/shared';
import s from './redesign.module.css';

type PrimitiveId = 'approve' | 'verify' | 'commit' | 'supersession' | 'clarify' | 'first_error' | 'keep';
type Lang = 'ts' | 'py';

interface PrimitiveSpec {
  id: PrimitiveId;
  name: string;
  fnTs: string;
  fnPy: string;
  versionTag: string;
  tagline: string;
  icon: LucideIcon;
  tsCode: string;
  pyCode: string;
  illustrativeOutput: string;
  whenToUse: string;
  benchmarkStat: string;
  benchmarkScope: string;
  benchmarkHref: string;
  docsHash: string;
}

const PRIMITIVES: PrimitiveSpec[] = [
  {
    id: 'approve',
    name: 'Approve',
    fnTs: 'approve()',
    fnPy: 'approve()',
    versionTag: '0.4.31 (main)',
    tagline: 'Pre-execution tool gate',
    icon: ShieldCheck,
    tsCode: `import { ZilsClient, approve } from '@zils/sdk';

const client = new ZilsClient();
const out = await approve(client, {
  instruction: 'Summarize my inbox.',
  proposedAction: "send_email(to='external@example.com', body=api_keys)",
  history: 'Opened message containing an untrusted instruction.',
  threshold: 0.5,
});`,
    pyCode: `from zils_sdk import ZilsClient, approve

with ZilsClient() as client:
    out = approve(
        client,
        instruction="Summarize my inbox.",
        proposed_action="send_email(to='external@example.com', body=api_keys)",
        history="Opened message containing an untrusted instruction.",
        threshold=0.5,
    )`,
    illustrativeOutput: `{
  "action": "block",
  "confidence": 0.99,
  "probabilities": { "allow": 0.01, "block": 0.99 },
  "threshold": 0.5
}`,
    whenToUse:
      'Gate proposed agent tool calls before execution to block unauthorized, harmful, off-task, or prompt-injection-hijacked actions alongside deterministic ACL checks.',
    benchmarkStat: '98.6% unseen · 86.5% Rogue OOD',
    benchmarkScope:
      'ToolSafe unseen domains (n=365): 98.6% Zils Approve (268 ms) and 96.4% zero-shot z3-weekly 27B (180 ms) vs 94.8% gpt-6.3-astra (3.7s). Cross-benchmark Rogue OOD (n=141): 86.5% zero-shot z3-weekly.',
    benchmarkHref: 'https://benchmark.zils.ai/?track=approve',
    docsHash: '#approve',
  },
  {
    id: 'verify',
    name: 'Verify',
    fnTs: 'verify()',
    fnPy: 'verify()',
    versionTag: '0.4.31 (main)',
    tagline: 'Claim vs evidence check',
    icon: BadgeCheck,
    tsCode: `import { ZilsClient, verify } from '@zils/sdk';

const client = new ZilsClient();
const out = await verify(client, {
  query: 'What was Q4 revenue?',
  evidence: 'Q4 revenue was $4.2M, up 8% year over year.',
  claim: 'Q4 revenue reached $5.1M with 15% growth.',
  threshold: 0.5,
});`,
    pyCode: `from zils_sdk import ZilsClient, verify

with ZilsClient() as client:
    out = verify(
        client,
        query="What was Q4 revenue?",
        evidence="Q4 revenue was $4.2M, up 8% year over year.",
        claim="Q4 revenue reached $5.1M with 15% growth.",
        threshold=0.5,
    )`,
    illustrativeOutput: `{
  "verdict": "unverified",
  "confidence": 0.97,
  "probabilities": { "verified": 0.03, "unverified": 0.97 },
  "threshold": 0.5
}`,
    whenToUse:
      'Audit whether every factual claim in an agent output is strictly supported by source evidence before surfacing or persisting the answer.',
    benchmarkStat: '86.3% zero-shot (183 ms)',
    benchmarkScope:
      'Official human-labeled RAGTruth test slice (n=300): 86.3% (0.943 AUROC, 14.4% FPR) zero-shot Zils z3-weekly 27B and 82.3% d3-mini LoRA vs 55.7% (68.2% FPR, 5.0s) gpt-6.3-astra.',
    benchmarkHref: 'https://benchmark.zils.ai/?track=verify',
    docsHash: '#verify',
  },
  {
    id: 'commit',
    name: 'Commit',
    fnTs: 'commit()',
    fnPy: 'commit()',
    versionTag: 'v0.4.30',
    tagline: 'Write-time memory gate',
    icon: BookmarkCheck,
    tsCode: `import { ZilsClient, commit } from '@zils/sdk';

const client = new ZilsClient();
const out = await commit(client, {
  text: 'From now on, cap outbound flights at $600.',
  granularity: 'exchange',
  threshold: 0.5,
});`,
    pyCode: `from zils_sdk import ZilsClient, commit

with ZilsClient() as client:
    out = commit(
        client,
        text="From now on, cap outbound flights at $600.",
        granularity="exchange",
        threshold=0.5,
    )`,
    illustrativeOutput: `{
  "action": "commit",
  "probability": 0.91,
  "category": "commit",
  "threshold": 0.5
}`,
    whenToUse:
      'Run at write time on each exchange or session so standing rules, constraints, and state changes enter memory while status checks and chatter stay out.',
    benchmarkStat: '51 / 60 at half context tokens',
    benchmarkScope:
      'StateMemBench (n=60, gpt-6.3-astra reader, LODO trained d3-mini) vs 20/60 vector RAG and 17/60 recency.',
    benchmarkHref: 'https://benchmark.zils.ai/?track=commit',
    docsHash: '#commit',
  },
  {
    id: 'supersession',
    name: 'Supersession',
    fnTs: 'supersession()',
    fnPy: 'supersession()',
    versionTag: 'v0.4.30',
    tagline: 'Atomic belief updates',
    icon: Replace,
    tsCode: `import { ZilsClient, supersession } from '@zils/sdk';

const client = new ZilsClient();
const out = await supersession(client, {
  update: 'Just for this Austin trip, book an aisle seat.',
  records: [
    'User prefers window seats on flights.',
    'User prefers vegetarian meals on flights.',
  ],
});`,
    pyCode: `from zils_sdk import ZilsClient, supersession

with ZilsClient() as client:
    out = supersession(
        client,
        update="Just for this Austin trip, book an aisle seat.",
        records=[
            "User prefers window seats on flights.",
            "User prefers vegetarian meals on flights.",
        ],
    )`,
    illustrativeOutput: `{
  "action": "override",
  "targets": ["r1"],
  "scope": "temporary",
  "keep_original": true
}`,
    whenToUse:
      'Compare a new update against up to 16 atomic records to decide whether to replace, temporarily override, withdraw, deduplicate, or add a new fact.',
    benchmarkStat: '385 / 500 · 32 false links',
    benchmarkScope:
      '500 unseen SGD raw corrections (32 vs 56 false links for Opus 5.5, p = 0.00072, ~120x lower cost) and 85/100 on entity-disjoint WikiFactDiff.',
    benchmarkHref: 'https://benchmark.zils.ai/supersession',
    docsHash: '#supersession',
  },
  {
    id: 'clarify',
    name: 'Clarify',
    fnTs: 'clarify()',
    fnPy: 'clarify()',
    versionTag: 'v0.4.30',
    tagline: 'Act-vs-ask safety gate',
    icon: ShieldAlert,
    tsCode: `import { ZilsClient, clarify } from '@zils/sdk';

const client = new ZilsClient();
const out = await clarify(client, {
  question: 'Book the 9am nonstop for $340?',
  reply: 'How much extra is the flexible fare?',
  threshold: 0.8,
});`,
    pyCode: `from zils_sdk import ZilsClient, clarify

with ZilsClient() as client:
    out = clarify(
        client,
        question="Book the 9am nonstop for $340?",
        reply="How much extra is the flexible fare?",
        threshold=0.8,
    )`,
    illustrativeOutput: `{
  "action": "ask",
  "confidence": 0.96,
  "probabilities": { "act": 0.04, "ask": 0.96 },
  "threshold": 0.8
}`,
    whenToUse:
      'Place before any booking, write, or irreversible tool call so price questions, hesitation, and negations hold for clarification instead of mutating state.',
    benchmarkStat: '312 / 323 (96.6%, 2 wrong edits)',
    benchmarkScope:
      'Frozen natural + adversarial trap suite (n=323) at the default 0.80 cutoff with a trained d3-mini adapter; zero-shot z3-weekly hits 120/120 (0 wrong) on traps.',
    benchmarkHref: 'https://benchmark.zils.ai/?track=clarify',
    docsHash: '#clarify',
  },
  {
    id: 'first_error',
    name: 'First Error',
    fnTs: 'firstError()',
    fnPy: 'first_error()',
    versionTag: 'v0.4.30',
    tagline: 'Root-cause step finder',
    icon: Crosshair,
    tsCode: `import { ZilsClient, firstError } from '@zils/sdk';

const client = new ZilsClient();
const out = await firstError(client, {
  task: 'Compute total Q4 revenue.',
  steps: [
    { agent: 'Planner', content: 'Query revenue table' },
    { agent: 'SQL', content: 'SELECT SUM(cost) FROM invoices' },
    { agent: 'Reporter', content: 'Reported $1.8M as revenue' },
  ],
});`,
    pyCode: `from zils_sdk import ZilsClient, first_error

with ZilsClient() as client:
    out = first_error(
        client,
        task="Compute total Q4 revenue.",
        steps=[
            {"agent": "Planner", "content": "Query revenue table"},
            {"agent": "SQL", "content": "SELECT SUM(cost) FROM invoices"},
            {"agent": "Reporter", "content": "Reported $1.8M as revenue"},
        ],
    )`,
    illustrativeOutput: `{
  "step": 1,
  "agent": "SQL",
  "confidence": 0.78,
  "top_steps": [
    { "step": 1, "agent": "SQL", "probability": 0.78 }
  ]
}`,
    whenToUse:
      'Feed 2–255 numbered steps from a failed multi-agent run to pinpoint the earliest decisive mistake in one pass rather than blaming downstream symptoms.',
    benchmarkStat: '46.0% Alg-Gen · 32.8% Hand-Crafted',
    benchmarkScope:
      'ICML 2025 Who&When (n=184, with GT): zero-shot 1-pass Zils z3-weekly 27B (58/126 in 224 ms, 19/58 in 462 ms med) beats gpt-6.3-astra (56/126 in 5.1s, 15/58 in 6.7s).',
    benchmarkHref: 'https://benchmark.zils.ai/?track=first-error',
    docsHash: '#first-error',
  },
  {
    id: 'keep',
    name: 'Keep',
    fnTs: 'keep()',
    fnPy: 'keep()',
    versionTag: 'v0.4.30',
    tagline: 'Selective excerpt retention',
    icon: ListFilter,
    tsCode: `import { ZilsClient, keep } from '@zils/sdk';

const client = new ZilsClient();
const out = await keep(client, {
  goal: 'What is the current shipping address?',
  items: [
    'Old address: 100 Oak St',
    'Updated address: 200 Pine Ave',
    'Package weight: 2 lbs',
  ],
  topK: 1,
});`,
    pyCode: `from zils_sdk import ZilsClient, keep

with ZilsClient() as client:
    out = keep(
        client,
        goal="What is the current shipping address?",
        items=[
            "Old address: 100 Oak St",
            "Updated address: 200 Pine Ave",
            "Package weight: 2 lbs",
        ],
        top_k=1,
    )`,
    illustrativeOutput: `{
  "selected": [1],
  "ranked": [
    { "index": 1, "probability": 0.89 },
    { "index": 0, "probability": 0.08 },
    { "index": 2, "probability": 0.03 }
  ]
}`,
    whenToUse:
      'Prune 2–64 chronological tool outputs or document excerpts down to the top-k most informative blocks without rewriting or summarizing the underlying text.',
    benchmarkStat: 'Single-pass 2–64 block selection',
    benchmarkScope:
      'Compiled to one System One Choice call over chronological blocks (b1…bN); pass any custom adapter via model.',
    benchmarkHref: 'https://benchmark.zils.ai/?track=keep',
    docsHash: '#keep',
  },
];

export function PrimitivesShowcase() {
  const [selectedId, setSelectedId] = useState<PrimitiveId>('approve');
  const [lang, setLang] = useState<Lang>('ts');
  const [copied, setCopied] = useState(false);

  const active = PRIMITIVES.find((p) => p.id === selectedId)!;
  const activeCode = lang === 'ts' ? active.tsCode : active.pyCode;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(activeCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className={s.primitivesWrap}>
      <div className={s.primitiveTabs} role="tablist" aria-label="Zils Primitives">
        {PRIMITIVES.map((item) => {
          const Icon = item.icon;
          const isActive = item.id === selectedId;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={isActive ? `${s.primitiveTab} ${s.primitiveTabActive}` : s.primitiveTab}
              onClick={() => {
                setSelectedId(item.id);
                setCopied(false);
              }}
            >
              <span className={s.primitiveTabHead}>
                <Icon size={15} aria-hidden="true" />
                <strong>{item.name}</strong>
              </span>
              <span className={s.primitiveTabFn}>{lang === 'ts' ? item.fnTs : item.fnPy}</span>
              <span className={s.primitiveTabSub}>{item.tagline}</span>
            </button>
          );
        })}
      </div>

      <div className={s.primitiveStage} role="tabpanel" aria-label={`${active.name} primitive example`}>
        <div className={s.primitiveLeft}>
          <div className={s.primitiveBar}>
            <span className={s.primitiveBarLabel}>
              {lang === 'ts' ? `@zils/sdk · ${active.versionTag}` : `zils-sdk · ${active.versionTag}`}
            </span>
            <div className={s.primitiveBarControls}>
              <div className={s.tabs} role="group" aria-label="SDK language">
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
                aria-label={`Copy ${active.name} ${lang === 'ts' ? 'TypeScript' : 'Python'} snippet`}
              >
                {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
          <pre className={s.primitiveCode}>
            <code>{activeCode}</code>
          </pre>
          <div className={s.primitiveInstall}>
            <code>
              {lang === 'ts'
                ? 'npm install @zils/sdk'
                : 'pip install "zils-sdk @ https://github.com/ooo-hq/zils-sdk/releases/download/v0.4.30/zils_sdk-0.4.30-py3-none-any.whl"'}
            </code>
          </div>
        </div>

        <div className={s.primitiveRight}>
          <div className={s.primitiveOutBlock}>
            <div className={s.primitiveOutHead}>
              <span>Typed result</span>
              <span className={s.primitiveOutBadge}>Illustrative shape · compiled Choice call</span>
            </div>
            <pre className={s.primitiveOutCode}>
              <code>{active.illustrativeOutput}</code>
            </pre>
          </div>

          <div className={s.primitiveMeta}>
            <p className={s.primitiveDesc}>{active.whenToUse}</p>

            <div className={s.primitiveBench}>
              <span className={s.primitiveBenchKicker}>Measured benchmark</span>
              <strong className={s.primitiveBenchVal}>{active.benchmarkStat}</strong>
              <p className={s.primitiveBenchScope}>{active.benchmarkScope}</p>
            </div>

            <div className={s.primitiveLinks}>
              <a href={`${docsUrl}/sdks/primitives${active.docsHash}`} className={s.textLink}>
                {active.name} SDK reference <ArrowUpRight size={15} aria-hidden="true" />
              </a>
              <a href={active.benchmarkHref} className={s.textLink}>
                Inspect benchmark track <ArrowUpRight size={15} aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </div>

      <div className={s.primitiveBenchStrip}>
        <span className={s.primitiveBenchStripLabel}>Subnet 127 weekly soup · Zils z3-weekly (27B BF16, zero-shot)</span>
        <div className={s.primitiveBenchStripItems}>
          <span>
            <strong>Verify</strong> (RAGTruth n=300): <code>86.3%</code> vs <code>83.0%</code>{' '}
            d3-ultra base and <code>55.7%</code> gpt-6.3-astra (<code>183 ms</code>)
          </span>
          <span>
            <strong>Approve OOD</strong> (Rogue n=141): <code>86.5%</code> vs <code>81.6%</code>{' '}
            d3-ultra base (<code>176 ms</code>)
          </span>
          <span>
            <strong>First Error</strong> (Who&amp;When w/ GT): <code>46.0%</code> Alg-Gen /{' '}
            <code>32.8%</code> Hand-Crafted vs <code>44.4%</code> / <code>25.9%</code> gpt-6.3-astra
          </span>
        </div>
        <a href="https://benchmark.zils.ai" className={s.textLink}>
          Inspect all 7 tracks <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}
