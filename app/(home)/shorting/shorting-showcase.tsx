'use client';

import { useEffect, useMemo, useState } from 'react';
import { SectionRow } from '@/components/site/section-row';
import { SiteButton } from '@/components/site/site-button';
import {
  RETURN_BINS,
  buildVerdict,
  buildWhyTags,
  classifyRiskTier,
  simulateMainnetShort,
  type LendingMarket,
  type LendingParams,
  type LiveSubnetRow,
  type ReplayRow,
  type ShortingScore,
  type ShowcaseData,
} from '@/lib/shorting';
import s from './shorting.module.css';

type Mode = 'live' | 'replay';
type SortKey = 'squeeze_desc' | 'squeeze_asc' | 'drop_desc' | 'tao_desc';

interface LiveOverride {
  scored_at: string;
  cached: boolean;
  custom: ShortingScore;
  stock: ShortingScore;
}

const fmtPct = (v: number, signed = false, digits = 1) =>
  `${signed && v > 0 ? '+' : ''}${v.toFixed(digits)}%`;

const fmtTao = (v: number, digits = 0) =>
  `${v.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits })} TAO`;

const fmtSignedTao = (v: number) =>
  `${v > 0 ? '+' : ''}${v.toLocaleString('en-US', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} TAO`;

export function ShortingShowcase({
  data,
  liveApiConfigured,
}: {
  data: ShowcaseData;
  liveApiConfigured: boolean;
}) {
  const [mode, setMode] = useState<Mode>('live');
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
  const [liveOverrides, setLiveOverrides] = useState<Record<number, LiveOverride>>({});
  const [scoringNetuid, setScoringNetuid] = useState<number | null>(null);
  const [scoreError, setScoreError] = useState<string | null>(null);

  // Mainnet simulator & live Bittensor mainnet RPC
  const [notionalTao, setNotionalTao] = useState<number>(50);
  const [mainnetParams, setMainnetParams] = useState<LendingParams | null>(null);
  const [mainnetParamsError, setMainnetParamsError] = useState<string | null>(null);
  const [mainnetMarketState, setMainnetMarketState] = useState<{
    netuid: number;
    market: LendingMarket | null;
    error: string | null;
  } | null>(null);
  const [mainnetMarketLoading, setMainnetMarketLoading] = useState(false);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Fetch live Bittensor Mainnet pallet-lending params once on mount
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/shorting/mainnet', { signal: controller.signal })
      .then(async (res) => {
        const body = (await res.json()) as LendingParams & { error?: string };
        if (!res.ok) throw new Error(body.error || 'Mainnet RPC unavailable');
        setMainnetParams(body);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setMainnetParamsError(err instanceof Error ? err.message : 'Mainnet RPC unavailable');
      });
    return () => controller.abort();
  }, []);

  function handleSelectMode(nextMode: Mode) {
    setMode(nextMode);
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
    return data.live_subnets.map((r) => {
      const ov = liveOverrides[r.netuid];
      if (!ov) return r;
      return { ...r, scored_at: ov.scored_at, custom: ov.custom, stock: ov.stock };
    });
  }, [data.live_subnets, liveOverrides]);

  const quickPicks = useMemo(() => {
    const rows = mergedLiveRows;
    const safest = [...rows].sort((a, b) => a.custom.p_squeeze10 - b.custom.p_squeeze10)[0];
    const riskiest = [...rows].sort((a, b) => b.custom.p_squeeze10 - a.custom.p_squeeze10)[0];
    const biggestGap = [...rows].sort(
      (a, b) =>
        Math.abs(b.stock.p_squeeze10 - b.custom.p_squeeze10) - Math.abs(a.stock.p_squeeze10 - a.custom.p_squeeze10),
    )[0];
    const deepest = [...rows].sort((a, b) => b.features.tao_in - a.features.tao_in)[0];
    const zils = rows.find((r) => r.netuid === 127);
    const list: { label: string; netuid: number }[] = [];
    if (zils) list.push({ label: `SN127 ${zils.name}`, netuid: zils.netuid });
    if (safest) list.push({ label: `Safest · SN${safest.netuid} ${safest.name}`, netuid: safest.netuid });
    if (riskiest) list.push({ label: `Top trap · SN${riskiest.netuid} ${riskiest.name}`, netuid: riskiest.netuid });
    if (biggestGap && biggestGap.netuid !== riskiest?.netuid) {
      list.push({ label: `Stock miss · SN${biggestGap.netuid} ${biggestGap.name}`, netuid: biggestGap.netuid });
    }
    if (deepest) list.push({ label: `Deepest · SN${deepest.netuid} ${deepest.name}`, netuid: deepest.netuid });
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
  const mainnetMarket = mainnetMarketState?.netuid === activeNetuid ? mainnetMarketState.market : null;
  const mainnetMarketError = mainnetMarketState?.netuid === activeNetuid ? mainnetMarketState.error : null;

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
      const body = (await res.json()) as LiveOverride & { error?: string };
      if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
      setLiveOverrides((prev) => ({ ...prev, [netuid]: body }));
    } catch (err: unknown) {
      setScoreError(err instanceof Error ? err.message : 'Live Zils scoring failed.');
    } finally {
      setScoringNetuid(null);
    }
  }

  async function handleCheckMainnetMarket(netuid: number) {
    setMainnetMarketLoading(true);
    setMainnetMarketState(null);
    try {
      const res = await fetch(`/api/shorting/mainnet?netuid=${netuid}`);
      const body = (await res.json()) as LendingMarket & { error?: string };
      if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
      setMainnetMarketState({ netuid, market: body, error: null });
    } catch (err: unknown) {
      setMainnetMarketState({
        netuid,
        market: null,
        error: err instanceof Error ? err.message : 'Could not reach mainnet RPC.',
      });
    } finally {
      setMainnetMarketLoading(false);
    }
  }

  function handleCopy(key: string, text: string) {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1800);
    });
  }

  const cutoffs = data.meta.risk_cutoffs;
  const verdict = activeItem ? buildVerdict(activeItem.name, activeItem.netuid, activeItem.custom, cutoffs) : null;
  const whyTags = activeItem ? buildWhyTags(activeItem.features) : [];
  const sim = activeItem
    ? simulateMainnetShort(notionalTao, activeItem.features, activeItem.custom, mainnetParams?.cover_multiple ?? 4.0, {
        maxShortSharePct: mainnetParams?.max_short_share_pct,
        liveCapRoomTao: mainnetMarket?.exists ? mainnetMarket.cap_room_tao : undefined,
        minNotionalTao: mainnetParams?.min_notional_tao,
      })
    : null;
  const liveSpecVersion = mainnetParams?.spec_version ?? 506;
  const liveShortCapPct = mainnetParams?.max_short_share_pct ?? 1;
  const liveDurationDays = mainnetParams?.max_short_duration_days ?? 7;
  const liveMinNotional = mainnetParams?.min_notional_tao ?? 10;

  const maxBinProb = useMemo(() => {
    if (!activeItem) return 0.4;
    let mx = 0.25;
    for (const b of RETURN_BINS) {
      mx = Math.max(mx, activeItem.custom.return_band_probs[b.key] ?? 0, activeItem.stock.return_band_probs[b.key] ?? 0);
    }
    return mx;
  }, [activeItem]);

  const curlSnippet = `curl -s https://api.zils.ai/v1/systemone \\
  -H "Authorization: Bearer $ZILS_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${data.meta.model_id}",
    "state": { "subnet": { "netuid": ${activeNetuid}, "name": "${activeItem?.name ?? 'Zils'}" }, "...": "on-chain features" },
    "questions": {
      "subnet-short-squeeze10": { "type": "noul", "instructions": "Will this Bittensor subnet alpha token squeeze upward by 10% or more over the next 7 days?" },
      "subnet-short-drop10": { "type": "noul", "instructions": "Will this Bittensor subnet alpha token drop by 10% or more over the next 7 days?" }
    }
  }'`;

  const liveOverride = mode === 'live' ? liveOverrides[activeNetuid] : undefined;
  const replayOutcome = mode === 'replay' && activeReplay ? activeReplay.outcome : null;

  return (
    <>
      <SectionRow n="01" label="Bittensor Mainnet Shorting · Subnet 127 Showcase" note="Storm radar, not a price oracle" />
      <header className={s.hero}>
        <div className={s.scopeRow}>
          <span className={s.pill}>
            <span className={`${s.dot} ${s.dotLive}`} aria-hidden="true" />
            Mainnet snapshot · blk {data.meta.live_snapshot_block.toLocaleString('en-US')} ({data.meta.n_live_subnets} subnets)
          </span>
          <span className={s.pill}>
            <span className={`${s.dot} ${mainnetParams?.is_shorting_enabled ? s.dotLive : ''}`} aria-hidden="true" />
            {mainnetParams
              ? `Mainnet V${mainnetParams.spec_version} pallet-lending · shorting ${mainnetParams.is_shorting_enabled ? 'ON' : 'OFF'} · ${mainnetParams.cover_multiple}× cover · ${mainnetParams.max_short_share_pct}% cap · ${mainnetParams.max_short_duration_days}d`
              : mainnetParamsError
                ? `Mainnet V506 rules (${mainnetParamsError})`
                : 'Checking Bittensor Mainnet RPC…'}
          </span>
          <span className={s.pill}>
            Trained free on SN127 miners · {data.meta.train_minutes}m · --tier open
          </span>
        </div>

        <div className={s.heroGrid}>
          <div>
            <h1 className={s.title}>
              Bittensor Subnet <span className={s.titleAccent}>Shorting Risk Radar</span>
            </h1>
            <p className={s.lede}>
              Bittensor&apos;s <code>pallet-lending</code> shorting is live on mainnet: {liveDurationDays}-day windows,{' '}
              {mainnetParams?.cover_multiple ?? 4}× total cover, {liveShortCapPct}% pool cap, no intraday liquidation. We
              trained a custom Zils <code>z3-mini</code> Payoff-Box model on 98 days of deep mainnet on-chain behavior to
              forecast 7-day squeeze traps and tail swings across all 118 subnets.
            </p>
          </div>

          <div className={s.heroStats}>
            <div className={s.heroStat}>
              <div className={`${s.heroStatVal} ${s.heroStatValAccent}`}>~7×</div>
              <div className={s.heroStatLabel}>Squeeze-trap separation</div>
              <div className={s.heroStatSub}>2.3% safest vs 15.7% danger (n=444)</div>
            </div>
            <div className={s.heroStat}>
              <div className={s.heroStatVal}>0.69 / 0.71</div>
              <div className={s.heroStatLabel}>Squeeze &amp; drop AUC</div>
              <div className={s.heroStatSub}>Up from 0.46 / 0.57 stock</div>
            </div>
            <div className={s.heroStat}>
              <div className={`${s.heroStatVal} ${s.heroStatValWarn}`}>0.508</div>
              <div className={s.heroStatLabel}>7d direction AUC</div>
              <div className={s.heroStatSub}>Coin flip · risk radar only</div>
            </div>
          </div>
        </div>
      </header>

      <SectionRow n="02" label="Interactive Payoff-Box Scanner" note="All 118 mainnet subnets pre-scored · click any subnet" />
      <section className={s.scannerWrap}>
        <div className={s.toolbar}>
          <div className={s.modeTabs} role="tablist" aria-label="Scanner dataset">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'live'}
              data-active={mode === 'live'}
              className={s.modeTab}
              onClick={() => handleSelectMode('live')}
            >
              Mainnet Scanner ({data.meta.n_live_subnets})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'replay'}
              data-active={mode === 'replay'}
              className={s.modeTab}
              onClick={() => handleSelectMode('replay')}
            >
              Held-Out Backtest ({data.meta.n_replay_cases})
            </button>
          </div>

          {mode === 'live' && (
            <div className={s.quickBar}>
              <span className={s.quickLabel}>Jump:</span>
              {quickPicks.map((qp) => (
                <button
                  key={qp.netuid}
                  type="button"
                  className={s.quickBtn}
                  data-active={selectedLiveNetuid === qp.netuid}
                  onClick={() => setSelectedLiveNetuid(qp.netuid)}
                >
                  {qp.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className={s.workbench}>
          {/* Left Rail */}
          <aside className={s.rail} aria-label="Subnet list">
            <div className={s.railControls}>
              <input
                type="search"
                className={s.input}
                placeholder={mode === 'live' ? 'Search SN# or name (e.g. 127, Zils)…' : 'Search SN#, name, or w10..w13…'}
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
                <option value="squeeze_desc">Sort: Highest squeeze risk</option>
                <option value="squeeze_asc">Sort: Safest (lowest squeeze)</option>
                <option value="drop_desc">Sort: Biggest ≥10% drop risk</option>
                <option value="tao_desc">Sort: Deepest TAO pool</option>
              </select>
              <div className={s.railMeta}>
                <span>
                  {mode === 'live'
                    ? `${filteredLive.length} of ${mergedLiveRows.length} mainnet subnets`
                    : replayLoading
                      ? 'Loading 444 held-out cases…'
                      : `${filteredReplay.length} of ${replayRows?.length ?? 444} held-out weeks`}
                </span>
                <span>sqz% / drop%</span>
              </div>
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
                      <div style={{ minWidth: 0 }}>
                        <div className={s.rowTitle}>
                          <span className={s.rowNid}>SN{row.netuid}</span>
                          <span className={s.rowName}>{row.name}</span>
                        </div>
                        <div className={s.rowSub}>
                          {fmtTao(row.features.tao_in)} · {row.features.est_short_apr_pct.toFixed(0)}% APR
                        </div>
                      </div>
                      <div className={s.rowRight}>
                        <span className={`${s.tierChip} ${tierClass}`}>{(row.custom.p_squeeze10 * 100).toFixed(1)}% sqz</span>
                        <span className={s.rowSub}>{(row.custom.p_drop10 * 100).toFixed(1)}% drop</span>
                      </div>
                    </button>
                  );
                })
              ) : replayError ? (
                <div style={{ padding: 14 }} className={s.liveStatusError}>
                  {replayError}
                </div>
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
                      <div style={{ minWidth: 0 }}>
                        <div className={s.rowTitle}>
                          <span className={s.rowNid}>
                            SN{row.netuid}·W{row.window}
                          </span>
                          <span className={s.rowName}>{row.name}</span>
                        </div>
                        <div className={s.rowSub}>
                          {fmtTao(row.features.tao_in)} · actual {fmtPct(row.outcome.fwd_ret_7d_pct, true)}
                        </div>
                      </div>
                      <div className={s.rowRight}>
                        <span className={`${s.tierChip} ${tierClass}`}>{(row.custom.p_squeeze10 * 100).toFixed(1)}% sqz</span>
                        <span className={s.rowSub}>
                          {row.outcome.squeeze_ge_10pct ? 'SQUEEZED' : row.outcome.drop_ge_10pct ? 'DROPPED ≥10%' : 'calm'}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right Detail Stage */}
          {activeItem && verdict && sim && (
            <div className={s.stage}>
              {/* Verdict Banner */}
              <div className={s.verdict} data-tier={verdict.tier}>
                <div className={s.verdictTop}>
                  <div className={s.verdictMeta}>
                    <span
                      className={`${s.tierChip} ${
                        verdict.tier === 'safe' ? s.tierSafe : verdict.tier === 'danger' ? s.tierDanger : s.tierElevated
                      }`}
                    >
                      {verdict.badge}
                    </span>
                    <span className={s.rowSub}>
                      {mode === 'live'
                        ? `Mainnet blk ${activeItem.block_now.toLocaleString('en-US')} · rank #${activeItem.features.pool_tao_rank} of ${activeItem.features.total_dynamic_subnets} by TAO pool`
                        : `Held-out Window ${activeReplay?.window} · blk ${activeReplay?.block_now.toLocaleString('en-US')} → ${activeReplay?.block_next.toLocaleString('en-US')}`}
                    </span>
                  </div>

                  {mode === 'live' && liveApiConfigured && (
                    <button
                      type="button"
                      className={s.liveBtn}
                      disabled={scoringNetuid === activeItem.netuid}
                      onClick={() => handleLiveScore(activeItem.netuid)}
                    >
                      {scoringNetuid === activeItem.netuid ? 'Scoring live on Zils…' : 'Score live on Zils API'}
                    </button>
                  )}
                </div>

                <h2 className={s.verdictHeadline}>{verdict.headline}</h2>
                <p className={s.verdictSub}>{verdict.subline}</p>

                {whyTags.length > 0 && (
                  <div className={s.whyRow}>
                    {whyTags.map((tag) => (
                      <span
                        key={tag.text}
                        className={`${s.whyTag} ${
                          tag.kind === 'calm' ? s.whyCalm : tag.kind === 'danger' ? s.whyDanger : s.whyWarn
                        }`}
                      >
                        {tag.text}
                      </span>
                    ))}
                  </div>
                )}

                {liveOverride && (
                  <div className={s.liveStatus}>
                    Live Zils API response ({liveOverride.cached ? '30s cache hit' : 'fresh inference'}) · custom{' '}
                    {liveOverride.custom.latency_ms ?? '—'}ms / stock {liveOverride.stock.latency_ms ?? '—'}ms ·{' '}
                    {(liveOverride.custom.input_tokens ?? 0).toLocaleString('en-US')} input tokens
                  </div>
                )}
                {scoreError && <div className={`${s.liveStatus} ${s.liveStatusError}`}>{scoreError}</div>}
              </div>

              {/* 4 KPI cards */}
              <div className={s.kpis}>
                <div className={s.kpi}>
                  <div className={s.kpiLabel}>Squeeze ≥ +10% (7d)</div>
                  <div className={s.kpiVal}>{(activeItem.custom.p_squeeze10 * 100).toFixed(1)}%</div>
                  <div className={s.kpiSub}>Stock zils-shared: {(activeItem.stock.p_squeeze10 * 100).toFixed(1)}%</div>
                </div>
                <div className={s.kpi}>
                  <div className={s.kpiLabel}>Drop ≥ 10% (7d)</div>
                  <div className={s.kpiVal}>{(activeItem.custom.p_drop10 * 100).toFixed(1)}%</div>
                  <div className={s.kpiSub}>Stock zils-shared: {(activeItem.stock.p_drop10 * 100).toFixed(1)}%</div>
                </div>
                <div className={s.kpi}>
                  <div className={s.kpiLabel}>Box expected short P&amp;L</div>
                  <div className={s.kpiVal}>{fmtPct(activeItem.custom.exp_short_pnl_pct, true)}</div>
                  <div className={s.kpiSub}>
                    After {activeItem.features.est_7d_carry_and_fee_pct.toFixed(2)}% 7d burn carry
                  </div>
                </div>
                <div className={s.kpi}>
                  <div className={s.kpiLabel}>{replayOutcome ? 'Actual 7d outcome' : 'Pool depth & APR'}</div>
                  <div className={s.kpiVal}>
                    {replayOutcome ? fmtPct(replayOutcome.fwd_ret_7d_pct, true) : fmtTao(activeItem.features.tao_in)}
                  </div>
                  <div className={s.kpiSub}>
                    {replayOutcome
                      ? `Net short P&L: ${fmtPct(replayOutcome.short_pnl_net_pct, true)}`
                      : `Est. burn APR: ${activeItem.features.est_short_apr_pct.toFixed(0)}%`}
                  </div>
                </div>
              </div>

              {/* 11-Bin Payoff-Box Distribution Chart */}
              <div className={s.card}>
                <div className={s.cardHead}>
                  <div>
                    <h3 className={s.cardTitle}>11-Bin 7-Day Return Distribution (Payoff Box)</h3>
                    <p className={s.cardSub}>
                      Left bins profit a short (alpha drops). Rightmost bin (&gt; +10%) is the squeeze trap.
                    </p>
                  </div>
                  <div className={s.legend}>
                    <span className={s.legendItem}>
                      <span className={s.swatchCustom} /> Custom SN127
                    </span>
                    <span className={s.legendItem}>
                      <span className={s.swatchSqueeze} /> Squeeze bin
                    </span>
                    <span className={s.legendItem}>
                      <span className={s.swatchStock} /> Stock zils-shared
                    </span>
                  </div>
                </div>

                <div className={s.zoneRow}>
                  <span>← Shorts profit (alpha drops)</span>
                  <span>Flat</span>
                  <span>Shorts lose / squeeze (+10%+) →</span>
                </div>

                <div className={s.chartGrid} role="img" aria-label={`11-bin 7-day return forecast for SN${activeItem.netuid}`}>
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
                        {isActual && <span className={s.barActual}>ACTUAL</span>}
                        <span className={s.barPct}>{(pCustom * 100).toFixed(0)}%</span>
                        <div className={s.barTrack}>
                          <div className={s.barCustom} data-zone={b.zone} style={{ height: `${hCustom}%` }} />
                          <div className={s.barStock} style={{ height: `${hStock}%` }} />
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
              </div>

              {/* Bottom 2-Card Strip: Mainnet Simulator + On-Chain Snapshot */}
              <div className={s.twoCol}>
                <div className={s.card}>
                  <div className={s.cardHead}>
                    <div>
                      <h3 className={s.cardTitle}>Mainnet V{liveSpecVersion} Short Simulator</h3>
                      <p className={s.cardSub}>
                        Live pallet-lending math · {liveDurationDays}d max · {liveMinNotional} TAO min · no intraday liquidation
                      </p>
                    </div>
                  </div>
                  <div className={s.simControls}>
                    <label htmlFor="shorting-notional" className={s.rowSub}>
                      Short notional (TAO):
                    </label>
                    <input
                      id="shorting-notional"
                      type="number"
                      min={liveMinNotional}
                      max={10000}
                      step={10}
                      className={s.simInput}
                      value={notionalTao}
                      onChange={(e) => setNotionalTao(Number(e.target.value) || liveMinNotional)}
                    />
                  </div>
                  <dl className={s.dl}>
                    <div className={s.dlRow}>
                      <dt>User collateral ({(sim.coverMultiple - 1).toFixed(0)}× of {sim.coverMultiple.toFixed(0)}× cover)</dt>
                      <dd>{fmtTao(sim.userCollateralTao, 1)}</dd>
                    </div>
                    <div className={s.dlRow}>
                      <dt>Est. 7d burned carry + fee ({sim.carry7dPct.toFixed(2)}%)</dt>
                      <dd>-{fmtTao(sim.carry7dTao, 2)}</dd>
                    </div>
                    <div className={s.dlRow}>
                      <dt>
                        {mainnetMarket?.exists
                          ? 'Live Mainnet short cap room'
                          : `Mainnet short cap (${liveShortCapPct}% of pool)`}
                      </dt>
                      <dd>{fmtTao(sim.maxLaunchCapTao, 1)}</dd>
                    </div>
                    <div className={s.dlRow}>
                      <dt>Payoff-Box expected 7d P&amp;L</dt>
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
                  {sim.exceedsLaunchCap && (
                    <div className={s.capWarn}>
                      Exceeds {mainnetMarket?.exists ? 'live Mainnet cap room' : `${liveShortCapPct}% mainnet short cap`} (
                      {fmtTao(sim.maxLaunchCapTao, 1)}) for this pool.
                    </div>
                  )}

                  <div className={s.testnetBox}>
                    <button
                      type="button"
                      className={s.liveBtn}
                      disabled={mainnetMarketLoading}
                      onClick={() => handleCheckMainnetMarket(activeItem.netuid)}
                    >
                      {mainnetMarketLoading
                        ? `Querying mainnet SN${activeItem.netuid}…`
                        : `Check live Mainnet market (SN${activeItem.netuid})`}
                    </button>
                    {mainnetMarket && (
                      <div className={s.testnetResult}>
                        {mainnetMarket.exists
                          ? `Mainnet SN${mainnetMarket.netuid} (${mainnetMarket.latency_ms}ms): pool ${fmtTao(mainnetMarket.pool_tao ?? 0, 1)} · short cap room ${fmtTao(mainnetMarket.cap_room_tao ?? 0, 1)} · base APR ${mainnetMarket.base_rate_pct}% · open short proceeds ${fmtTao(mainnetMarket.short_proceeds_total_tao ?? 0, 1)}`
                          : `Mainnet SN${mainnetMarket.netuid} (${mainnetMarket.latency_ms}ms): no active lending market on mainnet.`}
                      </div>
                    )}
                    {mainnetMarketError && (
                      <div className={`${s.liveStatus} ${s.liveStatusError}`}>{mainnetMarketError}</div>
                    )}
                  </div>
                </div>

                <div className={s.card}>
                  <div className={s.cardHead}>
                    <div>
                      <h3 className={s.cardTitle}>Deep On-Chain Snapshot</h3>
                      <p className={s.cardSub}>Inputs fed to the SN127 decision adapter</p>
                    </div>
                  </div>
                  <dl className={s.dl}>
                    <div className={s.dlRow}>
                      <dt>Pool TAO &amp; 7d volume</dt>
                      <dd>
                        {fmtTao(activeItem.features.tao_in)} ({activeItem.features.vol_to_pool_ratio.toFixed(2)}× vol)
                      </dd>
                    </div>
                    <div className={s.dlRow}>
                      <dt>Trailing 7d return / TAO flow</dt>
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
                      <dt>Subnet age &amp; dereg rank</dt>
                      <dd>
                        {Math.round(activeItem.features.age_days)}d · #{activeItem.features.mp_rank_from_bottom} from bottom
                      </dd>
                    </div>
                    <div className={s.dlRow}>
                      <dt>Owner alpha share (7d chg)</dt>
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
                        {fmtTao(activeItem.features.basket_spot_tao)} ({activeItem.features.basket_count} baskets)
                      </dd>
                    </div>
                    <div className={s.dlRow}>
                      <dt>Top-5 whale coldkey share</dt>
                      <dd>
                        {activeItem.features.top5_ck_alpha_share == null
                          ? 'n/a'
                          : `${(activeItem.features.top5_ck_alpha_share * 100).toFixed(1)}%`}
                      </dd>
                    </div>
                    <div className={s.dlRow}>
                      <dt>UID-0 burn share / 7d reg churn</dt>
                      <dd>
                        {activeItem.features.uid0_inc_share == null
                          ? 'n/a'
                          : `${(activeItem.features.uid0_inc_share * 100).toFixed(0)}%`}{' '}
                        /{' '}
                        {activeItem.features.new_reg_7d_ratio == null
                          ? 'n/a'
                          : `${(activeItem.features.new_reg_7d_ratio * 100).toFixed(0)}%`}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Section 03 · Verified Held-Out Evidence */}
      <SectionRow n="03" label="Verified Held-Out Evidence" note="444 future subnet-weeks · windows 10–13 · zero leakage" />
      <section className={s.evidence}>
        <h2 className={s.h2}>What works — and what doesn&apos;t</h2>
        <p className={s.sectionLede}>
          Evaluated strictly out-of-sample on future 7-day windows (w10–w13, n=444 non-deregistered subnet-weeks; excludes
          root, pools &lt; 1,000 TAO, missing prior week, and 9 deregistered cases). Training on Subnet 127 miners matched
          tuned classical ML on tail-risk separation while emitting a calibrated 11-bin payoff distribution. Direction alone
          remains ~0.51 AUC.
        </p>

        <div className={s.twoCol}>
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th>Custom risk bucket</th>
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

          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th>Model (held-out n=444)</th>
                  <th className={s.numCol}>Squeeze AUC</th>
                  <th className={s.numCol}>Drop AUC</th>
                  <th className={s.numCol}>Big swing</th>
                  <th className={s.numCol}>Direction</th>
                  <th className={s.numCol}>11-bin NLL</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Stock zils-shared</td>
                  <td className={s.numCol}>0.459</td>
                  <td className={s.numCol}>0.569</td>
                  <td className={s.numCol}>0.638</td>
                  <td className={s.numCol}>0.473</td>
                  <td className={s.numCol}>2.979</td>
                </tr>
                <tr className={s.rowHighlight}>
                  <td>Custom SN127 Payoff-Box</td>
                  <td className={s.numCol}>0.690</td>
                  <td className={s.numCol}>0.710</td>
                  <td className={s.numCol}>0.735</td>
                  <td className={s.numCol}>0.508</td>
                  <td className={s.numCol}>2.185</td>
                </tr>
                <tr>
                  <td>Tuned LogReg (tabular)</td>
                  <td className={s.numCol}>0.695</td>
                  <td className={s.numCol}>0.717</td>
                  <td className={s.numCol}>—</td>
                  <td className={s.numCol}>0.557</td>
                  <td className={s.numCol}>—</td>
                </tr>
                <tr>
                  <td>GBDT (tabular)</td>
                  <td className={s.numCol}>0.642</td>
                  <td className={s.numCol}>0.691</td>
                  <td className={s.numCol}>—</td>
                  <td className={s.numCol}>0.563</td>
                  <td className={s.numCol}>—</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Section 04 · Provenance & Direct API Call */}
      <SectionRow n="04" label="Train & Call on Zils" note="Open-tier adapter · live on api.zils.ai" />
      <section className={s.provenance}>
        <div className={s.twoCol}>
          <div className={s.card}>
            <div className={s.copyRow}>
              <h3 className={s.cardTitle}>Adapter Provenance</h3>
              <button
                type="button"
                className={s.quickBtn}
                onClick={() => handleCopy('model', data.meta.model_id)}
              >
                {copiedKey === 'model' ? 'Copied model ID' : 'Copy model ID'}
              </button>
            </div>
            <dl className={s.dl}>
              <div className={s.dlRow}>
                <dt>Training job</dt>
                <dd>{data.meta.job_id}</dd>
              </div>
              <div className={s.dlRow}>
                <dt>Base &amp; tier</dt>
                <dd>
                  {data.meta.base_model} · --tier {data.meta.tier} (free)
                </dd>
              </div>
              <div className={s.dlRow}>
                <dt>Subnet 127 miner time</dt>
                <dd>{data.meta.train_minutes} minutes (accepted)</dd>
              </div>
              <div className={s.dlRow}>
                <dt>Train / Cal / Test split</dt>
                <dd>813 / 233 / 444 subnet-weeks (×4 questions)</dd>
              </div>
              <div className={s.dlRow}>
                <dt>Mainnet protocol</dt>
                <dd>pallet-lending (Mainnet V{liveSpecVersion})</dd>
              </div>
            </dl>
            <div style={{ marginTop: 18, display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <SiteButton href="/train" variant="primary">
                Train your own adapter
              </SiteButton>
              <SiteButton href="/z3" variant="secondary">
                Explore z3 models
              </SiteButton>
            </div>
          </div>

          <div className={s.card}>
            <div className={s.copyRow}>
              <h3 className={s.cardTitle}>Call this adapter via API</h3>
              <button type="button" className={s.quickBtn} onClick={() => handleCopy('curl', curlSnippet)}>
                {copiedKey === 'curl' ? 'Copied curl' : 'Copy curl'}
              </button>
            </div>
            <pre className={s.codeBlock}>{curlSnippet}</pre>
          </div>
        </div>

        <p className={s.footnote}>
          Research showcase only — not financial advice. Pre-scored on-chain features are measured at archive block{' '}
          {data.meta.live_snapshot_block.toLocaleString('en-US')}; live lending caps and market checks read directly from
          Bittensor Mainnet (V{liveSpecVersion} <code>pallet-lending</code>). Release 505/506 also lifted the UID-0 burn
          emission penalty and introduced Matured Root Stake; post-upgrade regime shifts are not yet in the pre-505
          training windows.
        </p>
      </section>
    </>
  );
}
