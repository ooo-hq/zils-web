'use client';

import { useEffect, useRef, useState } from 'react';
import { compareMarkets, samePool, type MarketFrame, type Pool } from '@/lib/shorting-markets';
import type { Feed } from '@/lib/shorting-ledger';
import design from '@/components/redesign/redesign.module.css';
import s from './shorting.module.css';

const columns = { id: 'Subnet', room: 'Room τ', share: 'Short share', proceeds: 'Proceeds τ', change: 'Change τ',
  drop: 'Zils drop', move: 'Price move', next: 'Next move', pool: 'Pool τ' };
type Sort = keyof typeof columns;
const labels: Record<string, string> = { market: 'Market only', model: 'Zils only', both: 'Both', neither: 'Neither', unscored: '—' };
const date = (t: number) => new Date(t).toISOString().slice(5,16).replace('T',' ');
const num = (n: number, digits = 2) => (Math.abs(n) < 0.5 * 10 ** -digits ? 0 : n).toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits });
const total = (f: MarketFrame) => f.rows.reduce((sum,r) => sum + r.proceeds, 0);

function PositionChart({ frames, pool, index, select }: {
  frames: MarketFrame[]; pool: Pool; index: number; select: (index: number) => void;
}) {
  const series = frames.map(f => f.rows.find(r => samePool(r, pool)));
  const prices = series.flatMap(r => r ? [r.price] : []);
  const low = Math.min(...prices), high = Math.max(...prices);
  const peak = Math.max(...series.map(r => r?.proceeds ?? 0));
  const step = 600 / frames.length;
  const x = (i: number) => step * (i + 0.5);
  const y = (p: number) => high === low ? 50 : 90 - 80 * (p - low) / (high - low);
  return (
    <div className={s.plot}>
      <strong>SN{pool.id} {pool.name} · {date(frames[index].time)} UTC</strong>
      <div className={s.legend}>
        <span>▮ Short proceeds {num(pool.proceeds)} τ</span>
        <span>━ Price {num(pool.price, 6)} τ / α</span>
      </div>
      <svg role="img" aria-label="Short proceeds and price by snapshot, independently scaled" viewBox="0 0 600 108" preserveAspectRatio="none">
        {series.map((r,i) => {
          if (!r) return null;
          const prev = series[i-1];
          const h = peak ? r.proceeds / peak * 90 : 0;
          return <g key={frames[i].block}>
            <rect x={x(i)-step*.38} y={100-h} width={step*.76} height={h} fill="var(--zils)" opacity={i === index ? .85 : .32} />
            {prev && <line x1={x(i-1)} y1={y(prev.price)} x2={x(i)} y2={y(r.price)} stroke="var(--ink)" strokeWidth={2} />}
            <circle cx={x(i)} cy={y(r.price)} r={i === index ? 4 : 2} fill="var(--ink)" />
          </g>;
        })}
      </svg>
      <small>Each bar represents one snapshot. Scales run from 0 to {num(peak)} τ and {num(low,6)} to {num(high,6)} τ / α.</small>
      <label>Inspect snapshot
        <input type="range" min="0" max={frames.length-1} value={index} aria-valuetext={date(frames[index].time) + ' UTC'}
          onChange={e => select(Number(e.target.value))} />
      </label>
    </div>
  );
}

export function MarketBoard({ forecast, onOpen, amount, onAmount }: {
  forecast?: Feed['latest']; onOpen: (id: number) => void; amount: number; onAmount: (v: number) => void;
}) {
  const [frames, setFrames] = useState<MarketFrame[]>();
  const [error, setError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [block, setBlock] = useState<number>();
  const [focus, setFocus] = useState<Pool>();
  const chart = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focus) chart.current?.scrollIntoView({ block: 'center' });
  }, [focus]);
  const [sort, setSort] = useState<Sort>('share');
  const [dir, setDir] = useState(-1);
  const [query,setQuery] = useState('');
  const [filter,setFilter] = useState('all');
  const [checked, setChecked] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch('/api/shorting/markets', { signal: controller.signal });
        if (!res.ok) throw Error();
        const data = await res.json();
        if (!controller.signal.aborted) { setFrames(data); setError(false); }
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) setChecked(Date.now());
      }
    }
    void load();
    const timer = window.setInterval(load, 300000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [refresh]);
  const retry = <button className={design.anchorLink} onClick={() => setRefresh(v => v+1)}>Refresh markets</button>;
  if (!frames) return <div role="status">{error ? <>Market snapshots unavailable. {retry}</> : 'Loading mainnet markets…'}</div>;
  const last = frames.length-1;
  const chosen = frames.findIndex(f => f.block === block);
  const index = chosen === -1 ? last : chosen;
  const frame = frames[index];
  const select = (i: number) => setBlock(i === last ? undefined : frames[i].block);
  const rows = compareMarkets(frames, index, forecast);
  const scored = rows.filter(r => r.drop !== null).length;
  const overlap = rows.filter(r => r.group === 'both').length;
  const marketOnly = rows.filter(r => r.group === 'market').length;
  const modelOnly = rows.filter(r => r.group === 'model').length;
  const shown = rows.filter(r => {
    const search = query.trim().toLowerCase();
    if (!('sn' + r.id + ' ' + r.name).toLowerCase().includes(search)) return false;
    switch (filter) {
      case 'open': return r.proceeds > 0;
      case 'new': return r.first;
      case 'low': return r.room < amount;
      case 'gap': return r.room < amount && r.pool*frame.cap/100 >= amount;
      case 'different': return r.group === 'market' || r.group === 'model';
      case 'all': return true;
      default: return r.group === filter;
    }
  }).sort((a,b) => {
    const x = a[sort], y = b[sort];
    if (x === null || y === null) return Number(x === null) - Number(y === null) || a.id - b.id;
    return dir*(x-y) || a.id-b.id;
  });
  const selected = focus ? rows.find(r => samePool(r, focus)) : undefined;
  const peak = Math.max(1,...frames.map(total));
  return (
    <div className={s.board}>
      <div className={s.boardHead}>
        <h2 className={s.h2}>Short activity by subnet</h2>
        {retry}
      </div>
      {(error || checked - frames[last].time > 2*3600000) &&
        <p role="status" className={s.capWarn}>Market feed delayed. Last snapshot {date(frames[last].time)} UTC.</p>}
      <div className={s.tape}>
        <div className={s.boardHead}>
          <strong>{rows.filter(r => r.proceeds > 0).length} of {rows.length} markets with open shorts · {num(total(frame),1)} TAO</strong>
          <span>{index === last ? 'Latest' : 'Replay'} · {date(frame.time)} UTC · Block {num(frame.block,0)} · {frame.enabled ? frame.cap + '% cap' : 'New shorts disabled'}</span>
        </div>
        <div className={s.bars} role="group" aria-label="Market snapshots">
          {frames.map((f,i) => (
            <button key={f.block} aria-pressed={index === i} onClick={() => select(i)}
              title={date(f.time)+' UTC · '+num(total(f))+' TAO'} aria-label={date(f.time)+' UTC · '+num(total(f))+' TAO'}>
              {frames.length <= 8 && <span>{num(total(f),0)}</span>}
              <i style={{ height: Math.max(2, total(f)/peak*56) }} />
              {frames.length <= 8 && <span>{date(f.time).slice(-5)}</span>}
            </button>
          ))}
        </div>
        <div className={s.boardHead}>
          <span>Outstanding short proceeds · {date(frames[0].time)} to {date(frames[last].time)} UTC</span>
          <select className={s.select} aria-label="Snapshot time" value={index} onChange={e=>select(Number(e.target.value))}>
            {frames.map((f,i) => <option key={f.block} value={i}>{date(f.time)} UTC {i===last ? '(latest)' : ''}</option>)}
          </select>
        </div>
      </div>
      <div className={s.controls}>
        <input className={s.input} type="search" aria-label="Search markets" placeholder="Find a subnet" value={query} onChange={e=>setQuery(e.target.value)} />
        <select className={s.select} aria-label="Filter markets" value={filter} onChange={e=>setFilter(e.target.value)}>
          <option value="all">All markets</option><option value="open">Open shorts</option>
          <option value="new">New since prior snapshot</option><option value="low">Below requested room</option>
          <option value="gap">Pool estimate misses limit</option><option value="different">Zils vs market · disagree</option>
          <option value="market">Market top 20 only</option><option value="model">Zils top 20 only</option>
          <option value="both">Both top 20</option>
        </select>
        <label>Compare room with <input className={s.simInput} type="number" min="0" max="10000" step="any"
          value={amount} onChange={e=>onAmount(Math.min(10000,Math.max(0,Number(e.target.value))))} /> TAO</label>
        <span>{shown.length} shown · {shown.filter(r => r.room < amount).length} below {amount} τ</span>
      </div>
      {scored > 0 && forecast ? <>
        <div role="group" aria-label="Top 20 overlap" className={s.compare}>
          {([['both','Both',overlap], ['model','Zils only',modelOnly], ['market','Market only',marketOnly]] as const)
            .map(([key,label,count]) => <button key={key} className={s.quickLink} aria-pressed={filter===key}
              data-active={filter===key} onClick={()=>setFilter(filter===key?'all':key)}>{label} ({count})</button>)}
        </div>
        <p className={s.boardNote}>
        Zils vs market · Top 20 by forecast chance of a ≥10% weekly drop versus top 20 by positive short share.
        Compared across {scored} matched subnets using the {forecast.date} UTC forecast.
        </p></> : <p className={s.boardNote}>No matching forecast available for this block. Later forecasts are excluded.</p>}
      {focus && <div ref={chart} className={s.historyPlot}>
        <div className={s.boardHead}>
          <strong>Positioning history</strong>
          {selected?.drop != null && <button className={design.anchorLink} onClick={()=>onOpen(selected.id)}>Open SN{selected.id} simulator</button>}
          <button className={s.quickLink} onClick={()=>setFocus(undefined)}>Close history</button>
        </div>
        {selected ? <PositionChart frames={frames} pool={selected} index={index} select={select} /> :
          <p>SN{focus.id} was absent or had a different registration at this block.</p>}
      </div>}
      <div className={`${design.dataTableWrap} ${s.marketScroll}`} tabIndex={0} role="region" aria-label="Short activity leaderboard">
        <table className={`${design.dataTable} ${s.table}`}>
          <thead><tr>
            {(Object.keys(columns) as Sort[]).map(key => <th key={key} scope="col" aria-sort={key===sort ? dir===1?'ascending':'descending' : undefined}>
              <button onClick={()=>{setDir(key===sort ? -dir : key==='id'||key==='room' ? 1 : -1);setSort(key);}}>
                {columns[key]}{key===sort ? dir===1?' ↑':' ↓':''}
              </button>
            </th>)}
            <th scope="col">Top 20</th>
          </tr></thead>
          <tbody>
            {shown.map(r => (
              <tr key={r.id} className={r.id===selected?.id?s.rowHighlight:undefined}>
                <td><button aria-pressed={r.id===selected?.id} onClick={()=>setFocus(r)}>SN{r.id} {r.name}</button></td>
                <td className={r.room<amount?s.lowRoom:undefined}>{num(r.room,4)}</td>
                <td>{num(r.share,3)}%</td><td>{num(r.proceeds)}</td>
                <td>{r.change===null?'—':(r.change>0?'+':'')+num(r.change)}</td>
                <td>{r.drop===null?'—':num(r.drop*100,1)+'%'}</td>
                <td>{r.move===null?'—':num(r.move)+'%'}</td><td>{r.next===null?'—':num(r.next)+'%'}</td>
                <td>{num(r.pool,0)}</td><td>{labels[r.group]}</td>
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={10}>No matching markets. Try another filter or snapshot.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className={s.boardNote}>The archive targets hourly updates. Select a subnet for price and positioning history. Short share is outstanding proceeds divided by pool TAO.
        Orange room values fall below the amount entered. Room is a snapshot of capacity under the cap. Other limits can apply.
        Changes use adjacent snapshots. Next move is for replay only. A dash means no comparable observation.</p>
    </div>
  );
}
