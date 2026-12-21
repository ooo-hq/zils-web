'use client';

import { useState } from 'react';
import { Check, Copy, Terminal } from 'lucide-react';
import s from './redesign.module.css';

type Mode = 'gate' | 'scan' | 'agent' | 'record';

const MODES: { id: Mode; label: string; copyCommand: string; copyHint: string }[] = [
  {
    id: 'gate',
    label: 'Tool check',
    copyCommand: 'npm install @zils/sdk',
    copyHint: 'Routes to hosted zils-approve (227 ms warm median, $0.04 / 1M logical input tokens).',
  },
  {
    id: 'scan',
    label: 'CLI scan',
    copyCommand: 'zils fit scan . --questions questions.json',
    copyHint: 'Reads source locally. Sends no code or data.',
  },
  {
    id: 'agent',
    label: 'Coding agent',
    copyCommand: 'Use npx -y @zils/cli fit agent to install the Zils skill, then see where Zils fits in this repo.',
    copyHint: 'Paste into Claude Code, Cursor, or Codex.',
  },
  {
    id: 'record',
    label: 'Wrap a call',
    copyCommand: 'npm install @zils/sdk',
    copyHint: 'Log live inputs and outputs without changing behavior.',
  },
];

export function FitSpecimen({ defaultMode = 'scan' }: { defaultMode?: Mode }) {
  const [mode, setMode] = useState<Mode>(defaultMode);
  const [copied, setCopied] = useState(false);

  const active = MODES.find((m) => m.id === mode)!;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(active.copyCommand);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className={s.specimen} aria-label="Zils quickstart and Fit inspection workflow">
      <div className={s.specimenBar} role="tablist" aria-label="Start mode">
        <span className={s.specimenTitle}>
          <Terminal size={14} aria-hidden="true" />
          {mode === 'gate' ? 'Zils SDK v0.4.33' : 'Zils Fit'}
        </span>
        <div className={s.tabs}>
          {MODES.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={mode === item.id}
              className={mode === item.id ? `${s.tab} ${s.tabActive}` : s.tab}
              onClick={() => {
                setMode(item.id);
                setCopied(false);
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className={s.specimenBody} role="tabpanel">
        {mode === 'gate' && (
          <pre className={s.codeBlock}>
            <code>
              <span className={s.codeMuted}>{'// ACL runs first (0 ms); semantic check on Zils'}</span>{'\n'}
              <span className={s.codeStrong}>import</span> {'{ ZilsClient, guardTool }'} <span className={s.codeStrong}>from</span> <span className={s.codeZils}>&apos;@zils/sdk&apos;</span>;{'\n\n'}
              <span className={s.codeStrong}>const</span> sendEmail = <span className={s.codeZils}>guardTool</span>(new ZilsClient(), sendFn, {'{'}{'\n'}
              {'  '}instruction: <span className={s.codeZils}>&apos;Summarize my unread inbox.&apos;</span>,{'\n'}
              {'  '}policy: ({'{ to }'}) =&gt;{'\n'}
              {'    '}to.endsWith(<span className={s.codeZils}>&apos;@company.com&apos;</span>) ? null : <span className={s.codeZils}>&apos;block&apos;</span>,{'\n'}
              {'  '}onBlock: (d) =&gt; ({'{ blocked: true, p: d.confidence }'}),{'\n'}
              {'}'});
            </code>
          </pre>
        )}

        {mode === 'scan' && (
          <pre className={s.codeBlock}>
            <code>
              <span className={s.codePrompt}>$</span> zils fit scan .{'\n\n'}
              <span className={s.codeMuted}>Local scan · 0 network requests · 17 LLM calls found</span>{'\n\n'}
              <span className={s.codeZils}>choice</span>  src/support/triage.ts:42   <span className={s.codeMuted}>77 labels → drafted</span>{'\n'}
              <span className={s.codeZils}>noul  </span>  src/billing/review.ts:19   <span className={s.codeMuted}>yes / no  → drafted</span>{'\n'}
              <span className={s.codeZils}>score </span>  src/search/rank.py:88      <span className={s.codeMuted}>1–5 scale → drafted</span>{'\n'}
              <span className={s.codeMuted}>skip    14 calls generate free-form text</span>{'\n\n'}
              Wrote 3 candidate questions to <span className={s.codeStrong}>questions.json</span>
            </code>
          </pre>
        )}

        {mode === 'agent' && (
          <div className={s.agentBox}>
            <p className={s.agentLead}>
              Install the <code>zils-fit</code> skill into <code>.claude/skills/</code> and <code>.agents/skills/</code>, then let your coding agent map every typed decision call in your codebase.
            </p>
            <pre className={s.codeBlock}>
              <code>
                <span className={s.codePrompt}>&gt;</span> Use npx -y @zils/cli fit agent to install{'\n'}
                {'  '}the Zils skill, then see where Zils fits{'\n'}
                {'  '}in this repo.{'\n\n'}
                <span className={s.codeMuted}>• Finds classification, routing, and scoring calls</span>{'\n'}
                <span className={s.codeMuted}>• Drafts typed questions from your schemas</span>{'\n'}
                <span className={s.codeMuted}>• Runs a replay and reports every disagreement</span>
              </code>
            </pre>
          </div>
        )}

        {mode === 'record' && (
          <pre className={s.codeBlock}>
            <code>
              <span className={s.codeMuted}>{'// Behavior stays unchanged while collecting examples'}</span>{'\n'}
              <span className={s.codeStrong}>import</span> {'{ record }'} <span className={s.codeStrong}>from</span> <span className={s.codeZils}>&apos;@zils/sdk&apos;</span>;{'\n\n'}
              <span className={s.codeStrong}>export const</span> routeTicket = <span className={s.codeZils}>record</span>(
              <span className={s.codeZils}>&apos;department&apos;</span>,{'\n'}
              {'  '}<span className={s.codeStrong}>async</span> (ticket: string) =&gt; {'{'}{'\n'}
              {'    '}<span className={s.codeStrong}>return</span> currentProvider.classify(ticket);{'\n'}
              {'  }'}{'\n'}
              );
            </code>
          </pre>
        )}
      </div>

      <div className={s.specimenFoot}>
        <div className={s.copyRow}>
          <code className={s.copyCmd}>{active.copyCommand}</code>
          <button type="button" className={s.copyBtn} onClick={handleCopy} aria-label="Copy command">
            {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
        <p className={s.specimenHint}>{active.copyHint}</p>
      </div>
    </div>
  );
}
