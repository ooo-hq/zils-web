'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Check, Copy } from 'lucide-react';
import s from './z3-showcase.module.css';

interface TierSpec {
  id: string;
  name: string;
  params: number;
  released: boolean;
  status: string;
  backbone: string;
  modalities: string;
  ceiling: string;
  freezeUtc: string;
  summary: string;
  hfUrl?: string;
  command: string;
}

const TIERS: TierSpec[] = [
  {
    id: 'lite',
    name: 'z3-lite',
    params: 0.85,
    released: true,
    status: 'v1 · Founding baseline',
    backbone: 'Qwen3.5-0.8B',
    modalities: 'Text (ultra-low latency)',
    ceiling: '4,096 tokens',
    freezeUtc: '06:00 UTC daily',
    summary:
      'Smallest tier in the z3 family—built for high-frequency routing, rapid edge filters, and lightweight private adapters.',
    hfUrl: 'https://huggingface.co/vllm-sr/d3-lite',
    command: 'zils-miner setup --pool d3-lite',
  },
  {
    id: 'mini',
    name: 'z3-mini',
    params: 4.54,
    released: true,
    status: 'v1 · Founding baseline',
    backbone: 'Qwen3.5-4B + 0.33B vision',
    modalities: 'Text, up to 4 images, 1 video',
    ceiling: '4,096 tokens (no truncation)',
    freezeUtc: '00:00 UTC daily',
    summary:
      'Default production workhorse for custom Zils adapters. Founding v1 uses unchanged upstream d3-mini weights; v2 will be a qualified nightly greedy soup.',
    hfUrl:
      'https://huggingface.co/zils-ai/z3-mini-v1/tree/c9b7515250c0444192767fc00975402f12421413',
    command: 'curl -s https://training.zils.ai/decision/v1/systemone -d \'{"model":"zils-shared",...}\'',
  },
  {
    id: 'flash',
    name: 'z3-flash',
    params: 8.39,
    released: false,
    status: 'Planned release',
    backbone: 'Qwen3.5-9B',
    modalities: 'Text + complex policy rules',
    ceiling: '4,096+ tokens',
    freezeUtc: '12:00 UTC daily',
    summary:
      'Mid-weight tier for nuanced compliance, multi-clause rubrics, and harder domain classification where 4B hits capacity limits.',
    command: 'zils-miner setup --pool d3-flash',
  },
  {
    id: 'z3',
    name: 'z3',
    params: 26.09,
    released: false,
    status: 'Planned release',
    backbone: 'Qwen3.8-27B',
    modalities: 'Text + frontier decision reasoning',
    ceiling: 'High-capacity flagship tier',
    freezeUtc: '18:00 UTC daily',
    summary:
      'Flagship 26B tier competing nightly on the sealed exam—designed for hard edge cases and teacher-grade decision accuracy.',
    command: 'zils-miner setup --pool d3',
  },
];

const barHeight = (p: number) => Math.round((Math.log(p / 0.4) / Math.log(26.09 / 0.4)) * 100);

export function Z3Showcase() {
  const [selectedId, setSelectedId] = useState<string>('mini');
  const [copied, setCopied] = useState(false);

  const active = TIERS.find((t) => t.id === selectedId)!;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(active.command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className={s.stage} aria-label="Interactive z3 model family explorer">
      <div className={s.stageTop}>
        <div className={s.emblemRow}>
          <span className={s.emblem} aria-hidden="true">
            Z3
          </span>
          <span className={s.emblemSub}>
            Click any tier to inspect specs · Log-scale parameter towers (0.4B floor)
          </span>
        </div>
        <div className={s.primitivePills}>
          <span className={s.primitivePill}>choice (≤255)</span>
          <span className={s.primitivePill}>noul (0–1)</span>
          <span className={s.primitivePill}>score (scale)</span>
        </div>
      </div>

      <div className={s.bodyGrid}>
        <div className={s.towers} role="tablist" aria-label="z3 parameter tiers">
          {TIERS.map((tier) => {
            const isSelected = tier.id === selectedId;
            return (
              <button
                key={tier.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={s.towerBtn}
                onClick={() => {
                  setSelectedId(tier.id);
                  setCopied(false);
                }}
              >
                <div className={s.towerTrack}>
                  <div
                    className={`${s.towerBar} ${tier.released ? s.towerBarLive : ''} ${
                      isSelected ? s.towerBarActive : ''
                    }`}
                    style={{ height: `${Math.max(22, barHeight(tier.params))}%` }}
                  >
                    <div className={s.towerTop}>
                      <span className={tier.released ? `${s.towerTag} ${s.towerTagLive}` : s.towerTag}>
                        {tier.released ? 'v1' : 'next'}
                      </span>
                    </div>
                  </div>
                </div>
                <div className={s.towerMeta}>
                  <strong>{tier.name}</strong>
                  <span>{tier.params}B</span>
                  <span className={isSelected ? s.towerActiveLabel : undefined}>
                    {tier.released ? 'Founding baseline' : 'Planned'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className={s.inspector} role="tabpanel">
          <div className={s.inspectorHead}>
            <h2>{active.name}</h2>
            <span className={active.released ? `${s.statusPill} ${s.statusPillLive}` : s.statusPill}>
              {active.status}
            </span>
          </div>
          <p className={s.inspectorDesc}>{active.summary}</p>
          <dl className={s.specGrid}>
            <div>
              <dt>Parameters</dt>
              <dd>{active.params}B</dd>
            </div>
            <div>
              <dt>Backbone</dt>
              <dd>{active.backbone}</dd>
            </div>
            <div>
              <dt>Modalities</dt>
              <dd>{active.modalities}</dd>
            </div>
            <div>
              <dt>Daily soup freeze</dt>
              <dd>{active.freezeUtc}</dd>
            </div>
          </dl>

          <div className={s.cmdRow}>
            <code>{active.command}</code>
            <button type="button" className={s.cmdCopy} onClick={handleCopy}>
              {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          <div className={s.inspectorLinks}>
            {active.hfUrl && (
              <a href={active.hfUrl} className={s.inspectorLink}>
                Weights on Hugging Face <ArrowUpRight size={13} aria-hidden="true" />
              </a>
            )}
            <Link href="/miners#tonight" className={s.inspectorLink}>
              View tonight’s soup <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
            <Link href="/soup" className={s.inspectorLink}>
              How greedy soup works <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>

      <p className={s.stageFoot}>
        Every tier cooks a nightly greedy soup from its open house models plus miner submissions. Hosted availability is separate from weight publication; check your account catalog for live endpoints.
      </p>
    </div>
  );
}
