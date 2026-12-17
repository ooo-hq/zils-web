import { useState } from 'react';
import design from '@/components/redesign/redesign.module.css';
import { moveProbability, RETURN_BINS, swingBlends } from '@/lib/shorting';
import type { Feed } from '@/lib/shorting-ledger';
import { liveRecord, matchedRows, type Stream } from '@/lib/shorting-streaming';
import s from './shorting.module.css';

const pct = (p: number) => (p * 100).toFixed(1) + '%';
const utc = (at: string) => new Date(at).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
const columns = { move: 'V4 move', v3: 'V3 move', v1: 'V1 move', drop: 'V4 drop', squeeze: 'V4 squeeze', carry: 'V4 covers costs' };
type Column = keyof typeof columns;
export const v4Archive = 'https://github.com/ooo-hq/zils-web/blob/shorting-v4-data';

export function StreamingBoard({stream,feed,onOpen,onHistory}: {
  stream?: Stream | null; feed?: Feed | null; onOpen: (id:number)=>void; onHistory: ()=>void;
}) {
  const [search,setSearch] = useState('');
  const [scope,setScope] = useState('all');
  const [sort,setSort] = useState<Column>('move');
  const [ascending,setAscending] = useState(false);
  if (!stream) return <p role="status">{stream === null ? 'Streaming V4 unavailable. Daily forecasts are still on Mainnet.' : 'Loading Streaming V4…'}</p>;
  const {latest,history,rounds} = stream;
  const last = history[history.length-1];
  const result = liveRecord(rounds);
  const next = feed?.rounds.filter(r => !r.scores).sort((a,b) => a.target-b.target)[0];
  const rows = feed && matchedRows(stream,feed.latest);
  const picks = new Set(latest.picks);
  const shown = rows?.filter(r =>
    (scope === 'all' || (scope === 'picks' ? picks.has(r.id) : r.eligible)) &&
    ('sn'+r.id+' '+r.subnet.name).toLowerCase().includes(search.toLowerCase().trim())
  ).map(r => ({
    ...r, v1: moveProbability(r.subnet.custom),
    v3: r.subnet.challenger ? swingBlends(r.subnet.custom,r.subnet.challenger.probability).v3 : null,
  })).sort((a,b) => {
    const x=a[sort], y=b[sort];
    if (x === null || y === null) return Number(x===null)-Number(y===null) || a.id-b.id;
    return (ascending ? x-y : y-x) || a.id-b.id;
  });

  return <div className={s.board}>
    <div className={s.boardHead}>
      <h2 className={s.h2}>Streaming V4</h2>
      <button className={design.anchorLink} onClick={onHistory}>Compare track records →</button>
    </div>
    <p className={s.boardNote}>V4 learns after each seven-day forecast settles.
      {next && <> Next settlement · {next.date} forecast at block {next.target.toLocaleString('en-US')}.</>}</p>
    <dl className={s.streamStats}>
      <div><dt>Training step</dt><dd>{last.version.toLocaleString('en-US')}</dd><small>{history.length-1} live {history.length===2?'update':'updates'} · {history[0].steps} initial steps</small></div>
      <div><dt>Last training update</dt><dd>{utc(last.at)}</dd><small>Through block {last.block.toLocaleString('en-US')}</small></div>
      <div><dt>Live top 20 hit rate</dt>
        <dd>{result.evaluated ? pct(result.hits/result.evaluated) : 'Pending'}</dd>
        <small>{result.n ? <>{result.hits} / {result.evaluated} · Brier {(result.loss/result.n).toFixed(4)} on {result.n}</> : 'No live results yet'}</small>
      </div>
    </dl>
    <details className={s.training}>
      <summary>Training history</summary>
      <p className={s.boardNote}>The initial run used 13 historical weeks. Each new settlement adds up to eight subnet updates, each with four questions. Backfilled forecasts are excluded from live accuracy.</p>
      <div className={design.dataTableWrap}>
        <table className={`${design.dataTable} ${s.table}`}>
          <thead><tr><th>Updated</th><th>Forecast round</th><th>Settlement block</th><th>Steps added</th><th>Step</th></tr></thead>
          <tbody>{[...history].reverse().map(h => <tr key={h.version}>
            <td>{utc(h.at)}</td><td>{h.date ?? 'Historical training'}</td><td>{h.block.toLocaleString('en-US')}</td><td>+{h.steps}</td><td>{h.version}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </details>
    <div className={s.boardHead}>
      <strong>Seven-day predictions</strong>
      <a className={s.quickLink} href={`${v4Archive}/${latest.date}.json`}>Forecast archive ↗</a>
    </div>
    <p className={s.boardNote}>
      {latest.date} UTC · {latest.backfill ? 'Backfilled from saved inputs' : 'Scored '+utc(latest.created!)} · Step {latest.version} ·
      {' '}Settlement block {(latest.block+50400).toLocaleString('en-US')}.
      {' '}Move combines the chances of a drop or squeeze of at least 10%, capped at 100%.
      {' '}Top 20 picks require at least 1,000 TAO. Select a subnet for its Mainnet view.
    </p>
    {shown ? <>
      <div className={s.controls}>
        <input className={s.input} type="search" aria-label="Search V4 subnets" placeholder="Search subnet or ID" value={search} onChange={e=>setSearch(e.target.value)} />
        <select className={s.select} aria-label="Filter V4 subnets" value={scope} onChange={e=>setScope(e.target.value)}>
          <option value="all">All subnets</option><option value="eligible">Eligible pools</option><option value="picks">V4 top 20</option>
        </select>
        <span>{shown.length} of {latest.rows.length} subnets</span>
      </div>
      <div className={`${design.dataTableWrap} ${s.marketScroll}`} role="region" tabIndex={0} aria-label="V4 predictions">
        <table className={`${design.dataTable} ${s.table}`}>
          <thead><tr><th scope="col">Subnet</th>
            {(Object.keys(columns) as Column[]).map(k=><th key={k} scope="col" aria-sort={sort===k ? ascending?'ascending':'descending' : undefined}>
              <button onClick={()=>{setAscending(k===sort && !ascending);setSort(k);}}>{columns[k]}{sort===k ? ascending?' ↑':' ↓':''}</button>
            </th>)}
            <th scope="col">Likeliest V4 return</th><th scope="col">V4 pick</th>
          </tr></thead>
          <tbody>{shown.map(r=><tr key={r.id}>
            <td><button onClick={()=>onOpen(r.id)}>SN{r.id} {r.subnet.name}</button></td>
            <td className={s.streamMove}><span style={{width:pct(r.move)}} />{pct(r.move)}</td>
            <td>{r.v3===null?'—':pct(r.v3)}</td><td>{pct(r.v1)}</td>
            <td>{pct(r.drop)}</td><td>{pct(r.squeeze)}</td><td>{pct(r.carry)}</td>
            <td>{RETURN_BINS[r.bands.indexOf(Math.max(...r.bands))].label}</td>
            <td>{picks.has(r.id)?'#'+(latest.picks.indexOf(r.id)+1):r.eligible?'—':'Ineligible'}</td>
          </tr>)}
          {!shown.length && <tr><td colSpan={9}>No matching subnets. Try another name or filter.</td></tr>}</tbody>
        </table>
      </div>
      <p className={s.boardNote}>“V4 covers costs” estimates the chance that a short clears modeled carry and fees. Live hit rate counts settled top 20 picks with known outcomes. Brier covers all eligible pools with known outcomes.</p>
    </> : <p role="status">{feed === undefined ? 'Loading matching daily forecasts…' : 'Waiting for matching daily and V4 snapshots. Different forecast blocks cannot be compared.'}</p>}
  </div>;
}
