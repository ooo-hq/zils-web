'use client';

import { useEffect, useMemo, useState } from 'react';
import { SectionRow } from '@/components/site/section-row';
import Link from 'next/link';
import design from '@/components/redesign/redesign.module.css';
import {
  RETURN_BINS,
  buildWhyTags,
  classifyRiskTier,
  simulateMainnetShort,
  swingBlends,
  type LendingMarket,
  type LendingParams,
  type LiveSubnetRow,
  type ReplayRow,
  type ShowcaseData,
} from '@/lib/shorting';
import type { Feed } from '@/lib/shorting-ledger';
import type { LiveScoreResult } from '@/lib/shorting-server';
import { StreamingBoard, v4Archive } from './streaming-board';
import { matchedRows, type Stream } from '@/lib/shorting-streaming';
import { MarketBoard } from './market-board';
import s from './shorting.module.css';

type Mode = 'markets' | 'live' | 'replay' | 'history' | 'streaming';
type SortKey = 'squeeze_desc' | 'squeeze_asc' | 'drop_desc' | 'tao_desc';
type DetailTab = 'simulator' | 'inputs';

const fmtPct = (v: number, signed = false, digits = 1) =>
  `${signed && v > 0 ? '+' : ''}${v.toFixed(digits)}%`;

const fmtTao = (v: number, digits = 0) =>
  `${v.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits })} TAO`;

const fmtSignedTao = (v: number) =>
  `${v > 0 ? '+' : ''}${v.toLocaleString('en-US', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} TAO`;

const TIER_LABEL = {
  safe: 'Low squeeze risk',
  elevated: 'Moderate risk',
  danger: 'High squeeze risk',
} as const;

const archiveRoot = 'https://github.com/ooo-hq/zils-web/blob/shorting-data';

function TrackRecord({ feed, stream }: { feed?: Feed | null; stream?: Stream | null }) {
  if (!feed) return <p role="status">{feed === null ? 'Forecast history unavailable. Try again later.' : 'Loading forecasts…'}</p>;
  const v4Rounds = new Map(stream?.rounds.map(r => [r.block, r]));
  const models = {
    v3: 'V3', v3Box: 'V3 Box', challenger: 'Swing V2', custom: 'Radar V1',
    box: 'V1 Box', stock: 'Stock Zils', turnover: 'Turnover',
  };
  return (
    <div>
      <h2 className={s.h2}>Which subnets moved at least 10%?</h2>
      <p className={s.sectionLede}>
        Each daily forecast ranks pools with at least 1,000 TAO. We check the top 20 picks per method
        after 50,400 blocks. A hit means the closing price moved at least 10% in either direction.
        Missing or replaced subnets count as void. Daily windows overlap.
      </p>
      <div className={`${design.dataTableWrap} ${s.tableWrap}`}>
        <table className={`${design.dataTable} ${s.table}`}>
          <thead>
            <tr>
              <th>Forecast (UTC)</th><th>Scored / skipped</th><th>Settlement block</th><th>Streaming V4</th>
              {Object.values(models).map(label => <th key={label}>{label}</th>)}
              <th>Voids</th>
            </tr>
          </thead>
          <tbody>
            {feed.rounds.map(round => {
              const v4 = v4Rounds.get(round.block);
              const version = v4 && v4.date === round.date ? v4 : undefined;
              return (
              <tr key={round.date}>
                <td>
                  <a href={`${archiveRoot}/${round.date}.json`}>{round.date}</a>
                  {round.hasPicks && <> · <a href={`${archiveRoot}/${round.date}.picks.json`}>Picks</a></>}
                  {round.date === '2026-12-12' && ' · Launch snapshot'}
                </td>
                <td>
                  {round.count} / {round.skipped}
                  {!!round.brierCount && <div>Brier n = {round.brierCount}</div>}
                </td>
                <td>{round.scores
                  ? <a href={`${archiveRoot}/${round.date}.settled.json`}>{round.target.toLocaleString('en-US')} · Settled</a>
                  : `${round.target.toLocaleString('en-US')} · Pending`}</td>
                <td>
                  {version ? <>
                    <a href={`${v4Archive}/${round.date}.json`}>Step {version.version}</a>
                    {version.backfill && ' · Backfill'}
                    {version.score && round.scores ? <>
                      <div>{version.score.hits} / {version.score.evaluated}</div>
                      {version.score.brier != null && <div>Brier {version.score.brier.toFixed(4)}</div>}
                    </> : <div>Pending</div>}
                  </> : '—'}
                </td>
                {Object.keys(models).map(name => {
                  const score = round.scores?.find(item => item.name === name);
                  return (
                    <td key={name}>
                      <div>{score ? `${score.hits} / ${score.evaluated}` : '—'}</div>
                      {score?.brier != null && <div>Brier {score.brier.toFixed(4)}</div>}
                    </td>
                  );
                })}
                <td>{round.scores ? round.voids : '—'}</td>
              </tr>
            );})}
          </tbody>
        </table>
      </div>
      <p className={s.footnote}>
        Cells show hits / evaluated picks. The two-class Brier score covers all eligible pools with known outcomes.
        Lower is better. V3 averages Swing V2 with Radar V1’s combined drop and squeeze probability.
        V3 Box uses the outer return bands from V1 instead. Both use equal weights.
        Streaming V4 uses the same move rule as V1. Backfills use saved inputs and are excluded from live accuracy.
        Turnover ranks by weekly trading volume divided by pool depth.
        The launch snapshot predates daily collection. Manual rescoring never changes recorded picks.
      </p>
    </div>
  );
}

export function ShortingShowcase({
  data,
  liveApiConfigured,
  streaming,
}: {
  streaming: boolean;
  data: ShowcaseData;
  liveApiConfigured: boolean;
}) {
  const [feed, setFeed] = useState<Feed | null>();
  const published = feed?.latest.rows ?? data.live_subnets;
  const [mode, setMode] = useState<Mode>(streaming ? 'streaming' : 'markets');
  const [stream, setStream] = useState<Stream | null>();
  const [detailTab, setDetailTab] = useState<DetailTab>('simulator');
  const [showStock, setShowStock] = useState(false);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('squeeze_desc');
  const [selectedLiveNetuid, setSelectedLiveNetuid] = useState<number>(() => {
    const has127 = data.live_subnets.some((r) => r.netuid === 127);
    return has127 ? 127 : data.live_subnets[0].netuid;
  });

  // Lazy-loaded 444-case held-out backtest
  const [replayRows, setReplayRows] = useState<ReplayRow[] | null>(null);
  const [replayLoading, setReplayLoading] = useState(false);
  const [replayError, setReplayError] = useState<string | null>(null);
  const [selectedReplayId, setSelectedReplayId] = useState<string>('');

  // Live Zils API rescore overrides per netuid
  const [liveOverrides, setLiveOverrides] = useState<Record<number, LiveScoreResult>>({});
  const [scoringNetuid, setScoringNetuid] = useState<number | null>(null);
  const [scoreError, setScoreError] = useState<{ netuid: number; message: string } | null>(null);

  // Mainnet simulator & live Bittensor mainnet RPC
  const [notionalTao, setNotionalTao] = useState<number>(50);
  const [mainnetParams, setMainnetParams] = useState<LendingParams | null>(null);
  const [mainnetParamsError, setMainnetParamsError] = useState<string | null>(null);
  const [mainnetMarketState, setMainnetMarketState] = useState<{
    netuid: number;
    market: LendingMarket | null;
    error: string | null;
  } | null>(null);
  const [marketRefresh, setMarketRefresh] = useState(0);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    function update() {
      fetch('/api/shorting/streaming', { signal: controller.signal })
        .then(async res => {
          if (!res.ok) throw Error();
          const body = await res.json();
          if (!controller.signal.aborted) setStream(body);
        })
        .catch(() => { if (!controller.signal.aborted) setStream(null); });
      fetch('/api/shorting/history', { signal: controller.signal })
        .then(async res => {
          if (!res.ok) throw Error();
          const body = await res.json();
          if (!controller.signal.aborted) setFeed(body);
        })
        .catch(() => { if (!controller.signal.aborted) setFeed(old => old ?? null); });
      fetch('/api/shorting/mainnet', { signal: controller.signal })
        .then(async (res) => {
          const body = (await res.json()) as LendingParams & { error?: string };
          if (!res.ok) throw new Error(body.error || 'Mainnet RPC unavailable');
          if (controller.signal.aborted) return;
          setMainnetParams(body);
          setMainnetParamsError(null);
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) return;
          setMainnetParams(null);
          setMainnetParamsError(err instanceof Error ? err.message : 'Mainnet RPC unavailable');
        });
    }
    update();
    const interval = window.setInterval(update, 300000);
    return () => { controller.abort(); window.clearInterval(interval); };
  }, []);

  function handleSelectMode(nextMode: Mode) {
    setMainnetMarketState(null);
    setMode(nextMode);
    if (nextMode === 'streaming' || mode === 'streaming') {
      const url = new URL(window.location.href);
      if (nextMode === 'streaming') url.searchParams.set('view', 'streaming');
      else url.searchParams.delete('view');
      window.history.replaceState(window.history.state, '', url);
    }
    setScoreError(null);
    if (nextMode !== 'replay' || replayRows !== null || replayLoading) return;
    setReplayLoading(true);
    setReplayError(null);
    fetch('/shorting/replay-444.json')
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as { rows: ReplayRow[] };
        setReplayRows(json.rows);
        if (json.rows.length > 0) {
          const sn127 = json.rows.find((r) => r.netuid === 127);
          setSelectedReplayId((sn127 ?? json.rows[0]).id);
        }
      })
      .catch((err: unknown) => {
        setReplayError(err instanceof Error ? err.message : 'Failed to load replay cases');
      })
      .finally(() => {
        setReplayLoading(false);
      });
  }

  const mergedLiveRows = useMemo<LiveSubnetRow[]>(() => {
    return published.map((r) => {
      const ov = liveOverrides[r.netuid];
      if (!ov || ov.block_now < r.block_now) return r;
      return { ...ov, gamma: null };
    });
  }, [published, liveOverrides]);

  const quickPicks = useMemo(() => {
    const rows = mergedLiveRows;
    const safest = [...rows].sort((a, b) => a.custom.p_squeeze10 - b.custom.p_squeeze10)[0];
    const riskiest = [...rows].sort((a, b) => b.custom.p_squeeze10 - a.custom.p_squeeze10)[0];
    const zils = rows.find((r) => r.netuid === 127);
    const list: { label: string; netuid: number }[] = [];
    if (zils) list.push({ label: 'SN127 Zils', netuid: zils.netuid });
    if (safest) list.push({ label: `Safest (SN${safest.netuid})`, netuid: safest.netuid });
    if (riskiest) list.push({ label: `Highest risk (SN${riskiest.netuid})`, netuid: riskiest.netuid });
    return list;
  }, [mergedLiveRows]);

  const filteredLive = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = mergedLiveRows.filter(
      (r) => !q || r.name.toLowerCase().includes(q) || `sn${r.netuid}`.includes(q) || String(r.netuid) === q,
    );
    return list.sort((a, b) => {
      if (sort === 'squeeze_desc') return b.custom.p_squeeze10 - a.custom.p_squeeze10 || b.features.tao_in - a.features.tao_in;
      if (sort === 'squeeze_asc') return a.custom.p_squeeze10 - b.custom.p_squeeze10 || b.features.tao_in - a.features.tao_in;
      if (sort === 'drop_desc') return b.custom.p_drop10 - a.custom.p_drop10 || b.features.tao_in - a.features.tao_in;
      return b.features.tao_in - a.features.tao_in;
    });
  }, [mergedLiveRows, query, sort]);

  const filteredReplay = useMemo(() => {
    if (!replayRows) return [];
    const q = query.trim().toLowerCase();
    const list = replayRows.filter(
      (r) =>
        !q ||
        r.name.toLowerCase().includes(q) ||
        `sn${r.netuid}`.includes(q) ||
        String(r.netuid) === q ||
        `w${r.window}` === q,
    );
    return list.sort((a, b) => {
      if (sort === 'squeeze_desc') return b.custom.p_squeeze10 - a.custom.p_squeeze10 || b.features.tao_in - a.features.tao_in;
      if (sort === 'squeeze_asc') return a.custom.p_squeeze10 - b.custom.p_squeeze10 || b.features.tao_in - a.features.tao_in;
      if (sort === 'drop_desc') return b.custom.p_drop10 - a.custom.p_drop10 || b.features.tao_in - a.features.tao_in;
      return b.features.tao_in - a.features.tao_in;
    });
  }, [replayRows, query, sort]);

  const activeLive = useMemo(
    () => mergedLiveRows.find((r) => r.netuid === selectedLiveNetuid) ?? mergedLiveRows[0],
    [mergedLiveRows, selectedLiveNetuid],
  );

  const activeReplay = useMemo(
    () => (replayRows ? replayRows.find((r) => r.id === selectedReplayId) ?? replayRows[0] ?? null : null),
    [replayRows, selectedReplayId],
  );

  const activeItem = mode === 'live' ? activeLive : activeReplay;
  const activeNetuid = activeItem?.netuid ?? 127;
  const liveOverride = mode === 'live' && liveOverrides[activeNetuid]?.block_now === activeLive?.block_now ? liveOverrides[activeNetuid] : undefined;
  const checkingMarket = mode === 'live' && detailTab === 'simulator';
  const mainnetMarketLoading = checkingMarket && mainnetMarketState?.netuid !== activeNetuid;
  const mainnetMarket = checkingMarket && mainnetMarketState?.netuid === activeNetuid ? mainnetMarketState.market : null;
  const roomKnown = mainnetMarket?.exists && !mainnetMarket.is_dissolving && mainnetMarket.cap_room_tao != null;
  const marketDisabled = checkingMarket && (mainnetParams?.is_shorting_enabled === false || mainnetMarket?.is_dissolving || mainnetMarket?.exists === false);
  const mainnetMarketError = checkingMarket && mainnetMarketState?.netuid === activeNetuid ? mainnetMarketState.error : null;

  async function handleLiveScore(netuid: number) {
    if (!liveApiConfigured || scoringNetuid !== null) return;
    setScoringNetuid(netuid);
    setScoreError(null);
    try {
      const res = await fetch('/api/shorting/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ netuid, force: true }),
      });
      const body = (await res.json()) as LiveScoreResult & { error?: string };
      if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
      if (body.netuid !== netuid || !body.block_now || !body.features) throw new Error('Missing mainnet inputs.');
      if (body.market) setMainnetMarketState({ netuid, market: body.market, error: null });
      setLiveOverrides((prev) => ({ ...prev, [netuid]: body }));
    } catch (err: unknown) {
      setScoreError({ netuid, message: err instanceof Error ? err.message : 'Live Zils scoring failed.' });
    } finally {
      setScoringNetuid(null);
    }
  }

  useEffect(() => {
    if (!checkingMarket) return;
    const controller = new AbortController();
    let timer: number;
    async function check() {
      try {
        const res = await fetch(`/api/shorting/mainnet?netuid=${activeNetuid}`, {
          signal: controller.signal, cache: 'no-store',
        });
        const body = (await res.json()) as LendingMarket & { error?: string };
        if (!res.ok || body.netuid !== activeNetuid) throw new Error(body.error || 'Market check failed');
        if (!controller.signal.aborted) setMainnetMarketState({ netuid: activeNetuid, market: body, error: null });
      } catch (err) {
        if (!controller.signal.aborted) setMainnetMarketState({
          netuid: activeNetuid, market: null, error: err instanceof Error ? err.message : 'Mainnet unavailable.',
        });
      }
      if (!controller.signal.aborted) timer = window.setTimeout(check, 60000);
    }
    void check();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [activeNetuid, checkingMarket, marketRefresh]);

  function handleCopy(key: string, text: string) {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1800);
    });
  }

  function openSubnet(id: number) {
    setSelectedLiveNetuid(id);
    setQuery('');
    setDetailTab('simulator');
    handleSelectMode('live');
  }

  const cutoffs = data.meta.risk_cutoffs;
  const activeTier = activeItem ? classifyRiskTier(activeItem.custom.p_squeeze10, cutoffs) : 'elevated';
  const whyTags = activeItem ? buildWhyTags(activeItem.features).slice(0, 3) : [];
  const sim = activeItem
    ? simulateMainnetShort(notionalTao, activeItem.features, activeItem.custom, mainnetParams?.cover_multiple ?? 4.0, {
        maxShortSharePct: mainnetParams?.max_short_share_pct,
        liveCapRoomTao: mainnetMarket?.exists ? mainnetMarket.cap_room_tao : undefined,
        minNotionalTao: mainnetParams?.min_notional_tao,
      })
    : null;
  const liveSpecVersion = mainnetParams?.spec_version ?? '—';
  const liveDurationDays = mainnetParams?.max_short_duration_days ?? 7;
  const liveMinNotional = mainnetParams?.min_notional_tao ?? 10;

  const maxBinProb = useMemo(() => {
    if (!activeItem) return 0.4;
    let mx = 0.25;
    for (const b of RETURN_BINS) {
      mx = Math.max(mx, activeItem.custom.return_band_probs[b.key] ?? 0);
      if (showStock) mx = Math.max(mx, activeItem.stock.return_band_probs[b.key] ?? 0);
    }
    return mx;
  }, [activeItem, showStock]);

  const curlSnippet = `curl -s https://api.zils.ai/v1/systemone \\
  -H "Authorization: Bearer $ZILS_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${data.meta.model_id}",
    "state": { "subnet": { "netuid": ${activeNetuid}, "name": ${JSON.stringify(activeItem?.name ?? 'Zils').replaceAll("'", "\\u0027")} }, "...": "on-chain features" },
    "questions": {
      "subnet-short-squeeze10": { "type": "noul", "instructions": "Will this Bittensor subnet alpha token squeeze upward by 10% or more over the next 7 days?" },
      "subnet-short-drop10": { "type": "noul", "instructions": "Will this Bittensor subnet alpha token drop by 10% or more over the next 7 days?" }
    }
  }'`;

  const v4 = mode === 'live' && !liveOverride && feed && stream
    ? matchedRows(stream, feed.latest)?.find(r => r.id === activeNetuid) : null;
  const swing = mode === 'live' && !liveOverride
    ? feed?.latest.rows.find(row => row.netuid === activeNetuid)?.challenger : null;
  const blends = swing && activeLive ? swingBlends(activeLive.custom, swing.probability) : null;
  const replayOutcome = mode === 'replay' && activeReplay ? activeReplay.outcome : null;

  return (
    <>
      <header className={design.subHero}>
        <div>
          <h1>Bittensor shorting radar</h1>
          <p className={design.subMeta}>
            {mainnetParams
              ? `Mainnet V${mainnetParams.spec_version} · Shorts ${mainnetParams.is_shorting_enabled ? 'enabled' : 'disabled'} · ${mainnetParams.cover_multiple}× cover · ${mainnetParams.max_short_share_pct}% cap`
              : mainnetParamsError ? 'Mainnet settings unavailable' : 'Checking mainnet settings…'}
          </p>
        </div>
        <div>
          <p className={design.subHeroLead}>
            Compare open shorts and remaining capacity with weekly price forecasts for {published.length} subnets.
          </p>
          <p className={design.subMeta}>
            {feed ? `Forecast date ${feed.latest.date} UTC` : 'Launch snapshot · 12 December 2026'}
          </p>
        </div>
      </header>

      <section className={s.scannerWrap} aria-label="Subnet shorting scanner">
        <div className={s.toolbar}>
          <div className={s.modeTabs} role="tablist" aria-label="Dataset view">
            <button type="button" role="tab" className={`${design.anchorLink} ${s.modeTab}`} aria-selected={mode === 'markets'}
              data-active={mode === 'markets'} onClick={() => handleSelectMode('markets')}>
              Short activity
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'live'}
              data-active={mode === 'live'}
              className={`${design.anchorLink} ${s.modeTab}`}
              onClick={() => handleSelectMode('live')}
            >
              Mainnet ({published.length})
            </button>
            <button type="button" role="tab" className={`${design.anchorLink} ${s.modeTab}`} aria-selected={mode === 'streaming'}
              data-active={mode === 'streaming'} onClick={() => handleSelectMode('streaming')}>
              Streaming V4
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'replay'}
              data-active={mode === 'replay'}
              className={`${design.anchorLink} ${s.modeTab}`}
              onClick={() => handleSelectMode('replay')}
            >
              Held-out backtest ({data.meta.n_replay_cases})
            </button>
            <button type="button" role="tab" className={`${design.anchorLink} ${s.modeTab}`} aria-selected={mode === 'history'}
              data-active={mode === 'history'} onClick={() => handleSelectMode('history')}>
              Track record
            </button>
          </div>

          {mode === 'live' && (
            <div className={s.quickBar}>
              {quickPicks.map((qp) => (
                <button
                  key={qp.label}
                  type="button"
                  className={s.quickLink}
                  data-active={selectedLiveNetuid === qp.netuid}
                  onClick={() => setSelectedLiveNetuid(qp.netuid)}
                >
                  {qp.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {mode === 'markets' ? (
          <MarketBoard forecast={feed?.latest} amount={notionalTao} onAmount={setNotionalTao} onOpen={openSubnet} />
        ) : mode === 'streaming' ? (
          <StreamingBoard stream={stream} feed={feed} onOpen={openSubnet} onHistory={() => handleSelectMode('history')} />
        ) : mode === 'history' ? <TrackRecord feed={feed} stream={stream} /> : (
        <div className={s.workbench}>
          <aside className={s.rail} aria-label="Subnet list">
            <div className={s.railControls}>
              <input
                type="search"
                className={s.input}
                placeholder={mode === 'live' ? 'Filter by SN# or name…' : 'Filter by SN#, name, or w10..w13…'}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Filter subnets"
              />
              <select
                className={s.select}
                value={sort}
                onChange={(e) => setSort(e.target.value as SortKey)}
                aria-label="Sort subnets"
              >
                <option value="squeeze_desc">Highest squeeze risk</option>
                <option value="squeeze_asc">Lowest squeeze risk</option>
                <option value="drop_desc">Biggest ≥10% drop risk</option>
                <option value="tao_desc">Deepest TAO pool</option>
              </select>
            </div>

            <div className={s.list}>
              {mode === 'live' ? (
                filteredLive.map((row) => {
                  const tier = classifyRiskTier(row.custom.p_squeeze10, cutoffs);
                  const tierClass = tier === 'safe' ? s.tierSafe : tier === 'danger' ? s.tierDanger : s.tierElevated;
                  return (
                    <button
                      key={row.netuid}
                      type="button"
                      className={s.rowBtn}
                      data-selected={row.netuid === activeLive?.netuid}
                      onClick={() => setSelectedLiveNetuid(row.netuid)}
                    >
                      <div className={s.rowLeft}>
                        <div className={s.rowTitle}>
                          <span className={s.rowNid}>SN{row.netuid}</span>
                          <span className={s.rowName}>{row.name}</span>
                        </div>
                        <span className={s.rowSub}>{fmtTao(row.features.tao_in)}</span>
                      </div>
                      <span className={`${s.tierChip} ${tierClass}`}>{(row.custom.p_squeeze10 * 100).toFixed(1)}%</span>
                    </button>
                  );
                })
              ) : replayError ? (
                <div className={`${s.railMsg} ${s.errorText}`}>{replayError}</div>
              ) : replayLoading ? (
                <div className={s.railMsg}>Loading 444 held-out weeks…</div>
              ) : (
                filteredReplay.map((row) => {
                  const tierClass =
                    row.risk_tier === 'safe' ? s.tierSafe : row.risk_tier === 'danger' ? s.tierDanger : s.tierElevated;
                  return (
                    <button
                      key={row.id}
                      type="button"
                      className={s.rowBtn}
                      data-selected={row.id === activeReplay?.id}
                      onClick={() => setSelectedReplayId(row.id)}
                    >
                      <div className={s.rowLeft}>
                        <div className={s.rowTitle}>
                          <span className={s.rowNid}>
                            SN{row.netuid} W{row.window}
                          </span>
                          <span className={s.rowName}>{row.name}</span>
                        </div>
                        <span className={s.rowSub}>Actual {fmtPct(row.outcome.fwd_ret_7d_pct, true)}</span>
                      </div>
                      <span className={`${s.tierChip} ${tierClass}`}>{(row.custom.p_squeeze10 * 100).toFixed(1)}%</span>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {activeItem && sim && (
            <div className={s.stage}>
              <div className={s.subnetHead}>
                <div>
                  <div className={s.subnetTitleRow}>
                    <h2 className={s.subnetTitle}>
                      <span className={s.subnetNid}>SN{activeItem.netuid}</span> {activeItem.name}
                    </h2>
                    <span
                      className={`${s.tierChip} ${
                        activeTier === 'safe' ? s.tierSafe : activeTier === 'danger' ? s.tierDanger : s.tierElevated
                      }`}
                    >
                      {TIER_LABEL[activeTier]}
                    </span>
                  </div>
                  <p className={s.subnetMeta}>
                    {mode === 'live'
                      ? `Pool rank #${activeItem.features.pool_tao_rank} of ${activeItem.features.total_dynamic_subnets} · ${liveOverride ? 'finalized' : 'snapshot'} block ${activeItem.block_now.toLocaleString('en-US')}`
                      : `Held-out window ${activeReplay?.window} · blocks ${activeReplay?.block_now.toLocaleString('en-US')}–${activeReplay?.block_next.toLocaleString('en-US')}`}
                    {whyTags.length > 0 && ` · ${whyTags.map((t) => t.text).join(' · ')}`}
                  </p>
                </div>

                {mode === 'live' && liveApiConfigured && (
                  <button
                    type="button"
                    className={s.actionBtn}
                    disabled={scoringNetuid !== null}
                    onClick={() => handleLiveScore(activeItem.netuid)}
                  >
                    {scoringNetuid === activeItem.netuid ? 'Scoring…' : 'Rescore live'}
                  </button>
                )}
              </div>

              {swing && blends && (
                <p className={s.inlineNote}>
                  Estimated chance of a move of at least 10% either way<br />
                  Swing model · {fmtPct(swing.probability * 100)} · V3 · {fmtPct(blends.v3 * 100)} · V3 Box · {fmtPct(blends.v3Box * 100)}
                  {activeItem.features.tao_in < 1000 && ' · Below the 1,000 TAO evaluation threshold'}
                </p>
              )}
              {v4 && <p className={s.inlineNote}>
                Streaming V4 · {fmtPct(v4.move * 100)} move · {fmtPct(v4.drop * 100)} drop · {fmtPct(v4.squeeze * 100)} squeeze
                {stream?.latest.backfill && ' · Backfill'}
              </p>}
              {liveOverride && (
                <p role="status" className={s.inlineNote}>
                  Scored {new Date(liveOverride.scored_at).toUTCString()} · {liveOverride.cached ? 'Cached result' : 'Mainnet inputs'} · TaoStats splits unavailable
                </p>
              )}
              {mode === 'live' && scoreError?.netuid === activeNetuid && (
                <p role="alert" className={`${s.inlineNote} ${s.errorText}`}>{scoreError.message} Previous score still shown.</p>
              )}

              <div className={s.metricsStrip}>
                <div className={s.metric}>
                  <div className={s.metricLabel}>Squeeze ≥ +10%</div>
                  <div className={`${s.metricVal} ${activeTier === 'danger' ? s.valDanger : ''}`}>
                    {(activeItem.custom.p_squeeze10 * 100).toFixed(1)}%
                  </div>
                </div>
                <div className={s.metric}>
                  <div className={s.metricLabel}>Drop ≥ 10%</div>
                  <div className={s.metricVal}>{(activeItem.custom.p_drop10 * 100).toFixed(1)}%</div>
                </div>
                <div className={s.metric}>
                  <div className={s.metricLabel}>Est. 7d short P&amp;L</div>
                  <div className={s.metricVal}>{fmtPct(activeItem.custom.exp_short_pnl_pct, true)}</div>
                </div>
                <div className={s.metric}>
                  <div className={s.metricLabel}>{replayOutcome ? 'Actual 7d move' : 'Pool depth'}</div>
                  <div className={s.metricVal}>
                    {replayOutcome ? fmtPct(replayOutcome.fwd_ret_7d_pct, true) : fmtTao(activeItem.features.tao_in)}
                  </div>
                </div>
              </div>

              <div className={s.chartPanel}>
                <div className={s.chartHead}>
                  <div>
                    <h3 className={s.panelTitle}>7-day return forecast</h3>
                    <p className={s.panelSub}>Left bins profit a short; rightmost bin is a +10% squeeze.</p>
                  </div>
                  <div className={s.chartControls}>
                    <button
                      type="button"
                      className={s.toggleBtn}
                      aria-pressed={showStock}
                      data-active={showStock}
                      onClick={() => setShowStock((v) => !v)}
                    >
                      {showStock ? 'Hide stock baseline' : 'Compare stock'}
                    </button>
                  </div>
                </div>

                <div
                  className={s.chartGrid}
                  role="img"
                  aria-label={`11-bin 7-day return forecast for SN${activeItem.netuid}`}
                >
                  {RETURN_BINS.map((b) => {
                    const pCustom = activeItem.custom.return_band_probs[b.key] ?? 0;
                    const pStock = activeItem.stock.return_band_probs[b.key] ?? 0;
                    const hCustom = Math.max(2, Math.round((pCustom / maxBinProb) * 100));
                    const hStock = Math.max(2, Math.round((pStock / maxBinProb) * 100));
                    const isActual = replayOutcome?.actual_bin === b.key;
                    return (
                      <div
                        key={b.key}
                        className={s.barCol}
                        title={`${b.label}: Custom ${(pCustom * 100).toFixed(1)}% · Stock ${(pStock * 100).toFixed(1)}%`}
                      >
                        {isActual && <span className={s.barActual}>Actual</span>}
                        <span className={s.barPct}>{(pCustom * 100).toFixed(0)}%</span>
                        <div className={s.barTrack}>
                          <div
                            className={s.barCustom}
                            data-zone={b.zone}
                            data-solo={!showStock}
                            style={{ height: `${hCustom}%` }}
                          />
                          {showStock && <div className={s.barStock} style={{ height: `${hStock}%` }} />}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className={s.barLabels}>
                  {RETURN_BINS.map((b) => (
                    <span
                      key={b.key}
                      className={`${s.barLabel} ${replayOutcome?.actual_bin === b.key ? s.barLabelActual : ''}`}
                    >
                      {b.short}
                    </span>
                  ))}
                </div>
                <div className={s.zoneRow}>
                  <span>Shorts profit</span>
                  <span>Flat</span>
                  <span>Squeeze</span>
                </div>
              </div>

              <div className={s.detailPanel}>
                <div className={s.detailHeader}>
                  <div className={s.subTabs} role="tablist" aria-label="Subnet details">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={detailTab === 'simulator'}
                      data-active={detailTab === 'simulator'}
                      className={s.subTab}
                      onClick={() => setDetailTab('simulator')}
                    >
                      Short simulator
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={detailTab === 'inputs'}
                      data-active={detailTab === 'inputs'}
                      className={s.subTab}
                      onClick={() => { setMainnetMarketState(null); setDetailTab('inputs'); }}
                    >
                      On-chain inputs
                    </button>
                  </div>

                  {mode === 'live' && detailTab === 'simulator' && (
                    <button
                      type="button"
                      className={s.actionBtn}
                      disabled={mainnetMarketLoading}
                      onClick={() => { setMainnetMarketState(null); setMarketRefresh(n => n + 1); }}
                    >
                      {mainnetMarketLoading ? `Checking SN${activeItem.netuid}…` : `Refresh SN${activeItem.netuid} market`}
                    </button>
                  )}
                </div>

                {detailTab === 'simulator' ? (
                  <div className={s.detailBody}>
                    <div className={s.simControls}>
                      <label htmlFor="shorting-notional" className={s.simLabel}>
                        Short notional (TAO)
                      </label>
                      <input
                        id="shorting-notional"
                        type="number"
                        min={liveMinNotional}
                        max={10000}
                        step="any"
                        className={s.simInput}
                        value={notionalTao}
                        onChange={(e) => setNotionalTao(Number(e.target.value) || liveMinNotional)}
                      />
                      <span className={s.simHint}>
                        {mainnetParams ? `${liveDurationDays}d max · ${liveMinNotional} TAO min` : 'Protocol settings unverified · illustrative only'}
                      </span>
                    </div>

                    <dl className={s.dlGrid}>
                      <div className={s.dlRow}>
                        <dt>Collateral ({(sim.coverMultiple - 1).toFixed(0)}×)</dt>
                        <dd>{fmtTao(sim.userCollateralTao, 1)}</dd>
                      </div>
                      <div className={s.dlRow}>
                        <dt>7d carry + fee ({sim.carry7dPct.toFixed(2)}%)</dt>
                        <dd>-{fmtTao(sim.carry7dTao, 2)}</dd>
                      </div>
                      <div className={s.dlRow}>
                        <dt>Available short room</dt>
                        <dd>{mode === 'replay' ? 'Historical example' : marketDisabled ? 'Unavailable'
                          : mainnetMarketLoading ? 'Checking…' : roomKnown ? fmtTao(sim.maxLaunchCapTao, 4) : 'Unknown'}</dd>
                      </div>
                      <div className={s.dlRow}>
                        <dt>Expected 7d P&amp;L</dt>
                        <dd>
                          {fmtSignedTao(sim.expectedPnlTao)} ({fmtPct(sim.expectedRoePct, true)} ROE)
                        </dd>
                      </div>
                      <div className={s.dlRow}>
                        <dt>If alpha drops -20%</dt>
                        <dd>{fmtSignedTao(sim.drop20PnlTao)}</dd>
                      </div>
                      <div className={s.dlRow}>
                        <dt>If alpha squeezes +30%</dt>
                        <dd>{fmtSignedTao(sim.squeeze30PnlTao)}</dd>
                      </div>
                    </dl>

                    {marketDisabled && <p className={s.capWarn}>This market is closed to new shorts.</p>}
                    {!marketDisabled && roomKnown && sim.exceedsLaunchCap && (
                      <p className={s.capWarn} role="status">
                        Exceeds available room of {fmtTao(sim.maxLaunchCapTao, 4)}. Simulation only.
                      </p>
                    )}
                    {mode === 'live' && !marketDisabled && !roomKnown && !mainnetMarketLoading &&
                      <p className={s.capWarn}>Capacity unverified. Simulation only.</p>}
                    {sim.notionalTao !== notionalTao && <p className={s.capWarn}>Simulation uses {fmtTao(sim.notionalTao, 4)} within the allowed input range.</p>}
                    {mainnetMarket && (
                      <p className={s.marketNote}>
                        {mainnetMarket.exists
                          ? `Live Mainnet SN${mainnetMarket.netuid} (${mainnetMarket.latency_ms} ms): pool ${fmtTao(mainnetMarket.pool_tao ?? 0, 1)}, cap room ${fmtTao(mainnetMarket.cap_room_tao ?? 0, 4)}, base APR ${mainnetMarket.base_rate_pct}%, open shorts ${fmtTao(mainnetMarket.short_proceeds_total_tao ?? 0, 1)}.`
                          : `Live Mainnet SN${mainnetMarket.netuid} (${mainnetMarket.latency_ms} ms): no active lending market.`}
                      </p>
                    )}
                    {mainnetMarketError && <p className={`${s.inlineNote} ${s.errorText}`}>{mainnetMarketError}</p>}
                  </div>
                ) : (
                  <div className={s.detailBody}>
                    <dl className={s.dlGrid}>
                      <div className={s.dlRow}>
                        <dt>Pool TAO &amp; 7d turnover</dt>
                        <dd>
                          {fmtTao(activeItem.features.tao_in)} ({activeItem.features.vol_to_pool_ratio.toFixed(2)}×)
                        </dd>
                      </div>
                      <div className={s.dlRow}>
                        <dt>Est. burn APR</dt>
                        <dd>{activeItem.features.est_short_apr_pct.toFixed(0)}%</dd>
                      </div>
                      <div className={s.dlRow}>
                        <dt>Trailing 7d return / flow</dt>
                        <dd>
                          {fmtPct(activeItem.features.trailing_7d_return_pct, true)} /{' '}
                          {fmtPct(activeItem.features.trailing_7d_tao_flow_pct, true)}
                        </dd>
                      </div>
                      <div className={s.dlRow}>
                        <dt>Spot vs. moving price</dt>
                        <dd>{fmtPct(activeItem.features.spot_vs_moving_pct, true)}</dd>
                      </div>
                      <div className={s.dlRow}>
                        <dt>Age &amp; bottom rank</dt>
                        <dd>
                          {Math.round(activeItem.features.age_days)}d · #{activeItem.features.mp_rank_from_bottom}
                        </dd>
                      </div>
                      <div className={s.dlRow}>
                        <dt>Owner alpha (7d chg)</dt>
                        <dd>
                          {activeItem.features.owner_share_of_alpha_out_pct.toFixed(1)}% (
                          {activeItem.features.owner_stake_7d_change_pct == null
                            ? 'n/a'
                            : fmtPct(activeItem.features.owner_stake_7d_change_pct, true)}
                          )
                        </dd>
                      </div>
                      <div className={s.dlRow}>
                        <dt>Validator baskets</dt>
                        <dd>
                          {fmtTao(activeItem.features.basket_spot_tao)} ({activeItem.features.basket_count})
                        </dd>
                      </div>
                      <div className={s.dlRow}>
                        <dt>Top-5 coldkeys / UID-0 burn</dt>
                        <dd>
                          {activeItem.features.top5_ck_alpha_share == null
                            ? 'n/a'
                            : `${(activeItem.features.top5_ck_alpha_share * 100).toFixed(0)}%`}{' '}
                          /{' '}
                          {activeItem.features.uid0_inc_share == null
                            ? 'n/a'
                            : `${(activeItem.features.uid0_inc_share * 100).toFixed(0)}%`}
                        </dd>
                      </div>
                    </dl>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
        )}
      </section>

      <SectionRow label="Held-out backtest" note="444 future subnet-weeks · windows 10–13" />
      <section className={s.evidence}>
        <div className={s.evidenceIntro}>
          <div>
            <h2 className={s.h2}>Separates tail risk, not direction</h2>
            <p className={s.sectionLede}>
              Tested out-of-sample on 444 future subnet-weeks (excludes root, pools under 1,000 TAO, missing prior week,
              and 9 deregistered cases). Tail-risk AUC matches tuned tabular baselines; 7-day direction stays near 0.51.
            </p>
          </div>
          <div className={s.summaryStats}>
            <div>
              <div className={s.summaryVal}>~7×</div>
              <div className={s.summaryLabel}>Squeeze separation (2.3% vs 15.7%)</div>
            </div>
            <div>
              <div className={s.summaryVal}>0.69 / 0.71</div>
              <div className={s.summaryLabel}>Squeeze &amp; drop AUC</div>
            </div>
            <div>
              <div className={s.summaryVal}>0.508</div>
              <div className={s.summaryLabel}>Direction AUC (coin flip)</div>
            </div>
          </div>
        </div>

        <div className={s.twoCol}>
          <div className={`${design.dataTableWrap} ${s.tableWrap}`}>
            <table className={`${design.dataTable} ${s.table}`}>
              <thead>
                <tr>
                  <th>Risk bucket</th>
                  <th className={s.numCol}>n</th>
                  <th className={s.numCol}>Squeezed ≥10%</th>
                  <th className={s.numCol}>Dropped ≥10%</th>
                  <th className={s.numCol}>Worst 7d</th>
                </tr>
              </thead>
              <tbody>
                {data.stratification.map((b) => (
                  <tr key={b.label} className={b.label.startsWith('Danger') ? s.rowHighlight : undefined}>
                    <td>{b.label}</td>
                    <td className={s.numCol}>{b.n}</td>
                    <td className={s.numCol}>{b.squeeze_rate.toFixed(1)}%</td>
                    <td className={s.numCol}>{b.drop10_rate.toFixed(1)}%</td>
                    <td className={s.numCol}>{b.worst_trade.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={`${design.dataTableWrap} ${s.tableWrap}`}>
            <table className={`${design.dataTable} ${s.table}`}>
              <thead>
                <tr>
                  <th>Model (n=444)</th>
                  <th className={s.numCol}>Squeeze</th>
                  <th className={s.numCol}>Drop</th>
                  <th className={s.numCol}>Direction</th>
                  <th className={s.numCol}>11-bin NLL</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Stock zils-shared</td>
                  <td className={s.numCol}>0.459</td>
                  <td className={s.numCol}>0.569</td>
                  <td className={s.numCol}>0.473</td>
                  <td className={s.numCol}>2.979</td>
                </tr>
                <tr className={s.rowHighlight}>
                  <td>Custom SN127 adapter</td>
                  <td className={s.numCol}>0.690</td>
                  <td className={s.numCol}>0.710</td>
                  <td className={s.numCol}>0.508</td>
                  <td className={s.numCol}>2.185</td>
                </tr>
                <tr>
                  <td>Tuned LogReg</td>
                  <td className={s.numCol}>0.695</td>
                  <td className={s.numCol}>0.717</td>
                  <td className={s.numCol}>0.557</td>
                  <td className={s.numCol}>—</td>
                </tr>
                <tr>
                  <td>GBDT</td>
                  <td className={s.numCol}>0.642</td>
                  <td className={s.numCol}>0.691</td>
                  <td className={s.numCol}>0.563</td>
                  <td className={s.numCol}>—</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <SectionRow label="Model & API" note="Open-tier adapter on api.zils.ai" />
      <section className={s.provenance}>
        <div className={s.twoCol}>
          <div className={s.provCol}>
            <div className={s.copyRow}>
              <h3 className={s.panelTitle}>Adapter provenance</h3>
              <button type="button" className={s.toggleBtn} onClick={() => handleCopy('model', data.meta.model_id)}>
                {copiedKey === 'model' ? 'Copied ID' : 'Copy model ID'}
              </button>
            </div>
            <dl className={s.dlSingle}>
              <div className={s.dlRow}>
                <dt>Base &amp; tier</dt>
                <dd>
                  {data.meta.base_model} · --tier {data.meta.tier} (free)
                </dd>
              </div>
              <div className={s.dlRow}>
                <dt>SN127 training time</dt>
                <dd>{data.meta.train_minutes} minutes</dd>
              </div>
              <div className={s.dlRow}>
                <dt>Split (train / cal / test)</dt>
                <dd>813 / 233 / 444 subnet-weeks</dd>
              </div>
              <div className={s.dlRow}>
                <dt>Mainnet protocol</dt>
                <dd>pallet-lending (Mainnet V{liveSpecVersion})</dd>
              </div>
            </dl>
            <div className={s.ctaRow}>
              <Link href="/train" className={design.btnPrimary}>
                Train your own adapter
              </Link>
              <Link href="/z3" className={design.btnSecondary}>
                Explore z3 models
              </Link>
            </div>
          </div>

          <div className={s.provCol}>
            <div className={s.copyRow}>
              <h3 className={s.panelTitle}>Call via API</h3>
              <button type="button" className={s.toggleBtn} onClick={() => handleCopy('curl', curlSnippet)}>
                {copiedKey === 'curl' ? 'Copied' : 'Copy curl'}
              </button>
            </div>
            <pre className={s.codeBlock}>{curlSnippet}</pre>
          </div>
        </div>

        <p className={s.footnote}>
          Research showcase only, not financial advice. Pre-scored features come from archive block{' '}
          {(feed?.latest.block ?? data.meta.live_snapshot_block).toLocaleString('en-US')}. Rescore live refreshes only the selected subnet
          using finalized mainnet data and the prior week’s archive. Market checks read Bittensor Mainnet V{liveSpecVersion}. Release 505/506 lifted the UID-0 burn emission penalty and introduced
          Matured Root Stake, so post-upgrade regime shifts are not yet in the pre-505 training windows.
        </p>
      </section>
    </>
  );
}
