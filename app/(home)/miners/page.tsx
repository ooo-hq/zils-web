import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { docsUrl } from '@/lib/shared';
import {
  networkBodies,
  minerRows,
  minerPage,
  minerSort,
  nextRound,
  tierQueue,
  withoutOffTiers,
  reasonLabel,
  sortHref,
  type Standing,
} from '@/lib/network-bodies';
import { soupBoard, tierView, liveSummary } from '@/lib/soup-board';
import { TIER_NAMES, TIERS, hfTree, weeklyLink } from '@/lib/soup-tiers';
import { Refresh } from './refresh';
import { RedesignShell } from '@/components/redesign/shell';
import { MinerInstallBox } from '@/components/redesign/miner-install-box';
import s from '@/components/redesign/redesign.module.css';
import live from '@/components/redesign/miners-live.module.css';

export const metadata: Metadata = {
  title: 'Zils — Miners',
  description:
    'What each z3 soup is made of tonight, who made each part, who serves it, and where every miner on chain stands.',
  alternates: { canonical: 'https://zils.ai/miners' },
};

const STANDING_LABEL: Record<Standing, string> = {
  crown: 'Crown',
  seat: 'Paid seat',
  unpaid: 'In the soup, unpaid',
  out: 'Not in tonight’s soup',
  pending: 'Committed after the deadline, graded in the next round',
  waiting: 'Waiting for the first round',
  unknown: '—',
  none: 'No body committed',
  checking: 'Being checked now',
  checked: 'Checked, in tonight’s round',
  queued: 'Waiting to be checked',
  deferred: 'Over tonight’s limit, graded in the next round',
  refused: 'Not admitted tonight',
  in_line: 'In line',
};

const shortKey = (k: string) => (k.length > 20 ? `${k.slice(0, 6)}…${k.slice(-4)}` : k);
const signed = (v: number) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(1)}`;

const TIMELINE = [
  {
    date: '15–16 Oct 2026',
    outcome: 'Not yet',
    win: false,
    title: 'Round zero: full-weight training vs. adapters',
    body: 'Retraining every weight of H2O Lightning 4B on a rented B300 trailed small LoRA adapters at equal data. No new base qualified.',
    metric: 'ABCD test accuracy (4,096 examples)',
    bars: [
      { label: 'Full weights', pct: 79.8, text: '79.8%', best: false },
      { label: 'Adapter (LoRA)', pct: 84.4, text: '84.4%', best: true },
    ],
  },
  {
    date: '16 Oct 2026',
    outcome: 'Cleared draw 1',
    win: true,
    title: 'd3-mini on the first sealed exam',
    body: 'Stock d3-mini (4.5B) sat the sealed round-one exam (1,166 test cases across six families) and beat H2O on calibrated Brier loss.',
    metric: 'Brier score (lower is better)',
    bars: [
      { label: 'H2O incumbent', pct: 100, text: '0.184', best: false },
      { label: 'd3-mini', pct: 77, text: '0.142', best: true },
    ],
  },
  {
    date: '17 Oct 2026',
    outcome: 'Tie · no win',
    win: false,
    title: 'The confirmation draw (12 hours later)',
    body: 'On a second disjoint sealed set, the two bases tied well short of the 0.01 improvement threshold. Adapter checks still passed.',
    metric: 'Confirmation Brier (lower is better)',
    bars: [
      { label: 'H2O incumbent', pct: 100, text: '0.1794', best: false },
      { label: 'd3-mini', pct: 99.7, text: '0.1790', best: true },
    ],
  },
  {
    date: '17 Oct 2026',
    outcome: 'Adopted',
    win: true,
    title: 'd3-mini becomes the founding baseline by operator override',
    body: 'Adopted explicitly for better adapter training, multimodal image/video support, and unified choice/noul/score primitives. Recorded as an override, not a rule win.',
    metric: null,
    bars: [],
  },
] as const;

export default async function MinersPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const [soup, chain, query] = await Promise.all([soupBoard(), networkBodies(), searchParams]);
  const views = new Map((soup?.tiers ?? []).map((t) => [t.tier, tierView(t)]));
  const rows = chain ? withoutOffTiers(minerRows(chain, soup)) : null;
  const sort = minerSort(query.sort, query.dir);
  const page = rows ? minerPage(rows, query.page, sort) : null;
  const lines = rows ? nextRound(rows) : [];
  const queues = new Map(
    (soup?.tiers ?? []).map((t) => [
      t.tier,
      rows ? tierQueue(t.pool, rows, undefined, t.rounds[0]?.round_id ?? null) : null,
    ]),
  );
  const noMinerBodies = chain !== null && !chain.miners.some((m) => m.body);

  return (
    <RedesignShell current="miners">
      <Refresh />
      <section className={s.subHero}>
        <div>
          <h1>Miners make z3.</h1>
          <p className={s.subMeta}>
            Live nightly soups · Commitment queue · {chain ? `Subnet ${chain.netuid} · Block ${chain.block.toLocaleString('en-US')}` : 'Live chain board'}
          </p>
        </div>
        <p className={s.subHeroLead}>
          Each night validators average up to five model bodies into a soup for each z3 tier. Here is what each soup holds tonight, what is waiting for the next round, and where every miner on chain stands.
        </p>
      </section>

      <nav className={s.anchorBar} aria-label="Miner sections">
        <a href="#tonight" className={s.anchorLink}>Tonight’s soup</a>
        <a href="#next-round" className={s.anchorLink}>Next round ({lines.reduce((acc, p) => acc + p.rows.length, 0)})</a>
        <a href="#miners" className={s.anchorLink}>Miners on chain ({rows?.length ?? 0})</a>
        <a href="#payouts" className={s.anchorLink}>How miners earn</a>
        <a href="#history" className={s.anchorLink}>Base election record</a>
      </nav>

      <section aria-label="Start mining" style={{ paddingBottom: 44 }}>
        <div className={s.calcBox}>
          <div className={s.calcHead}>
            <div>
              <h3>Start mining on z3</h3>
              <p>Install the miner CLI, run setup, and commit a model body to any active z3 pool.</p>
            </div>
            <Link href="/soup" className={s.textLink}>
              Bring a body to the soup <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <MinerInstallBox />
        </div>
      </section>

      <section id="tonight" className={s.sectionMajor} aria-labelledby="tonight-heading">
        <div className={s.sectionIntro}>
          <h2 id="tonight-heading">Tonight’s soup.</h2>
          <p>
            Every tier’s active soup is an equal-weight average of up to five bodies. Cobalt parts are miner bodies; cool stone parts are open house models (never paid).
          </p>
        </div>

        {!soup && (
          <p className={live.noticeBanner}>
            Tonight’s rounds are unavailable right now. Each tier shows its pot of house models until the feed returns.
          </p>
        )}
        {noMinerBodies && chain && (
          <p className={live.noticeBanner}>
            No miner has committed a body on subnet {chain.netuid}, so tonight’s soups are house models only, and house models are never paid. Every tier’s share burns until the first miner body earns a seat.{' '}
            <Link href="/soup">Bring a body to the soup</Link>.
          </p>
        )}

        <div className={live.tiersGrid}>
          {TIER_NAMES.map((tier) => {
            const view = views.get(tier) ?? null;
            const queue = queues.get(tier) ?? null;
            const liveRound = soup?.tiers.find((t) => t.tier === tier)?.live;
            const liveSum = liveRound ? liveSummary(liveRound) : null;
            const house = TIERS[tier].house;
            const week = view?.week ?? null;
            const weekHref = week ? weeklyLink(tier, week.id) : null;

            return (
              <article key={tier} aria-label={tier} className={live.tierCard}>
                <div className={live.tierTop}>
                  <div className={live.tierTitleWrap}>
                    <h3>{tier}</h3>
                    <span className={live.tierPool}>pool: {TIERS[tier].pool}</span>
                  </div>
                  <div className={live.tierScore}>
                    {view ? (
                      <>
                        {view.tonight !== null && (
                          <span>
                            Score: <strong>{view.tonight.score.toFixed(1)}</strong>
                          </span>
                        )}
                        <span>{view.seats.length} equal parts</span>
                        {queue && <span>{queue.waiting} waiting</span>}
                      </>
                    ) : (
                      <span>{house.length} house models in pot</span>
                    )}
                  </div>
                </div>

                {view ? (
                  <>
                    <div
                      className={live.recipeBar}
                      role="img"
                      aria-label={`${tier} soup tonight, ${view.seats.length} equal parts`}
                    >
                      {view.seats.map((seat) => (
                        <span
                          key={seat.body}
                          className={
                            seat.kind === 'house'
                              ? live.partHouse
                              : seat.crowned
                                ? live.partCrown
                                : live.partMiner
                          }
                          title={`${seat.name} (${signed(seat.contribution)})`}
                        />
                      ))}
                    </div>

                    <ol className={live.partsList} aria-label="Parts">
                      {view.seats.map((seat) => {
                        const isHouse = seat.kind === 'house';
                        return (
                          <li
                            key={seat.body}
                            className={isHouse ? live.partItem : `${live.partItem} ${live.partItemMiner}`}
                          >
                            <div className={live.partTop}>
                              {seat.repo ? (
                                <a className={live.partName} href={`https://huggingface.co/${seat.repo}`}>
                                  {seat.name}
                                </a>
                              ) : (
                                <span className={live.partName}>{seat.name}</span>
                              )}
                              <span className={live.partDelta}>{signed(seat.contribution)}</span>
                            </div>
                            <span className={live.partMeta}>by {shortKey(seat.maker)}</span>
                            <span className={live.partMeta}>
                              {isHouse
                                ? 'House · never paid'
                                : seat.crowned
                                  ? 'Paid seat · Crown'
                                  : seat.paid
                                    ? seat.kind === 'scout'
                                      ? 'Scout seat · 0.25×'
                                      : 'Paid seat · 1×'
                                    : 'In soup · unpaid'}
                            </span>
                          </li>
                        );
                      })}
                    </ol>

                    {week && (
                      <p className={live.tierFoot}>
                        <strong>
                          {weekHref ? <a href={weekHref}>Weekly soup {week.id}</a> : `Weekly soup ${week.id}`}
                        </strong>
                        : {week.seats.map((st) => `${st.name} (${signed(st.contribution)})`).join('; ')}.{' '}
                        Train from it: <code>zils-miner weekly-base --pool {TIERS[tier].pool}</code>
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <div className={live.recipeBar} aria-hidden="true">
                      {house.map((h) => (
                        <span key={h.name} className={live.partHouse} />
                      ))}
                    </div>
                    <ol className={live.partsList} aria-label="In the pot">
                      {house.map((h) => (
                        <li key={h.name} className={live.partItem}>
                          <a className={live.partName} href={hfTree(h.repo, h.revision)}>
                            {h.name}
                          </a>
                          <span className={live.partMeta}>by {h.repo.split('/')[0]} · House model</span>
                        </li>
                      ))}
                    </ol>
                  </>
                )}

                {liveSum && (
                  <p className={live.tierFoot}>
                    <strong>Round in progress:</strong> {liveSum.checked} of {liveSum.total} claims checked ({liveSum.stage}).
                  </p>
                )}
              </article>
            );
          })}
        </div>

        <p className={s.subMeta} style={{ marginTop: 16 }}>
          Seats and the crown are decided on the items of the last three rounds together. Each part’s number is what the soup loses without it, rounded to 0.5 point.
        </p>
      </section>

      <section id="next-round" className={s.sectionMajor} aria-label="Next round">
        <div className={s.sectionIntro}>
          <h2>Next round queue.</h2>
          <p>
            Ungraded bodies waiting in commitment order (earliest block first) up to each pool’s per-round intake limit. Freeze deadlines: mini 00:00, lite 06:00, flash 12:00, z3 18:00 UTC.
          </p>
        </div>

        {lines.length === 0 ? (
          <p className={live.noticeBanner}>
            {chain
              ? 'No ungraded bodies are currently waiting in line for the next round.'
              : 'Live queue data is unavailable right now.'}
          </p>
        ) : (
          lines.map((pool) => (
            <div key={pool.tier} id={`next-${pool.tier}`} className={live.nextPool}>
              <div className={live.nextHead}>
                <h3>{pool.tier}</h3>
                <span className={live.nextCount}>
                  <strong>{pool.rows.length}</strong> in line · next round checks up to {pool.limit}
                </span>
              </div>
              <div className={live.cutStrip} aria-hidden="true">
                {pool.rows.map((r, i) => (
                  <span key={r.uid} className={i < pool.cut ? live.cutCellIn : live.cutCellOut} />
                ))}
              </div>
              <div className={s.dataTableWrap} style={{ border: 0 }}>
                <table className={s.dataTable} aria-label={`${pool.tier}: the next round`}>
                  <thead>
                    <tr>
                      <th>Place</th>
                      <th>UID</th>
                      <th>Body</th>
                      <th>Committed</th>
                      <th>Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pool.rows.slice(0, pool.cut).map((r) => (
                      <tr key={r.uid}>
                        <td><strong>#{r.line!.position}</strong></td>
                        <td><code>{r.uid}</code></td>
                        <td>
                          <a href={hfTree(r.body!.repo, r.body!.revision)} className={live.partName}>
                            {r.body!.repo}
                          </a>{' '}
                          <code>{r.body!.revision.slice(0, 7)}</code>
                        </td>
                        <td><code>{r.body!.block.toLocaleString('en-US')}</code></td>
                        <td>{reasonLabel(r.line!.reason) ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))
        )}
      </section>

      <section id="miners" className={s.sectionMajor} aria-label="Miners on chain">
        <div className={s.sectionIntro}>
          <h2>Miners on chain.</h2>
          <p>
            Every UID with a committed soup body or announced serving endpoint on chain, joined with tonight’s standing.
          </p>
        </div>

        {chain && page ? (
          page.rows.length > 0 ? (
            <>
              <div className={s.dataTableWrap}>
                <table className={s.dataTable} aria-label="Miners on chain">
                  <thead>
                    <tr>
                      <th scope="col">
                        <Link href={sortHref(sort, 'uid')} className={live.sortBtn}>
                          UID {sort.key === 'uid' ? (sort.dir === 'asc' ? '↑' : '↓') : ''}
                        </Link>
                      </th>
                      <th scope="col">Hotkey</th>
                      <th scope="col">
                        <Link href={sortHref(sort, 'tier')} className={live.sortBtn}>
                          Tier {sort.key === 'tier' ? (sort.dir === 'asc' ? '↑' : '↓') : ''}
                        </Link>
                      </th>
                      <th scope="col">Body</th>
                      <th scope="col">
                        <Link href={sortHref(sort, 'tonight')} className={live.sortBtn}>
                          Tonight {sort.key === 'tonight' ? (sort.dir === 'asc' ? '↑' : '↓') : ''}
                        </Link>
                      </th>
                      <th scope="col">Serving</th>
                    </tr>
                  </thead>
                  <tbody>
                    {page.rows.map((r) => {
                      const paid = r.standing === 'seat' || r.standing === 'crown';
                      return (
                        <tr key={r.uid}>
                          <td><strong>{r.uid}</strong></td>
                          <td><code title={r.hotkey}>{shortKey(r.hotkey)}</code></td>
                          <td><code>{r.tier ?? '—'}</code></td>
                          <td>
                            {r.body ? (
                              <>
                                <a href={hfTree(r.body.repo, r.body.revision)} className={live.partName}>
                                  {r.body.repo}
                                </a>{' '}
                                <code>{r.body.revision.slice(0, 7)}</code>
                              </>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td>
                            {r.line ? (
                              <a href={`#next-${r.tier}`} className={live.standingChip}>
                                In line, #{r.line.position}
                              </a>
                            ) : (
                              <span className={paid ? `${live.standingChip} ${live.standingPaid}` : live.standingChip}>
                                {STANDING_LABEL[r.standing]}
                              </span>
                            )}
                          </td>
                          <td>{r.serving ? 'Endpoint announced' : 'No endpoint'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {page.pages > 1 && (
                <nav className={live.pager} aria-label="Miner pages">
                  {page.page > 1 ? (
                    <Link href={sortHref(sort, null, page.page - 1)} rel="prev">Previous</Link>
                  ) : (
                    <span>Previous</span>
                  )}
                  <span>
                    {page.from}–{page.to} of {page.total}
                  </span>
                  {page.page < page.pages ? (
                    <Link href={sortHref(sort, null, page.page + 1)} rel="next">Next</Link>
                  ) : (
                    <span>Next</span>
                  )}
                </nav>
              )}

              <p className={s.subMeta} style={{ marginTop: 14 }}>
                Block {chain.block.toLocaleString('en-US')} on subnet {chain.netuid}. An announced endpoint means the miner can serve; Zils does not send traffic to miners yet.
              </p>
            </>
          ) : (
            <p className={live.noticeBanner}>
              No miner has committed a body yet. <Link href="/soup">Bring a body to the soup</Link>.
            </p>
          )
        ) : (
          <p className={live.noticeBanner}>
            The chain view is unavailable right now.
          </p>
        )}
      </section>

      <section id="payouts" className={s.sectionMajor} aria-label="How miners earn">
        <div className={s.sectionIntro}>
          <h2>How miners earn.</h2>
          <p>
            Weekly soup seats pay up to 80% of each pool (capped at 80% total across up to five seats) and nightly joins pay 20%. Advancing the weekly soup doubles a seat from the 16% baseline to 32%; empty and unpaid shares burn.
          </p>
        </div>

        <div className={s.seatStrip}>
          <div className={s.seatBox}>
            <span className={s.seatShare}>32%</span>
            <strong>Fresh weekly seat</strong>
            <span>Paid per seat (≥ 0.5 pts on the sealed set, capped at 80% / n) when a new weekly soup advances.</span>
          </div>
          <div className={s.seatBox}>
            <span className={s.seatShare}>24%</span>
            <strong>Held 1 week</strong>
            <span>Per-seat cap after one carried-over week without a new weekly soup passing the sealed bar.</span>
          </div>
          <div className={s.seatBox}>
            <span className={s.seatShare}>16%</span>
            <strong>Held 2+ weeks</strong>
            <span>Baseline floor for carried-over soups, and the per-seat share when all five seats fill.</span>
          </div>
          <div className={s.seatBox}>
            <span className={s.seatShare}>20%</span>
            <strong>Nightly joins</strong>
            <span>Split once among newcomers that join tonight’s soup with ≥ 0.5 pts contribution; burns on quiet nights.</span>
          </div>
        </div>

        <div style={{ marginTop: 28 }} className={s.dataTableWrap}>
          <table className={s.dataTable}>
            <thead>
              <tr>
                <th>Contributor role</th>
                <th>Payout multiplier</th>
                <th>Qualification rule</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Trainer</strong></td>
                <td><code>1×</code></td>
                <td>Original fine-tune well away from listed public models. Fine-tunes of a house model, soup or release are credited for what they add over their base (≥ 0.5 pts).</td>
              </tr>
              <tr>
                <td><strong>Scout</strong></td>
                <td><code>0.25× – 1×</code></td>
                <td>First valid commitment of an open model. Known-public models pay 0.25×; unlisted open finds away from listed models pay full 1×.</td>
              </tr>
              <tr>
                <td><strong>House mix</strong></td>
                <td><code>0.25×</code></td>
                <td>Blends of house models and listed public models with less than 5% independent weight change.</td>
              </tr>
              <tr>
                <td><strong>House model</strong></td>
                <td><code>0×</code></td>
                <td>Open starting models in every tier’s soup. They anchor quality and are never paid.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section id="history" className={s.sectionMajor}>
        <div className={s.sectionIntro}>
          <h2>Base election record.</h2>
          <p>Recorded outcomes from our October 2026 sealed exams leading into the greedy-soup launch.</p>
        </div>

        <div className={s.timelineList}>
          {TIMELINE.map((item) => (
            <div key={item.title} className={s.timelineRow}>
              <div className={s.timelineDate}>
                <span>{item.date}</span>
                <span className={item.win ? `${s.outcomeTag} ${s.outcomeWin}` : s.outcomeTag}>
                  {item.outcome}
                </span>
              </div>
              <div className={s.timelineCopy}>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </div>
              {item.metric ? (
                <div className={s.miniCompare}>
                  <span className={s.miniCompareCap}>{item.metric}</span>
                  {item.bars.map((bar) => (
                    <div key={bar.label} className={s.miniBarRow}>
                      <span>{bar.label}</span>
                      <div className={s.probTrack}>
                        <div
                          className={bar.best ? `${s.probFill} ${s.probFillTop}` : s.probFill}
                          style={{ width: `${bar.pct}%` }}
                        />
                      </div>
                      <span style={{ textAlign: 'right', fontWeight: bar.best ? 600 : 400 }}>{bar.text}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div />
              )}
            </div>
          ))}
        </div>

        <div className={s.evaluateLinks} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 24 }}>
          <Link href="/soup" className={s.textLink}>
            Read the greedy soup rules <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
          <a href={`${docsUrl}/operations/soup`} className={s.textLink}>
            Miner operations guide <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        </div>
      </section>
    </RedesignShell>
  );
}
