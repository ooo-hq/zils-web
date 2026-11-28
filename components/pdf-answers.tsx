'use client';

import { useState } from 'react';
import type { ReadDocument } from '@/lib/training-documents';
import { PdfPreview } from '@/components/pdf-preview';
import css from './train-table.module.css';

const look = { root: css.pdfPage, bar: css.pdfPageBar, page: css.pdfSheet, note: css.pdfPageNote, button: css.inline };

/** One PDF as one row of the table, enlarged: the page it reads on the left of the line, its answer on the right (ZIL-228). */
export function PdfAnswers({ documents, answers, onAnswer, locked }: { documents: ReadDocument[]; answers: string[]; onAnswer: (index: number, answer: string) => void; locked: boolean }) {
  const [index, setIndex] = useState(() => Math.max(0, answers.findIndex(answer => !answer.trim())));
  const doc = documents[index];
  const answered = answers.filter(answer => answer.trim()).length;
  const known = [...new Set(answers.map(answer => answer.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const nextMissing = (from: number, filled = answers) => {
    for (let step = 1; step <= documents.length; step++) {
      const at = (from + step) % documents.length;
      if (!filled[at]?.trim()) return at;
    }
    return -1;
  };
  function choose(answer: string) {
    onAnswer(index, answer);
    const next = nextMissing(index, answers.map((value, at) => at === index ? answer : value));
    if (next >= 0) setIndex(next);
  }
  if (!doc) return null;
  const { page_count: pages, pages_used: used } = doc.extracted;
  const current = answers[index] ?? '';

  return <section className={css.pdfRow} aria-label="Answers for your PDFs">
    <div className={css.pdfReads}>
      <p className={css.pdfSide}>It reads</p>
      <PdfPreview key={index} file={doc.file} pagesUsed={used} look={look} />
    </div>
    <div aria-hidden="true" className={css.pdfSeam} />
    <div className={css.pdfDecides}>
      <p className={`${css.pdfSide} ${css.pdfSideDecide}`}>It decides</p>
      <h3 className={css.pdfName}>{doc.path}</h3>
      <p className={css.pdfMeta}>Zils reads {used === 1 ? 'page 1' : `pages 1–${used}`} of {pages}{used < pages || doc.extracted.truncated ? '. The rest is left out.' : '.'}</p>
      <label className={css.pdfField}>
        <span className={css.visuallyHidden}>Its answer</span>
        <input value={current} disabled={locked} maxLength={100} placeholder="Its answer" onChange={event => onAnswer(index, event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && current.trim()) choose(current.trim()); }} />
      </label>
      {known.length > 0 && <div className={css.pdfKnown} role="group" aria-label="Answers used so far">{known.slice(0, 20).map(answer => <button type="button" key={answer} aria-pressed={current.trim() === answer} disabled={locked} onClick={() => choose(answer)}>{answer}</button>)}</div>}
      <div className={css.pdfProgress}>
        <span className={css.pdfMeter} aria-hidden="true"><span style={{ width: `${(answered / documents.length) * 100}%` }} /></span>
        <span aria-live="polite">{answered === documents.length ? `All ${documents.length.toLocaleString()} answered` : `${answered.toLocaleString()} of ${documents.length.toLocaleString()} answered`}</span>
      </div>
      <div className={css.pdfSteps}>
        <button type="button" className={css.inline} disabled={index === 0} onClick={() => setIndex(index - 1)}>Previous PDF</button>
        <span className={css.count}>{index + 1} of {documents.length}</span>
        <button type="button" className={css.inline} disabled={index === documents.length - 1} onClick={() => setIndex(index + 1)}>Next PDF</button>
      </div>
      <details className={css.pdfText}><summary>The text Zils reads</summary><pre>{doc.extracted.text}</pre></details>
    </div>
  </section>;
}
