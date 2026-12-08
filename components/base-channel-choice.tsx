'use client';

import { useId } from 'react';
import type { BaseSummary } from '@/lib/base-model';
import css from './base-channel-choice.module.css';

type Channel = 'stable' | 'latest';
type Props = {
  value: Channel;
  onChange: (channel: Channel) => void;
  comparison: { stable: BaseSummary; latest: BaseSummary; sameInput: boolean };
  disabled?: boolean;
};

const DOCS = 'https://docs.zils.ai/getting-started/models#base-channels';

// The plain-language rows follow the public docs (base channels); everything else comes from discovery.
const copy = {
  stable: {
    title: 'Stable',
    about: 'The founding z3-mini checkpoint.',
    updates: 'Never changes',
    probabilities: 'Slightly better calibrated on average',
  },
  latest: {
    title: 'Latest',
    about: 'A weekly soup: the network’s best fine-tunes averaged together, picked by Zils.',
    updates: 'Moves to a newer week from time to time',
    probabilities: 'Slightly less calibrated on average in our tests',
  },
} as const;

/** One closed line naming the base this run will use; opened, stable and latest are compared row by row.
 *  Most runs should stay on stable, so the comparison is there on request, not in the way. */
export function BaseChannelChoice({ value, onChange, comparison, disabled }: Props) {
  const name = useId();
  const tokens = (n: number | null) => (n ? `${n.toLocaleString('en-US')} tokens` : 'Not listed');
  return <details className={css.disclosure}>
    <summary>Base model: {comparison[value].name} ({value === 'stable' ? 'stable, recommended' : 'latest'})</summary>
    <fieldset className={css.choice} disabled={disabled}>
    <legend className={css.hidden}>Base model</legend>
    <div className={css.cards}>
      {(['stable', 'latest'] as const).map(channel => {
        const base = comparison[channel], text = copy[channel];
        return <label key={channel} className={css.card}>
          <span className={css.head}>
            <input type="radio" name={name} value={channel} checked={value === channel} onChange={() => onChange(channel)} />
            <span>
              <strong>{text.title}</strong>
              {channel === 'stable' && <span className={css.default}>recommended</span>}
            </span>
          </span>
          <span className={css.model}>{base.name}</span>
          <span className={css.about}>{text.about}</span>
          <span className={css.row}><span>Updates</span><span>{text.updates}</span></span>
          <span className={css.row}><span>Probabilities</span><span>{text.probabilities}</span></span>
          <span className={`${css.row} ${comparison.sameInput ? css.same : ''}`}><span>Input limit</span><span>{tokens(base.inputTokens)}{comparison.sameInput && channel === 'latest' ? ', same as stable' : ''}</span></span>
          <span className={css.row}><span>Weights</span><span className={css.weights}>{base.weightsUrl
            ? <a href={base.weightsUrl} target="_blank" rel="noreferrer">{base.weightsLabel}</a>
            : <code>{base.id}</code>}</span></span>
        </label>;
      })}
    </div>
    <p className={css.note}>
      Your run keeps the base you pick, even after Latest moves, and it is always tested against that base before it’s delivered. <a href={DOCS} target="_blank" rel="noreferrer">How the two bases differ</a>
    </p>
    </fieldset>
  </details>;
}
