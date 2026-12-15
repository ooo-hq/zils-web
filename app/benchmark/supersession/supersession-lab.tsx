'use client';

import { useEffect, useState } from 'react';
import { Play, RotateCcw } from 'lucide-react';
import examples from '@/public/supersession-examples.json';
import { sessionHeaders, useAuthSession } from '@/components/auth-session';
import { parseRecords, runSupersession, type SupersessionRun } from '@/lib/supersession';
import s from './supersession.module.css';

type Example = (typeof examples)[number];

const PYTHON_SNIPPET = `from zils_sdk import ZilsClient, supersession

with ZilsClient() as client:
    result = supersession(
        client,
        update="Just for this Austin trip, book me an aisle seat instead.",
        records=[
            "User prefers window seats on flights.",
            "User prefers vegetarian meals on flights.",
            "User flies Delta when available.",
        ],
    )
    print(result["result"])
    # {"action": "override", "targets": ["r1"], "scope": "temporary", "keep_original": True}`;

const TS_SNIPPET = `import { ZilsClient, supersession } from '@zils/sdk';

const client = new ZilsClient();
const result = await supersession(client, {
  update: 'Just for this Austin trip, book me an aisle seat instead.',
  records: [
    'User prefers window seats on flights.',
    'User prefers vegetarian meals on flights.',
    'User flies Delta when available.',
  ],
});
console.log(result.result);
// { action: 'override', targets: ['r1'], scope: 'temporary', keep_original: true }`;

function headline(run: SupersessionRun) {
  const out = run.result;
  const ids = out.targets;
  const joined = ids.length > 1 ? `${ids.slice(0, -1).join(', ')} and ${ids[ids.length - 1]}` : ids[0] || '';
  switch (out.action) {
    case 'replace':
      return {
        title: `Permanently replaces ${joined}`,
        tone: 'warn' as const,
        detail: 'Matched record(s) marked superseded in history. Original values remain auditable.',
      };
    case 'override':
      return {
        title: `${out.scope === 'conditional' ? 'Conditional' : 'Temporary'} override${ids.length ? ` on ${joined}` : ' (no prior record)'}`,
        tone: 'good' as const,
        detail: ids.length
          ? `Original default stays active. Layer this ${out.scope} override on top.`
          : `Applies only within this ${out.scope} scope. Standing defaults stay untouched.`,
      };
    case 'withdraw':
      return {
        title: ids.length
          ? `Withdraws ${joined}${out.scope && out.scope !== 'permanent' ? ` (${out.scope})` : ''}`
          : 'No matching record to withdraw',
        tone: ids.length ? ('warn' as const) : ('' as const),
        detail: ids.length
          ? out.keep_original
            ? `Original stays active outside this ${out.scope} suspension.`
            : 'Matched record(s) marked withdrawn; nothing hard-deleted.'
          : 'Target absent. Existing records stay untouched and the withdrawal is not saved as a fact.',
      };
    case 'duplicate':
      return {
        title: `Restates ${joined} (no change)`,
        tone: 'good' as const,
        detail: 'The update repeats existing record(s) without changing them.',
      };
    case 'new_fact':
      return {
        title: 'New fact (no prior record replaced)',
        tone: 'good' as const,
        detail: 'No existing record shares this subject and attribute. Store as a new record.',
      };
    case 'ignore':
      return {
        title: 'Ignored (non-binding update)',
        tone: '' as const,
        detail: 'Past anecdote, third-party remark, hypothetical, or question. Existing records stay untouched.',
      };
    default:
      return {
        title: 'Ambiguous — existing records kept',
        tone: 'warn' as const,
        detail: 'Target or scope is unclear. Preserving existing state for review.',
      };
  }
}

export function SupersessionLab() {
  const { session } = useAuthSession();
  const [idx, setIdx] = useState(0);
  const example: Example = examples[idx];
  const [update, setUpdate] = useState(example.input.update);
  const [records, setRecords] = useState(example.input.records);
  const [checkEligibility, setCheckEligibility] = useState(true);
  const [run, setRun] = useState<SupersessionRun | null>(example.run as unknown as SupersessionRun);
  const [source, setSource] = useState('Saved d3-mini replay');
  const [showJson, setShowJson] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [liveModel, setLiveModel] = useState<string | null>(null);
  const [sdkLang, setSdkLang] = useState<'python' | 'ts'>('python');

  useEffect(() => {
    let active = true;
    fetch('/api/playground', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(cfg => {
        if (active && cfg?.configured && cfg?.models?.[0]?.id) setLiveModel(cfg.models[0].id);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  function pickExample(nextIdx: number) {
    const ex = examples[nextIdx];
    setIdx(nextIdx);
    setUpdate(ex.input.update);
    setRecords(ex.input.records);
    setCheckEligibility(true);
    setRun(ex.run as unknown as SupersessionRun);
    setSource('Saved d3-mini replay');
    setError('');
    setCopied(false);
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!session || !liveModel || busy) return;
    setBusy(true);
    setError('');
    setRun(null);
    setSource('Running live on Zils…');
    try {
      const headers = { 'Content-Type': 'application/json', ...(await sessionHeaders()) };
      const out = await runSupersession(
        update,
        records,
        async req => {
          const resp = await fetch('/api/playground', {
            method: 'POST',
            headers,
            body: JSON.stringify({ model: liveModel, state: req.state, questions: req.questions }),
          });
          const body = await resp.json();
          if (!resp.ok) throw new Error(body.error || 'Zils inference failed.');
          return body;
        },
        { checkEligibility },
      );
      setRun(out);
      setSource('Live Zils run');
    } catch (err) {
      setSource('Run failed');
      setError(err instanceof Error ? err.message : 'Inference failed.');
    } finally {
      setBusy(false);
    }
  }

  const isEdited = update !== example.input.update || records !== example.input.records || !checkEligibility;
  const canRunLive = Boolean(session && liveModel);
  const parsedRecords = parseRecords(records);
  const summary = run ? headline(run) : null;
  const totalQuestions = run ? run.calls.reduce((n, c) => n + Object.keys(c.answers).length, 0) : 0;
  const totalTokens = run ? run.calls.reduce((n, c) => n + (c.usage.input_tokens ?? 0), 0) : 0;

  return (
    <>
      <div className={s.pills} role="group" aria-label="Supersession examples">
        {examples.map((ex, i) => (
          <button key={ex.name} type="button" aria-pressed={i === idx} onClick={() => pickExample(i)}>
            {ex.name}
          </button>
        ))}
      </div>

      <section className={s.grid} aria-label="Interactive Supersession lab">
        <form className={s.editor} onSubmit={onSubmit}>
          <label className={s.field}>
            <span>New update <small>Single incoming fact or request</small></span>
            <textarea
              name="update"
              rows={2}
              value={update}
              maxLength={1800}
              onChange={e => { setUpdate(e.target.value); setRun(null); setSource('Edited'); setError(''); }}
            />
          </label>
          <label className={s.field}>
            <span>Existing records <small>One record per line (r1, r2, …)</small></span>
            <textarea
              name="records"
              rows={6}
              value={records}
              maxLength={1800}
              onChange={e => { setRecords(e.target.value); setRun(null); setSource('Edited'); setError(''); }}
            />
          </label>
          <label className={s.toggle}>
            <input
              type="checkbox"
              checked={checkEligibility}
              onChange={e => { setCheckEligibility(e.target.checked); setRun(null); setSource('Edited'); }}
            />
            Filter non-binding chat (past anecdotes, third-party remarks, questions)
          </label>
          <div className={s.actions}>
            {canRunLive ? (
              <button type="submit" className={s.primary} disabled={busy}>
                <Play size={15} /> {busy ? 'Running…' : 'Run live on Zils'}
              </button>
            ) : (
              <a className={s.signin} href="/sign-in?next=/benchmark/supersession">
                Sign in to run custom edits live →
              </a>
            )}
            {isEdited && (
              <button type="button" className={s.secondary} onClick={() => pickExample(idx)}>
                <RotateCcw size={13} /> Reset example
              </button>
            )}
          </div>
          {error && <p className={s.error} role="alert">{error}</p>}
        </form>

        <section className={s.output} aria-label="Decision result">
          <div className={s.topline}>
            <h2>Decision</h2>
            <span className={s.tag}>{source}</span>
          </div>
          {run && summary ? (
            <>
              <h3 className={`${s.verdict} ${summary.tone ? s[summary.tone] : ''}`}>{summary.title}</h3>
              <p className={s.detail}>{summary.detail}</p>
              <div className={s.records}>
                {parsedRecords.map((text, i) => {
                  const rid = `r${i + 1}`;
                  const picked = run.result.targets.includes(rid);
                  const destructive = picked && !run.result.keep_original;
                  const tag = run.result.action === 'override'
                    ? `kept as default · ${run.result.scope} override`
                    : run.result.action === 'replace'
                      ? 'superseded'
                      : run.result.action === 'withdraw'
                        ? (run.result.keep_original ? `suspended · ${run.result.scope}` : 'withdrawn')
                        : 'unchanged';
                  return (
                    <div key={rid + text} className={`${s.rec} ${picked ? s.recActive : ''} ${destructive ? s.recBad : ''}`}>
                      <b>{rid}</b>
                      <span>
                        {text}
                        {picked && <em className={s.badge}>{tag}</em>}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className={s.meta}>
                <span>{totalQuestions} choice questions · {totalTokens.toLocaleString('en-US')} tokens · {run.ms} ms</span>
                <div className={s.metaActions}>
                  <button type="button" aria-expanded={showJson} onClick={() => setShowJson(v => !v)}>
                    {showJson ? 'Hide JSON' : 'Show JSON'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(JSON.stringify(run.result, null, 2));
                        setCopied(true);
                      } catch {
                        setShowJson(true);
                      }
                    }}
                  >
                    {copied ? 'Copied' : 'Copy JSON'}
                  </button>
                </div>
              </div>
              {showJson && <pre className={s.code}>{JSON.stringify(run.result, null, 2)}</pre>}
            </>
          ) : (
            <p className={s.detail}>
              {busy
                ? 'Evaluating via Zils System One choices…'
                : canRunLive
                  ? 'Click “Run live on Zils” to evaluate your edited inputs.'
                  : 'Sign in above to evaluate custom edits live, or select any preset example to inspect saved runs.'}
            </p>
          )}
        </section>
      </section>

      {run && (
        <details className={s.trace}>
          <summary>Model calls ({run.calls.length} requests · {totalQuestions} choice questions)</summary>
          <pre className={s.code}>{JSON.stringify(run.calls, null, 2)}</pre>
        </details>
      )}

      <section className={s.sdk} aria-label="Use in code">
        <div className={s.sdkHead}>
          <h2>Use Supersession in code</h2>
          <div className={s.tabs} role="group" aria-label="SDK language">
            <button type="button" aria-pressed={sdkLang === 'python'} onClick={() => setSdkLang('python')}>Python</button>
            <button type="button" aria-pressed={sdkLang === 'ts'} onClick={() => setSdkLang('ts')}>TypeScript</button>
          </div>
        </div>
        <pre className={s.code}>{sdkLang === 'python' ? PYTHON_SNIPPET : TS_SNIPPET}</pre>
      </section>
    </>
  );
}
