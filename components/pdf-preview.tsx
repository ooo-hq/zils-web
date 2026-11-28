'use client';

import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import styles from '@/app/(home)/train/train.module.css';

type Look = { root: string; bar: string; page: string; note: string; button: string };
const older: Look = { root: styles.pdfPreview, bar: styles.pdfPreviewBar, page: styles.pdfPreviewPage, note: styles.localNote, button: styles.secondary };

/** Shows a PDF's pages (give each file its own `key`, so a new file starts on page 1) in this tab so its answer can be chosen by looking at it. Display only: the text
 * the model learns from comes from the training API, not from this renderer. `look` lets each page style it in its own system. */
export function PdfPreview({ file, pagesUsed, look = older }: { file: File; pagesUsed: number; look?: Look }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false, task: { destroy: () => Promise<void> } | null = null;
    void (async () => {
      try {
        const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist');
        GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
        const loading = task = getDocument({ data: new Uint8Array(await file.arrayBuffer()), useWorkerFetch: false, useSystemFonts: true, disableFontFace: true });
        loading.onPassword = () => { void loading.destroy(); };
        const loaded = await loading.promise;
        if (!cancelled) setPdf(loaded);
      } catch { if (!cancelled) setError('This PDF cannot be shown here. Its text was read; check it below.'); }
    })();
    return () => { cancelled = true; void task?.destroy(); };
  }, [file]);

  useEffect(() => {
    if (!pdf || !canvas.current) return;
    let task: { cancel: () => void; promise: Promise<void> } | null = null, cancelled = false;
    void (async () => {
      const current = await pdf.getPage(page).catch(() => null); // rejects when the preview closes mid-load
      if (!current || cancelled || !canvas.current) return;
      const width = canvas.current.parentElement?.clientWidth || 480;
      const ratio = window.devicePixelRatio || 1;
      const viewport = current.getViewport({ scale: width / current.getViewport({ scale: 1 }).width });
      canvas.current.width = Math.floor(viewport.width * ratio); canvas.current.height = Math.floor(viewport.height * ratio);
      canvas.current.style.width = `${viewport.width}px`; canvas.current.style.height = `${viewport.height}px`;
      task = current.render({ canvas: canvas.current, viewport, transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0] });
      await task.promise.catch(() => {});
    })();
    return () => { cancelled = true; task?.cancel(); };
  }, [pdf, page]);

  const count = pdf?.numPages ?? 0;
  return <div className={look.root}>
    <div className={look.bar}>
      <span aria-live="polite">{count ? `Page ${page} of ${count}` : error ? '' : 'Opening…'}</span>
      {count > 1 && <div><button type="button" className={look.button} disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous page</button><button type="button" className={look.button} disabled={page >= count} onClick={() => setPage(page + 1)}>Next page</button></div>}
    </div>
    {error ? <p className={look.note}>{error}</p> : <div className={look.page} data-unread={page > pagesUsed}><canvas ref={canvas} aria-label={`Page ${page} of ${file.name}`} /></div>}
    {page > pagesUsed && <p className={look.note}>Zils does not read this page. It reads pages 1–{pagesUsed}.</p>}
  </div>;
}
