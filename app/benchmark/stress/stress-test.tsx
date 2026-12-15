'use client';

import { useState } from 'react';
import data from '@/public/decision-stress.json';
import s from '../benchmark.module.css';
import styles from './stress.module.css';

const steps = ['Original', 'Typos', 'Distractors', 'Long text'];
const percent = (v: number) => (100 * v).toFixed(1) + '%';
const points = (v: number) => (v > 0 ? '+' : '') + (v * 100).toFixed(1);

export function StressTest() {
  const [task, setTask] = useState(data[0]);
  const [level, setLevel] = useState(1);
  const rows = task.models.map((model, index) => ({
    ...model.levels[level],
    name: model.name,
    color: index === 0 ? 'var(--zils-accent)' : 'var(--contrast)',
    delta: model.levels[level].score - model.levels[0].score,
  })).sort((a, b) => b.score - a.score);

  return (
    <section className={styles.test} aria-label="Stress test results">
      <div className={s.tracks}>
        {data.map(d => (
          <button key={d.name} aria-pressed={d === task} onClick={() => setTask(d)}>{d.name}</button>
        ))}
      </div>
      <div className={styles.experiment}>
        <div className={styles.condition} aria-live="polite">
          <div className={styles.meta}>{task.cases.toLocaleString('en-US')} cases · {task.absent ? 'Synthetic spans' : 'Public intents'}</div>
          <h2><span>0{level}</span> {steps[level]}</h2>
          <p>{task.changes[level]}</p>
          <div className={styles.legend}>
            {rows.map(r => (
              <div key={r.name}>
                <i style={{ background: r.color }} />{r.name}<b>{percent(r.score)}</b>
              </div>
            ))}
          </div>
        </div>
        <div className={styles.plot}>
          <div className={styles.axis}>{task.metric}</div>
          <div className={styles.graph} aria-hidden="true">
            {[0, 25, 50, 75, 100].map(tick => (
              <div key={tick} className={styles.grid} style={{ bottom: tick + '%' }}><span>{tick}%</span></div>
            ))}
            <div className={styles.cursor} style={{ left: level / 3 * 100 + '%' }} />
            {task.models.map((model, i) => (
              <div key={model.name} style={{ color: i === 0 ? 'var(--zils-accent)' : 'var(--contrast)' }}>
                <svg viewBox="0 0 300 100" preserveAspectRatio="none">
                  <polyline points={model.levels.map((r, j) => [j * 100, 100 - r.score * 100].join(',')).join(' ')}
                    fill="none" stroke="currentColor" strokeWidth="2.5" strokeDasharray={i ? '6 4' : undefined} vectorEffect="non-scaling-stroke" />
                </svg>
                {model.levels.map((r, j) => (
                  <i key={j} className={j === level ? styles.active : ''} style={{ bottom: r.score * 100 + '%', left: j / 3 * 100 + '%' }} />
                ))}
              </div>
            ))}
          </div>
          <input aria-label="Difficulty" aria-valuetext={steps[level]} type="range" min={0} max={3}
            step={1} value={level} onChange={e => setLevel(e.target.valueAsNumber)} />
          <div className={styles.ticks}>
            {steps.map((name, i) => (
              <button key={name} aria-pressed={level === i} onClick={() => setLevel(i)}
                style={{ left: i / 3 * 100 + '%' }}>{name}</button>
            ))}
          </div>
        </div>
      </div>
      <div className={styles.scroll}>
        <table className={styles.scores}>
          <caption className="sr-only">{task.name}, {steps[level]} compared with the original</caption>
          <thead><tr>
            <th scope="col">Model</th><th scope="col">{task.metric}</th><th scope="col">Change (pp)</th>
            <th scope="col">{task.secondary}</th><th scope="col">Lost</th><th scope="col">Recovered</th>
            {task.absent > 0 && <th scope="col">False answers</th>}
          </tr></thead>
          <tbody>{rows.map(r => (
            <tr key={r.name}>
              <th scope="row">{r.name}</th><td data-title={task.metric}>{percent(r.score)}</td><td data-title="Change (pp)">{points(r.delta)}</td>
              <td data-title={task.secondary}>{percent(r.secondary)}</td><td data-title="Lost">{r.lost}</td><td data-title="Recovered">{r.gained}</td>
              {task.absent > 0 && <td data-title="False answers">{r.falseAnswers} / {task.absent}</td>}
            </tr>
          ))}</tbody>
        </table>
      </div>
      <div className={s.notes}>
        <p>{task.absent ? 'False answers count cases where the model returned a span despite no answer being present.' : 'Only the two local classifiers were rerun. The other Banking77 models have original scores only.'}</p>
        <p>Zils · Local CPU · 14 Dec 2026</p>
      </div>
      {task.controls.length > 0 && (
        <details className={styles.control} open={level === 3} key={level}>
          <summary>Why did the character model switch to “automatic top-up”?</summary>
          <p>In a follow-up on the longest inputs, we changed one word in all ten copies of the receipt. Each replacement has the same length. The model stopped predicting “automatic top-up” for most messages, but its accuracy stayed low.</p>
          <table className={styles.probe}>
            <caption className="sr-only">Character TF-IDF predictions on 1,500 Banking77 cases per wording</caption>
            <thead><tr><th scope="col">Receipt wording</th><th scope="col">Top-up predictions</th><th scope="col">Accuracy</th></tr></thead>
            <tbody>{task.controls.map(c => (
              <tr key={c.phrase}>
                <th scope="row">{c.phrase}</th><td>{c.topUps.toLocaleString('en-US')}</td><td>{percent(c.correct / task.cases)}</td>
              </tr>
            ))}</tbody>
          </table>
        </details>
      )}
    </section>
  );
}
