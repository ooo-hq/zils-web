'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import s from './redesign.module.css';

type Family = 'mini' | 'lite';
type Method = 'linear' | 'slerp' | 'ties';

const FAMILIES: Record<Family, { label: string; base: string; models: { id: string; note: string }[] }> = {
  mini: {
    label: 'z3-mini (4.5B · Qwen3.5-4B)',
    base: 'Qwen/Qwen3.5-4B',
    models: [
      { id: 'vllm-sr/d3-mini', note: 'Founding baseline (keeps z3 answer layer when first)' },
      { id: 'torchcast-ai/torchcast-decision-4b', note: 'Apache-2.0 · broad decision fine-tune' },
      { id: 'perplexity-ai/pplx-decider-flash', note: 'Apache-2.0 · fast 4B decision checkpoint' },
      { id: 'PelaAI/KnowLine-4B', note: 'Apache-2.0 · knowledge & classification specialist' },
    ],
  },
  lite: {
    label: 'z3-lite (0.85B · Qwen3.5-0.8B)',
    base: 'Qwen/Qwen3.5-0.8B',
    models: [
      { id: 'vllm-sr/d3-lite', note: 'Founding lite baseline (keeps z3 answer layer when first)' },
      { id: 'vllm-sr/vela3-lite', note: 'Apache-2.0 · router & guard specialist' },
    ],
  },
};

export function MergeTool() {
  const [family, setFamily] = useState<Family>('mini');
  const [method, setMethod] = useState<Method>('linear');
  const [selected, setSelected] = useState<string[]>([
    'vllm-sr/d3-mini',
    'torchcast-ai/torchcast-decision-4b',
  ]);
  const [copied, setCopied] = useState(false);

  const fam = FAMILIES[family];

  function switchFamily(next: Family) {
    setFamily(next);
    setSelected(FAMILIES[next].models.slice(0, 2).map((m) => m.id));
    setCopied(false);
  }

  function toggleModel(id: string) {
    setCopied(false);
    setSelected((prev) => {
      if (prev.includes(id)) {
        return prev.length <= 2 ? prev : prev.filter((x) => x !== id);
      }
      if (prev.length >= 5) return prev;
      return [...prev, id];
    });
  }

  const share = selected.length > 0 ? (1 / selected.length).toFixed(2) : '0.00';
  const recipe = {
    family,
    base: fam.base,
    method,
    keep_readout_from: selected[0],
    models: selected.map((id) => ({ repo: id, weight: Number(share) })),
  };

  const cmd = `zils merge --method ${method} ${selected.map((m) => `--model ${m}:${share}`).join(' ')} --out ./my-soup`;

  async function copyCommand() {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className={s.mergeGrid}>
      <div className={s.mergePane}>
        <div className={s.fieldRow}>
          <label className={s.field}>
            <span>Model family</span>
            <select value={family} onChange={(e) => switchFamily(e.target.value as Family)}>
              <option value="mini">{FAMILIES.mini.label}</option>
              <option value="lite">{FAMILIES.lite.label}</option>
            </select>
          </label>
          <label className={s.field}>
            <span>Merge method</span>
            <select value={method} onChange={(e) => { setMethod(e.target.value as Method); setCopied(false); }}>
              <option value="linear">Equal-weight linear average</option>
              <option value="slerp">SLERP (2-model spherical)</option>
              <option value="ties">TIES (trim &amp; sign elect)</option>
            </select>
          </label>
        </div>

        <div className={s.modelCheckList}>
          {fam.models.map((m) => {
            const on = selected.includes(m.id);
            return (
              <label
                key={m.id}
                className={on ? `${s.modelCheckRow} ${s.modelCheckRowActive}` : s.modelCheckRow}
              >
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => toggleModel(m.id)}
                />
                <div className={s.modelCheckInfo}>
                  <strong>{m.id}</strong>
                  <span>{m.note}</span>
                </div>
                <span className={s.weightTag}>{on ? `${Math.round(100 / selected.length)}%` : '—'}</span>
              </label>
            );
          })}
        </div>
      </div>

      <div className={`${s.mergePane} ${s.mergePaneRight}`}>
        <div className={s.exampleKicker}>
          <span className={s.exampleTag}>Runs locally</span>
          <span>Nothing uploaded or scored</span>
        </div>

        <div className={s.copyRow}>
          <code className={s.copyCmd}>{cmd}</code>
          <button type="button" className={s.copyBtn} onClick={copyCommand}>
            {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        <div className={s.inputCard}>{JSON.stringify(recipe, null, 2)}</div>
      </div>
    </div>
  );
}
