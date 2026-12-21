'use client';

import { useState } from 'react';
import { BETA_PRICING } from '@/lib/pricing';
import s from './redesign.module.css';

interface ProviderPreset {
  id: string;
  label: string;
  inputPerM: number;
  outputPerM: number;
  note: string;
}

const PRESETS: ProviderPreset[] = [
  {
    id: 'haiku',
    label: 'Fast general LLM (e.g. $1.00 / $5.00)',
    inputPerM: 1.0,
    outputPerM: 5.0,
    note: 'Illustrative small-tier generative model rates.',
  },
  {
    id: 'sonnet',
    label: 'Mid-tier LLM (e.g. $3.00 / $15.00)',
    inputPerM: 3.0,
    outputPerM: 15.0,
    note: 'Illustrative mid-tier generative model rates.',
  },
  {
    id: 'gpt41mini',
    label: 'Low-cost chat LLM (e.g. $0.40 / $1.60)',
    inputPerM: 0.4,
    outputPerM: 1.6,
    note: 'Illustrative budget chat-model rates.',
  },
];

const fmtUsd = (n: number) =>
  n < 10 ? `$${n.toFixed(2)}` : `$${Math.round(n).toLocaleString('en-US')}`;

export function WorkflowCalculator() {
  const [presetId, setPresetId] = useState<string>('haiku');
  const [monthlyCallsM, setMonthlyCallsM] = useState<number>(2); // millions of decisions / mo
  const [inputTokens, setInputTokens] = useState<number>(800);
  const [outputTokens, setOutputTokens] = useState<number>(25);
  const [handledPct, setHandledPct] = useState<number>(60);

  const preset = PRESETS.find((p) => p.id === presetId)!;
  const totalCalls = monthlyCallsM * 1_000_000;
  const inputM = (totalCalls * inputTokens) / 1_000_000;
  const outputM = (totalCalls * outputTokens) / 1_000_000;

  // Baseline: 100% of calls go to current LLM
  const baselineCost = inputM * preset.inputPerM + outputM * preset.outputPerM;

  // With Zils Learning Gateway:
  // - Zils scores 100% of incoming decisions at $0.04/M logical input tokens (output tokens free)
  // - Uncertain share (1 - handled) falls back to upstream provider
  // - 5% of handled share also hits upstream provider as silent spot checks
  const handledShare = handledPct / 100;
  const upstreamShare = (1 - handledShare) + handledShare * 0.05;
  const zilsInferenceCost = inputM * BETA_PRICING.millionInputTokens;
  const remainingProviderCost = baselineCost * upstreamShare;
  const combinedCost = zilsInferenceCost + remainingProviderCost;
  const monthlyDelta = baselineCost - combinedCost;
  const pctSaved = baselineCost > 0 ? Math.round((monthlyDelta / baselineCost) * 100) : 0;

  return (
    <div className={s.calcBox} aria-label="Illustrative workflow cost estimator">
      <div className={s.calcHead}>
        <div>
          <h3>Model your real handoff economics</h3>
          <p>
            Includes Zils inference on all routed calls, fallback calls to your current provider, and the 5% live spot-check overhead.
          </p>
        </div>
        <span className={s.calcTag}>Illustrative arithmetic</span>
      </div>

      <div className={s.calcGrid}>
        <div className={s.calcControls}>
          <label className={s.field}>
            <span>Current provider baseline</span>
            <select value={presetId} onChange={(e) => setPresetId(e.target.value)}>
              {PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>

          <label className={s.field}>
            <span>
              Monthly decisions <strong>{monthlyCallsM.toFixed(1)}M / mo</strong>
            </span>
            <input
              type="range"
              min={0.5}
              max={20}
              step={0.5}
              value={monthlyCallsM}
              onChange={(e) => setMonthlyCallsM(Number(e.target.value))}
            />
          </label>

          <div className={s.fieldRow}>
            <label className={s.field}>
              <span>
                Input tokens / call <strong>{inputTokens}</strong>
              </span>
              <input
                type="range"
                min={200}
                max={2500}
                step={100}
                value={inputTokens}
                onChange={(e) => setInputTokens(Number(e.target.value))}
              />
            </label>
            <label className={s.field}>
              <span>
                Output tokens / call <strong>{outputTokens}</strong>
              </span>
              <input
                type="range"
                min={5}
                max={150}
                step={5}
                value={outputTokens}
                onChange={(e) => setOutputTokens(Number(e.target.value))}
              />
            </label>
          </div>

          <label className={s.field}>
            <span>
              Share Zils answers above cutoff <strong>{handledPct}%</strong>
            </span>
            <input
              type="range"
              min={20}
              max={90}
              step={5}
              value={handledPct}
              onChange={(e) => setHandledPct(Number(e.target.value))}
            />
          </label>
        </div>

        <div className={s.calcOutput}>
          <div className={s.calcLine}>
            <span>Current provider alone (100%)</span>
            <strong>{fmtUsd(baselineCost)} / mo</strong>
          </div>
          <div className={s.calcLine}>
            <span>Zils scoring (${BETA_PRICING.millionInputTokens.toFixed(2)}/M in · $0 out)</span>
            <strong>{fmtUsd(zilsInferenceCost)} / mo</strong>
          </div>
          <div className={s.calcLine}>
            <span>
              Provider fallback ({100 - handledPct}%) + 5% checks ({(handledPct * 0.05).toFixed(1)}%)
            </span>
            <strong>{fmtUsd(remainingProviderCost)} / mo</strong>
          </div>
          <div className={s.calcTotal}>
            <div>
              <span>Estimated combined monthly spend</span>
              <strong>{fmtUsd(combinedCost)} / mo</strong>
            </div>
            <div className={s.calcDelta}>
              {monthlyDelta > 0 ? (
                <>
                  <span>Estimated reduction</span>
                  <strong className={s.deltaPositive}>
                    {fmtUsd(monthlyDelta)} ({pctSaved}%)
                  </strong>
                </>
              ) : (
                <>
                  <span>Estimated difference</span>
                  <strong>+{fmtUsd(Math.abs(monthlyDelta))} / mo</strong>
                </>
              )}
            </div>
          </div>
          <p className={s.calcFine}>
            {preset.note} Excludes private training ($0.20/M tokens, $2 min; first standard run included with $5 top-up), retries, prompt caching, and human review time.
          </p>
        </div>
      </div>
    </div>
  );
}
