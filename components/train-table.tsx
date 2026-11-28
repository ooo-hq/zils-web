'use client';

import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { flushSync } from 'react-dom';
import { useRouter } from 'next/navigation';
import { Upload } from 'lucide-react';
import { readSpreadsheet, type SpreadsheetSheet } from '@/lib/training-spreadsheet';
import { prepareTraining, type CsvData } from '@/lib/training-csv';
import { leaks } from '@/lib/training-review';
import { answerLabel, guessColumns, readiness, type Columns } from '@/lib/train-table';
import { TeachingSubmission } from '@/components/teaching-submission';
import { useAuthSession } from '@/components/auth-session';
import { gatewayTable, relayReportApi } from '@/lib/relay-report';
import { TrainSources, type Teach } from '@/components/train-sources';
import { TeachByExample } from '@/components/teach-by-example';
import type { TrainingConfig } from '@/lib/training-config';
import { Section } from '@/components/workspace-page';
import button from '@/components/site/site-button.module.css';
import css from './train-table.module.css';
import { documentLimits, documentsTable, extractDocument, readDocuments, splitDrop, type DocumentFailure, type DocumentLimits, type DocumentSource, type ReadDocument } from '@/lib/training-documents';
import { droppedSources, inputSources } from '@/components/training-intake';
import { PdfAnswers } from '@/components/pdf-answers';

const SHOWN = 6;
const fmt = (n: number) => n.toLocaleString();
const examples = (n: number) => `${fmt(n)} ${n === 1 ? 'example' : 'examples'}`;
const list = (items: string[]) => items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
type Role = 'reads' | 'decides' | 'group' | 'unused';

/** Animate a column crossing the line, where the browser can and the visitor allows motion. */
function moving(update: () => void) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (!doc.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return update();
  doc.startViewTransition(() => flushSync(update));
}

/** The start of training on /train: the ways in, then whichever was picked, in place. A file or a gateway question becomes one
    screen of the customer's own rows, split by a line: left is what the model reads, right is the one column it decides.
    `by` (examples or photos) opens the step-by-step teaching. */
export function TrainTable({ config, gateway, by }: { config: TrainingConfig | null; gateway?: string; by?: string }) {
  const [file, setFile] = useState('');
  const [sheets, setSheets] = useState<SpreadsheetSheet[]>([]);
  const [data, setData] = useState<CsvData | null>(null);
  const [columns, setColumns] = useState<Columns>({ decide: '', group: '', reads: [], unused: [] });
  const [menu, setMenu] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [over, setOver] = useState(false);
  const [working, setWorking] = useState(false);
  const [stage, setStage] = useState<'edit' | 'review'>('edit');
  const [question, setQuestion] = useState('');
  const [locked, setLocked] = useState(false);
  const [teach, setTeach] = useState<Teach | null>(by === 'photos' ? { start: 'images' } : by === 'examples' ? { start: 'guided' } : null);
  const [docLimits, setDocLimits] = useState<DocumentLimits | null>(null);
  const [documents, setDocuments] = useState<ReadDocument[]>([]);
  const [failures, setFailures] = useState<DocumentFailure[]>([]);
  const [reading, setReading] = useState<{ text: string; done: number; total: number } | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const { client, session } = useAuthSession(config ?? undefined);

  // Opened from a gateway question: its saved messages and answers are the table.
  const relay = useMemo(() => client && config?.decisionApiUrl ? relayReportApi(config.decisionApiUrl, async () => (await client.auth.getSession()).data.session?.access_token || '') : null, [client, config?.decisionApiUrl]);
  useEffect(() => {
    if (!gateway || !relay || !session) return;
    const controller = new AbortController();
    setWorking(true); setError('');
    relay.rows(gateway, controller.signal)
      .then(saved => {
        const table = gatewayTable(saved);
        setFile('gateway'); setSheets([]); setData(table.data); setColumns(table.columns); setQuestion(table.question); setStage('edit');
      })
      .catch(failure => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'The saved messages could not be loaded.'); })
      .finally(() => { if (!controller.signal.aborted) setWorking(false); });
    return () => controller.abort();
  }, [gateway, relay, session]);

  // PDFs are offered only when the training API reads them.
  useEffect(() => {
    if (!config?.apiUrl) return;
    const controller = new AbortController();
    void documentLimits(config.apiUrl, fetch, controller.signal).then(limits => { if (!controller.signal.aborted) setDocLimits(limits); });
    return () => controller.abort();
  }, [config?.apiUrl]);

  const ready = useMemo(() => data ? readiness(data, columns) : null, [data, columns]);
  const giveaways = useMemo(() => new Set(data && columns.decide ? leaks(data, columns.decide, columns.reads).map(l => l.column) : []), [data, columns]);

  // Answers with few examples, counted over the rows that train.
  const thin = useMemo(() => {
    if (!ready) return [];
    const at = ready.report.data.headers.indexOf(columns.decide);
    return ready.outcomes.filter(o => ready.report.data.rows.filter(row => row[at]?.trim() === o).length < 20);
  }, [ready, columns.decide]);

  function show(next: CsvData | undefined) {
    setData(next ?? null); setMenu(null); setStage('edit');
    if (next) setColumns(guessColumns(next));
  }
  async function read(picked: File[] | DocumentSource[]) {
    setError(''); setFailures([]);
    const sources = picked.map(item => item instanceof File ? { file: item, path: item.name } : item);
    if (!sources.length) return;
    if (sources.every(s => s.file.type.startsWith('image/'))) { setError('Photos train through the photo setup for now. Pick “Decide from photos” under Type examples.'); return; }
    let split: ReturnType<typeof splitDrop>;
    try { split = splitDrop(sources); } catch (failure) { setError(failure instanceof Error ? failure.message : 'Choose a data file or PDFs.'); return; }
    if (split.kind === 'documents') return readPdfs(split.sources);
    const chosen = split.file;
    setWorking(true);
    try {
      const found = await readSpreadsheet(chosen);
      setFile(chosen.name); setSheets(found);
      const first = found.find(sheet => sheet.data);
      if (!first) throw new Error(found[0]?.error || 'No sheet in this file has examples.');
      show(first.data);
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'That file could not be read.'); }
    finally { setWorking(false); if (picker.current) picker.current.value = ''; }
  }
  async function readPdfs(sources: DocumentSource[]) {
    if (!docLimits || !client || !config) { setError('PDFs come later. For now, put each document’s text in a spreadsheet column and drop the spreadsheet.'); return; }
    const token = async () => (await client.auth.getSession()).data.session?.access_token || '';
    setWorking(true); setReading({ text: 'Reading PDFs…', done: 0, total: sources.length });
    try {
      const result = await readDocuments(sources, (file, signal) => extractDocument(config.apiUrl, token, file, { signal }), { limits: docLimits, onProgress: (done, total) => setReading({ text: `Reading PDFs… ${fmt(done)} of ${fmt(total)}`, done, total }) });
      setFailures(result.failures);
      if (!result.documents.length) { setError(result.failures.length === 1 ? result.failures[0].reason : 'None of these PDFs could be read. Check the reasons below.'); return; }
      const table = documentsTable(result.documents);
      setDocuments(result.documents); setFile(`${fmt(result.documents.length)} ${result.documents.length === 1 ? 'PDF' : 'PDFs'}`); setSheets([]);
      setData(table); setMenu(null); setStage('edit');
      setColumns({ decide: 'answer', group: '', reads: ['text'], unused: ['file'] });
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'These PDFs could not be read.'); }
    finally { setWorking(false); setReading(null); if (picker.current) picker.current.value = ''; if (folder.current) folder.current.value = ''; }
  }
  function answer(index: number, value: string) {
    setData(current => current && { ...current, rows: current.rows.map((row, at) => at === index ? row.map((cell, column) => current.headers[column] === 'answer' ? value : cell) : row) });
  }
  async function example() {
    setError(''); setWorking(true);
    try {
      const response = await fetch('/training/support-routing-example.csv');
      if (!response.ok) throw new Error('The example could not be loaded.');
      await read([new File([await response.text()], 'support-routing-example.csv', { type: 'text/csv' })]);
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'The example could not be loaded.'); }
    finally { setWorking(false); }
  }
  function drop(event: DragEvent) { event.preventDefault(); setOver(false); if (!locked) void droppedSources(event.dataTransfer).then(read); }
  function assign(column: string, role: Role) {
    setMenu(null);
    moving(() => setColumns(c => {
      const without = { decide: c.decide === column ? '' : c.decide, group: c.group === column ? '' : c.group, reads: c.reads.filter(x => x !== column), unused: c.unused.filter(x => x !== column) };
      if (role === 'reads') return { ...without, reads: [...without.reads, column] };
      if (role === 'unused') return { ...without, unused: [...without.unused, column] };
      if (role === 'group') return { ...without, group: column, reads: c.group ? [...without.reads, c.group] : without.reads };
      // One decision per run for now: the column it decided before goes back to the left.
      return { ...without, decide: column, reads: c.decide && c.decide !== column ? [...without.reads, c.decide] : without.reads };
    }));
  }
  function train() {
    if (!ready || ready.problem) return;
    setQuestion(q => q || (documents.length ? 'What kind of document is this?' : ready.answer.type === 'yesno' ? `${columns.decide}: yes or no?` : `Which ${columns.decide}?`));
    setStage('review');
  }

  const roleOf = (c: string): Role => c === columns.decide ? 'decides' : c === columns.group ? 'group' : columns.reads.includes(c) ? 'reads' : 'unused';
  const value = (row: string[], c: string) => row[data!.headers.indexOf(c)] ?? '';
  const header = (c: string) => {
    const role = roleOf(c);
    return <th key={c} scope="col" className={role === 'decides' ? css.decideHead : css.seeHead} style={{ viewTransitionName: `head-${slug(c) || 'col'}` }}>
      <button className={css.colButton} aria-haspopup="menu" aria-expanded={menu === c} disabled={locked} onClick={() => setMenu(m => m === c ? null : c)}>
        <span className={css.colName}>{c}</span>
        {role === 'decides' && ready && <span className={css.colRole}>{answerLabel(ready.answer)}</span>}
      </button>
      {role === 'reads' && giveaways.has(c) && <span className={css.leak}>Gives away the answer</span>}
      {menu === c && <div role="menu" className={css.menu}>
        {role !== 'reads' && <button role="menuitem" onClick={() => assign(c, 'reads')}>It reads this</button>}
        {role !== 'decides' && <button role="menuitem" onClick={() => assign(c, 'decides')}>It decides this</button>}
        {role !== 'group' && <button role="menuitem" onClick={() => assign(c, 'group')}>Rows with the same {c} belong together</button>}
        {role !== 'unused' && <button role="menuitem" onClick={() => assign(c, 'unused')}>Don’t use it</button>}
      </div>}
    </th>;
  };
  const used = ready ? ready.report.included : 0;

  const pick = <div className={css.dropActions}>
    <button type="button" className={`${button.b} ${button.primary}`} disabled={working} onClick={() => picker.current?.click()}>{docLimits ? 'Choose files' : 'Choose a file'}</button>
    <input ref={picker} type="file" hidden multiple={Boolean(docLimits)} accept={`.csv,.xlsx,.json,.jsonl,.ndjson${docLimits ? ',.pdf' : ''}`} aria-label="Choose a file of examples" onChange={e => void read(inputSources(e.target.files))} />
    {docLimits && <>
      <button type="button" className={`${button.b} ${button.secondary}`} disabled={working} onClick={() => folder.current?.click()}>Choose a folder of PDFs</button>
      <input ref={folder} type="file" hidden {...{ webkitdirectory: '' }} aria-label="Choose a folder of PDFs" onChange={e => void read(inputSources(e.target.files).filter(s => /\.pdf$/i.test(s.file.name)))} />
    </>}
  </div>;
  const dropping = { onDragOver: (e: DragEvent) => { e.preventDefault(); if (!locked) setOver(true); }, onDragLeave: () => setOver(false), onDrop: drop };

  // Back to the four ways; a gateway question or ?by= in the address would otherwise reopen on reload.
  function another() {
    setData(null); setFile(''); setSheets([]); setStage('edit'); setTeach(null); setError(''); setDocuments([]); setFailures([]);
    if (gateway || by) router.replace('/train', { scroll: false });
  }

  if (teach) return <><Section label="Start training" /><TeachByExample config={config} start={teach.start} kind={teach.kind} onExit={another} key={`${teach.start}-${teach.kind}`} /></>;

  return <>
    {!data && <TrainSources onTeach={setTeach} relay={relay} file={<section className={css.drop} data-over={over} aria-label="Your examples" aria-busy={working} {...dropping}>
      <Upload size={22} strokeWidth={1.5} aria-hidden="true" />
      <p className={css.dropTitle}>{docLimits ? 'Drop a file or PDFs here' : 'Drop the file here'}</p>
      {pick}
      <p className={css.try}>Or try it with <button type="button" className={css.inline} disabled={working} onClick={() => void example()}>support tickets</button>.</p>
      {docLimits && <p className={css.try}>A spreadsheet, or PDFs: each PDF is one example. A folder named after the answer, like invoice/, fills it in; otherwise you pick it next. Scanned PDFs without text don’t work yet.</p>}
      {reading && <div role="status" className={css.reading}><span>{reading.text}</span><span className={css.pdfMeter} aria-hidden="true"><span style={{ width: `${reading.total ? (reading.done / reading.total) * 100 : 0}%` }} /></span></div>}
      {error && <p role="alert" className={css.error}>{error}</p>}
      {failures.length > 0 && <details className={css.failures} open><summary>{fmt(failures.length)} {failures.length === 1 ? 'PDF was' : 'PDFs were'} left out</summary><ul>{failures.slice(0, 50).map(f => <li key={f.path}>{f.path}: {f.reason}</li>)}</ul>{failures.length > 50 && <p>And {fmt(failures.length - 50)} more.</p>}</details>}
    </section>} />}

    {data && <section aria-label="Your examples" aria-busy={working} {...dropping}>
      <Section label="Your examples" action={!locked ? <button type="button" onClick={another}>Use another way</button> : undefined} />
      <div className={css.fileLine}>
        <span className={css.fileName}>{file}</span>
        {sheets.length > 1 && <select className={css.sheetPick} aria-label="Sheet" disabled={locked} onChange={e => show(sheets[Number(e.target.value)]?.data)}>{sheets.map((sheet, i) => <option key={sheet.name} value={i} disabled={!sheet.data}>{sheet.name}</option>)}</select>}
        {documents.length ? failures.length > 0 && <details className={css.failures}><summary>{fmt(failures.length)} left out</summary><ul>{failures.slice(0, 50).map(f => <li key={f.path}>{f.path}: {f.reason}</li>)}</ul>{failures.length > 50 && <p>And {fmt(failures.length - 50)} more.</p>}</details> : <span className={css.count}>{examples(data.rows.length)}</span>}
      </div>
      {documents.length > 0 && stage === 'edit' && <PdfAnswers documents={documents} answers={data.rows.map(row => row[2] ?? '')} onAnswer={answer} locked={locked} />}
      {!documents.length && <>
      <div className={css.tableWrap}>
        <table className={css.table}>
          <thead>
            <tr className={css.sides}><th colSpan={Math.max(1, columns.reads.length)} scope="colgroup">It reads</th><th aria-hidden="true" className={css.seam} /><th scope="colgroup" className={css.decideHead}>It decides</th></tr>
            <tr>{columns.reads.length ? columns.reads.map(header) : <th />}<th aria-hidden="true" className={css.seam} />{columns.decide ? header(columns.decide) : <th className={css.decideHead}><span className={css.colRole}>Choose a column</span></th>}</tr>
          </thead>
          <tbody>{data.rows.slice(0, SHOWN).map((row, i) => <tr key={i}>
            {columns.reads.length ? columns.reads.map(c => <td key={c} className={css.seeCell} style={{ viewTransitionName: `c${i}-${slug(c) || 'col'}` }}><span className={css.clamp}>{value(row, c)}</span></td>) : <td />}
            <td aria-hidden="true" className={css.seam} />
            <td className={css.decideCell} style={columns.decide ? { viewTransitionName: `c${i}-${slug(columns.decide) || 'col'}` } : undefined}>{columns.decide ? value(row, columns.decide) : ''}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {data.rows.length > SHOWN && <p className={css.notes}>{fmt(data.rows.length - SHOWN)} more {data.rows.length - SHOWN === 1 ? 'example' : 'examples'}</p>}
      <p className={css.notes}>{columns.group ? <>Rows with the same <button type="button" className={css.inline} disabled={locked} onClick={() => setMenu(m => m === columns.group ? null : columns.group)}>{columns.group}</button> stay together when testing.</> : 'Each row is a separate case.'}</p>
      {menu === columns.group && columns.group && <div role="menu" className={css.menu}><button role="menuitem" onClick={() => assign(columns.group, 'reads')}>It reads this</button><button role="menuitem" onClick={() => assign(columns.group, 'unused')}>Don’t use it</button></div>}
      {columns.unused.length > 0 && <p className={css.notes}>Not used: {columns.unused.map(c => <button type="button" key={c} className={css.inline} disabled={locked} onClick={() => assign(c, 'reads')}>{c}</button>)}</p>}
      <p className={css.hint}>Click a column’s name to move it across the line, keep related rows together, or leave it out.</p>
      </>}
      {error && <p role="alert" className={css.error}>{error}</p>}
    </section>}

    {data && ready && stage === 'edit' && <div className={css.bar}>
      <p className={css.summary} aria-live="polite">{documents.length && !ready.outcomes.length ? 'Give each PDF an answer to train.' : ready.problem || (documents.length ? <>Learns to pick {list(ready.outcomes.map(o => `“${o}”`))} by reading each PDF, using {examples(used)}.</> : <>Learns {columns.decide} ({answerLabel(ready.answer)}) from {list(columns.reads)}, using {examples(used)}.{ready.left > 0 && <> {fmt(ready.left)} left out: repeated, conflicting or empty.</>}</>)}</p>
      <button type="button" className={`${button.b} ${button.primary} ${css.train}`} disabled={Boolean(ready.problem)} onClick={train}>Train</button>
    </div>}

    {data && ready && stage === 'review' && <section aria-label="Before training">
      <Section label="Before training" />
      <div className={css.review}>
        <h3>Train on {examples(used)}?</h3>
        <p>{documents.length ? <>It learns to pick {list(ready.outcomes.map(o => `“${o}”`))} by reading each PDF.</> : <>It learns {columns.decide} ({answerLabel(ready.answer)}: {list(ready.outcomes.map(o => `“${o}”`))}) from {list(columns.reads)}.</>}{ready.left > 0 && ` ${examples(ready.left)} are left out because they repeat, conflict or are empty.`}</p>
        {gateway && thin.length > 0 && <p>Fewer than 20 examples of {list(thin.map(o => `“${o}”`))}. The model may rarely choose it.</p>}
        {used < 50 && <p>That’s a small set. A few hundred examples usually make a model you can rely on.</p>}
        <label className={css.question}><span>The question it answers, shown to the model with each example</span><textarea rows={2} maxLength={1000} value={question} disabled={locked} onChange={e => setQuestion(e.target.value)} /></label>
        {!locked && <div className={css.back}><button type="button" className={`${button.b} ${button.secondary}`} onClick={() => setStage('edit')}>Back</button></div>}
        <TeachingSubmission config={config} onLock={setLocked} privateOnly={Boolean(gateway)} onCreated={gateway && relay ? jobId => relay.note(gateway, { field: columns.decide, job_id: jobId, decision: question.trim(), outcomes: ready.outcomes }) : undefined} initialName={slug(documents.length ? ready.outcomes.join(' or ') : `${file.replace(/\.[a-z]+$/i, '')}-${columns.decide}`).slice(0, 64)} prepare={async name => {
          if (!question.trim()) throw new Error('Write the question it answers.');
          const prepared = await prepareTraining(ready.report.data, ready.mapping, { name, question: question.trim(), outcomes: ready.outcomes }, ready.independent);
          return { kind: 'text', files: prepared.files };
        }} />
      </div>
    </section>}
  </>;
}
