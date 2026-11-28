import { z } from 'zod';
import type { CsvData } from './training-csv';
import { serviceUrl, TrainingApiError } from './training';

/** PDFs in a training upload (ZIL-228). The training API reads each PDF's text and keeps nothing; the text
 * becomes one example's input, and the answer comes from the file's folder or is chosen during review. */
export const MAX_DOCUMENTS = 1000;
export const documentLimitsSchema = z.object({ formats: z.array(z.string()), max_bytes: z.number().int().positive(), max_chars: z.number().int().positive() });
export type DocumentLimits = z.infer<typeof documentLimitsSchema>;
export const extractedSchema = z.object({ text: z.string().min(1), page_count: z.number().int().positive(), pages_used: z.number().int().positive(), truncated: z.boolean(), extractor: z.string().min(1).max(200) });
export type ExtractedDocument = z.infer<typeof extractedSchema>;
export type DocumentSource = { file: File; path: string };
export type ReadDocument = { file: File; path: string; answer: string; extracted: ExtractedDocument };
export type DocumentFailure = { path: string; reason: string };

export const isPdf = (name: string) => /\.pdf$/i.test(name);

/** The folder directly holding the file names its answer; a file outside a folder has none yet. */
export function answerFromPath(path: string): string {
  const parts = path.split('/').filter(Boolean);
  const folder = parts.length > 1 ? parts[parts.length - 2].trim() : '';
  return folder.length <= 100 ? folder : '';
}

export function splitDrop(sources: DocumentSource[]): { kind: 'documents'; sources: DocumentSource[] } | { kind: 'data'; file: File } {
  if (!sources.length) throw new Error('Choose a data file or PDFs.');
  const pdfs = sources.filter(source => isPdf(source.file.name));
  if (pdfs.length === sources.length) return { kind: 'documents', sources };
  if (pdfs.length) throw new Error('Drop PDFs or one data file, not both.');
  if (sources.length > 1) throw new Error('Choose one data file at a time, or drop PDFs.');
  return { kind: 'data', file: sources[0].file };
}

const sizeLabel = (bytes: number) => bytes % (1024 * 1024) === 0 ? `${bytes / (1024 * 1024)} MiB` : `${bytes.toLocaleString('en-US')}-byte`;

export async function readDocuments(sources: DocumentSource[], extract: (file: File, signal?: AbortSignal) => Promise<ExtractedDocument>, options: { limits: DocumentLimits; concurrency?: number; signal?: AbortSignal; onProgress?: (done: number, total: number) => void }) {
  if (sources.length > MAX_DOCUMENTS) throw new Error(`Use at most ${MAX_DOCUMENTS.toLocaleString('en-US')} PDFs in one run.`);
  const results: (ReadDocument | DocumentFailure)[] = new Array(sources.length);
  let next = 0, done = 0;
  const worker = async () => {
    while (next < sources.length) {
      const index = next++, { file, path } = sources[index];
      if (file.size > options.limits.max_bytes) results[index] = { path, reason: `Larger than the ${sizeLabel(options.limits.max_bytes)} limit.` };
      else {
        try { results[index] = { file, path, answer: answerFromPath(path), extracted: await extract(file, options.signal) }; }
        catch (error) {
          // A lost session or a cancelled read applies to every file: stop instead of listing each one as failed.
          if ((error instanceof TrainingApiError && error.status === 401) || options.signal?.aborted) throw error;
          results[index] = { path, reason: error instanceof Error ? error.message : 'This PDF could not be read.' };
        }
      }
      options.onProgress?.(++done, sources.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(options.concurrency ?? 2, sources.length) }, worker));
  return {
    documents: results.filter((item): item is ReadDocument => 'extracted' in item),
    failures: results.filter((item): item is DocumentFailure => 'reason' in item),
  };
}

export function documentsTable(documents: ReadDocument[]): CsvData {
  return { headers: ['file', 'text', 'answer'], rows: documents.map(item => [item.path, item.extracted.text, item.answer]), sourceRows: documents.map((_, index) => index + 1) };
}

const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export async function extractDocument(baseUrl: string, token: () => Promise<string>, file: File, options: { request?: typeof fetch; signal?: AbortSignal; wait?: (ms: number) => Promise<unknown> } = {}): Promise<ExtractedDocument> {
  const request = options.request ?? fetch, wait = options.wait ?? pause;
  for (let attempt = 0; ; attempt++) {
    const accessToken = await token();
    if (!accessToken) throw new TrainingApiError('Your session expired. Sign in again.', 401);
    let response: Response;
    try {
      response = await request(`${serviceUrl(baseUrl)}/v1/documents/extract`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/pdf' }, body: file, signal: options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(60_000)]) : AbortSignal.timeout(60_000), cache: 'no-store', credentials: 'omit', redirect: 'error' });
    } catch (error) {
      if (options.signal?.aborted) throw error;
      throw new Error('Cannot reach the training coordinator. Check your connection and try again.');
    }
    const data: unknown = await response.json().catch(() => null);
    if (response.status === 503 && attempt < 5) { await wait(1000 * 2 ** attempt); continue; }
    if (!response.ok) {
      const error = z.object({ error: z.string().max(2000) }).safeParse(data);
      throw new TrainingApiError(response.status === 401 ? 'Your session expired. Sign in again.' : error.success ? error.data.error : `Reading the PDF failed (${response.status}).`, response.status);
    }
    const parsed = extractedSchema.safeParse(data);
    if (!parsed.success) throw new Error('The coordinator returned an unsupported response. Refresh or contact the operator.');
    return parsed.data;
  }
}

/** PDF support and its limits, or null when the training API does not offer it. */
export async function documentLimits(baseUrl: string, request: typeof fetch = fetch, signal?: AbortSignal): Promise<DocumentLimits | null> {
  try {
    const response = await request(`${serviceUrl(baseUrl)}/v1/config`, { cache: 'no-store', credentials: 'omit', redirect: 'error', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(5_000)]) : AbortSignal.timeout(5_000) });
    if (!response.ok) return null;
    const parsed = z.object({ documents: documentLimitsSchema }).safeParse(await response.json());
    return parsed.success && parsed.data.documents.formats.includes('pdf') ? parsed.data.documents : null;
  } catch { return null; }
}
