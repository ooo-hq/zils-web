'use client';

import { modelDisplayName } from '@/lib/model-name';
import { useEffect, useId, useState } from 'react';
import { baseComparison, channelSelection, poolSelection, trainingBase, type BaseConfig, type PoolSelection } from '@/lib/base-model';
import { BaseChannelChoice } from '@/components/base-channel-choice';

export function ModelPoolSelect({ apiUrl, modality, disabled, onChange, offerLatest = true }: { apiUrl?: string; modality: 'text' | 'images'; disabled?: boolean; /** False keeps the run on stable (a replacement run changes base through migration instead). */ offerLatest?: boolean; onChange: (selection: PoolSelection | null) => void }) {
  const id = useId();
  const [config, setConfig] = useState<BaseConfig>();
  const [error, setError] = useState('');
  const [pool, setPool] = useState('d3-mini');
  const [channel, setChannel] = useState<'stable' | 'latest'>('stable');
  useEffect(() => {
    if (!apiUrl) return;
    const controller = new AbortController();
    trainingBase(apiUrl, controller.signal).then(setConfig).catch(() => { if (!controller.signal.aborted) setError('Model availability could not be loaded. Reopen training to retry.'); });
    return () => controller.abort();
  }, [apiUrl]);
  useEffect(() => {
    if (!config) { onChange(null); return; }
    // Without a pools catalog, z3-mini's stable and latest channels are the choice.
    onChange(config.pools ? poolSelection(config, pool, channel, modality) : channelSelection(config, offerLatest ? channel : 'stable', modality));
  }, [config, pool, channel, modality, offerLatest, onChange]);
  if (error) return <p role="alert">{error}</p>;
  if (!config) return <p role="status">Checking model availability…</p>;
  if (!config.pools) {
    const comparison = offerLatest && modality === 'text' ? baseComparison(config) : null;
    return comparison ? <BaseChannelChoice value={channel} onChange={setChannel} comparison={comparison} disabled={disabled} /> : null;
  }
  const selected = config.pools[pool];
  return <fieldset disabled={disabled}>
    <label htmlFor={`${id}-pool`}>Model pool</label>
    <select id={`${id}-pool`} value={pool} onChange={event => { setPool(event.target.value); setChannel('stable'); }}>
      {Object.values(config.pools).map(entry => <option key={entry.id} value={entry.id} disabled={!['stable', 'latest'].some(c => poolSelection(config, entry.id, c as 'stable' | 'latest', modality))}>{modelDisplayName(entry.name)}{entry.parameters_billions ? ` · ${entry.parameters_billions}B` : ''}{!['stable', 'latest'].some(c => poolSelection(config, entry.id, c as 'stable' | 'latest', modality)) ? ' · unavailable' : ''}</option>)}
    </select>
    <label htmlFor={`${id}-channel`}>Base channel</label>
    <select id={`${id}-channel`} value={channel} onChange={event => setChannel(event.target.value as 'stable' | 'latest')}>
      {(['stable', 'latest'] as const).map(c => <option key={c} value={c} disabled={!poolSelection(config, pool, c, modality)}>{c === 'stable' ? 'Stable' : 'Latest'}{!poolSelection(config, pool, c, modality) ? ' · unavailable' : ''}</option>)}
    </select>
    <p>{modelDisplayName(selected?.channels[channel].name)} · {selected?.availability[channel].max_input_tokens.toLocaleString()} input tokens. The selected base stays fixed for this run.</p>
    {!poolSelection(config, pool, channel, modality) && <p role="status">This pool has no qualified {modality === 'images' ? 'image' : 'text'} training capacity available.</p>}
  </fieldset>;
}
