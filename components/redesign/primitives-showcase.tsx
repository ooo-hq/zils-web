'use client';

import { useState } from 'react';
import {
  ArrowUpRight,
  BookmarkCheck,
  Check,
  Copy,
  Crosshair,
  ListFilter,
  Replace,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-react';
import { docsUrl } from '@/lib/shared';
import s from './redesign.module.css';

type PrimitiveId = 'commit' | 'supersession' | 'clarify' | 'first_error' | 'keep';
type Lang = 'ts' | 'py';

interface PrimitiveSpec {
  id: PrimitiveId;
  name: string;
  fnTs: string;
  fnPy: string;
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
    id: 'commit',
    name: 'Commit',
    fnTs: 'commit()',
    fnPy: 'commit()',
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
    benchmarkHref: 'https://benchmark.zils.ai',
    docsHash: '#commit',
  },
  {
    id: 'supersession',
    name: 'Supersession',
    fnTs: 'supersession()',
    fnPy: 'supersession()',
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
    benchmarkStat: '94.2% exact on raw corrections',
    benchmarkScope:
      '500 SGD raw corrections and 92.7% on WikiFactDiff (n=150) with d3-mini; preserves standing rules on temporary overrides.',
    benchmarkHref: 'https://benchmark.zils.ai/supersession',
    docsHash: '#supersession',
  },
  {
    id: 'clarify',
    name: 'Clarify',
    fnTs: 'clarify()',
    fnPy: 'clarify()',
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
      'Frozen natural + adversarial trap suite (n=323) at the default 0.80 cutoff with a trained d3-mini adapter vs 255/323 zero-shot.',
    benchmarkHref: 'https://benchmark.zils.ai',
    docsHash: '#clarify',
  },
  {
    id: 'first_error',
    name: 'First Error',
    fnTs: 'firstError()',
    fnPy: 'first_error()',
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
    benchmarkStat: '16 / 58 (439 ms) zero-shot',
    benchmarkScope:
      'ICML 2025 Who&When Hand-Crafted traces (5–130 steps, with expected answer): 27.6% 1-pass d3-mini vs 15/58 (25.9%, 6.7s) gpt-6.3-astra.',
    benchmarkHref: 'https://benchmark.zils.ai',
    docsHash: '#first-error',
  },
  {
    id: 'keep',
    name: 'Keep',
    fnTs: 'keep()',
    fnPy: 'keep()',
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
    benchmarkHref: 'https://benchmark.zils.ai',
    docsHash: '#keep',
  },
];

export function PrimitivesShowcase() {
  const [selectedId, setSelectedId] = useState<PrimitiveId>('commit');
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
              {lang === 'ts' ? '@zils/sdk · v0.4.30' : 'zils-sdk · v0.4.30'}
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
        <span className={s.primitiveBenchStripLabel}>Newly benchmarked on benchmark.zils.ai</span>
        <div className={s.primitiveBenchStripItems}>
          <span>
            <strong>Approve</strong> (tool-call gate, ToolSafe unseen domains n=365):{' '}
            <code>98.6%</code> LoRA / <code>98.1%</code> zero-shot (<code>268 ms</code>) vs{' '}
            <code>94.8%</code> gpt-6.3-astra (<code>3.7s</code>)
          </span>
          <span>
            <strong>Verify</strong> (claim vs evidence, RAGTruth test n=300):{' '}
            <code>82.3%</code> LoRA / <code>80.7%</code> zero-shot (<code>82–205 ms</code>) vs{' '}
            <code>55.7%</code> gpt-6.3-astra (<code>5.0s</code>)
          </span>
        </div>
        <a href="https://benchmark.zils.ai" className={s.textLink}>
          View all 7 tracks <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}
