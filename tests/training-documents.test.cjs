const { test } = require('node:test');
const assert = require('node:assert/strict');
const { answerFromPath, documentLimits, documentsTable, extractDocument, readDocuments, splitDrop, MAX_DOCUMENTS } = require('../.private/test-build/training-documents.js');

const extracted = (text, extra = {}) => ({ text, page_count: 3, pages_used: 2, truncated: true, extractor: 'pdfium-7000/rule-1', ...extra });
const pdf = (name, size = 10) => new File([new Uint8Array(size)], name, { type: 'application/pdf' });
const limits = { formats: ['pdf'], max_bytes: 1000, max_chars: 12000 };

test('the answer comes from the folder that holds the file, and only from a folder', () => {
  assert.equal(answerFromPath('invoice/a-1001.pdf'), 'invoice');
  assert.equal(answerFromPath('dataset/purchase order/po-17.pdf'), 'purchase order');
  assert.equal(answerFromPath('a-1001.pdf'), '');
  assert.equal(answerFromPath(`${'x'.repeat(101)}/a.pdf`), '');
});

test('a drop is either PDFs or one data file, never a mix', () => {
  assert.deepEqual(splitDrop([{ file: pdf('a.pdf'), path: 'a.pdf' }, { file: pdf('B.PDF'), path: 'x/B.PDF' }]).kind, 'documents');
  assert.equal(splitDrop([{ file: new File(['a'], 'data.csv'), path: 'data.csv' }]).kind, 'data');
  assert.throws(() => splitDrop([{ file: pdf('a.pdf'), path: 'a.pdf' }, { file: new File(['a'], 'data.csv'), path: 'data.csv' }]), /PDFs or one data file/);
  assert.throws(() => splitDrop([{ file: new File(['a'], 'a.csv'), path: 'a.csv' }, { file: new File(['b'], 'b.csv'), path: 'b.csv' }]), /one data file/);
  assert.throws(() => splitDrop([]), /Choose/);
});

test('documents become a table the existing review reads: file, text, answer', () => {
  const table = documentsTable([
    { path: 'invoice/a.pdf', answer: 'invoice', extracted: extracted('Invoice text'), file: pdf('a.pdf') },
    { path: 'b.pdf', answer: '', extracted: extracted('Other text'), file: pdf('b.pdf') },
  ]);
  assert.deepEqual(table.headers, ['file', 'text', 'answer']);
  assert.deepEqual(table.rows, [['invoice/a.pdf', 'Invoice text', 'invoice'], ['b.pdf', 'Other text', '']]);
  assert.deepEqual(table.sourceRows, [1, 2]);
});

test('reading keeps the drop order, reports failures by file and skips files over the size limit', async () => {
  const calls = [];
  const extract = async file => {
    calls.push(file.name);
    if (file.name === 'scan.pdf') throw new Error('This PDF has no text to read. Scanned PDFs are not supported yet.');
    await new Promise(resolve => setTimeout(resolve, file.name === 'slow.pdf' ? 20 : 0));
    return extracted(`text of ${file.name}`);
  };
  const progress = [];
  const result = await readDocuments([
    { file: pdf('slow.pdf'), path: 'invoice/slow.pdf' },
    { file: pdf('fast.pdf'), path: 'receipt/fast.pdf' },
    { file: pdf('scan.pdf'), path: 'scan.pdf' },
    { file: pdf('huge.pdf', 5000), path: 'huge.pdf' },
  ], extract, { limits, onProgress: (done, total) => progress.push([done, total]) });
  assert.deepEqual(result.documents.map(item => [item.path, item.answer, item.extracted.text]), [
    ['invoice/slow.pdf', 'invoice', 'text of slow.pdf'],
    ['receipt/fast.pdf', 'receipt', 'text of fast.pdf'],
  ]);
  assert.deepEqual(result.failures, [
    { path: 'scan.pdf', reason: 'This PDF has no text to read. Scanned PDFs are not supported yet.' },
    { path: 'huge.pdf', reason: 'Larger than the 1,000-byte limit.' },
  ]);
  assert.ok(!calls.includes('huge.pdf'));
  assert.deepEqual(progress.at(-1), [4, 4]);
});

test('too many PDFs are refused before anything is sent', async () => {
  const sources = Array.from({ length: MAX_DOCUMENTS + 1 }, (_, index) => ({ file: pdf(`${index}.pdf`), path: `${index}.pdf` }));
  let called = false;
  await assert.rejects(readDocuments(sources, async () => { called = true; return extracted('x'); }, { limits }), /at most 1,000 PDFs/);
  assert.equal(called, false);
});

test('a session failure stops the whole read instead of marking every file failed', async () => {
  const { TrainingApiError } = require('../.private/test-build/training.js');
  await assert.rejects(readDocuments([{ file: pdf('a.pdf'), path: 'a.pdf' }, { file: pdf('b.pdf'), path: 'b.pdf' }], async () => { throw new TrainingApiError('Your session expired. Sign in again.', 401); }, { limits }), /session expired/);
});

test('extracting sends the raw PDF with the session and retries a busy service', async () => {
  const calls = [];
  let attempts = 0;
  const request = async (url, init) => {
    calls.push({ url: String(url), init });
    return ++attempts === 1 ? new Response(JSON.stringify({ error: 'Busy reading other PDFs; please retry in a moment.' }), { status: 503 }) : new Response(JSON.stringify(extracted('Hello')));
  };
  const file = pdf('a.pdf');
  const result = await extractDocument('https://training.example.invalid/', async () => 'session-token', file, { request, wait: async () => {} });
  assert.equal(result.text, 'Hello');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://training.example.invalid/v1/documents/extract');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.body, file);
  assert.equal(calls[0].init.headers.Authorization, 'Bearer session-token');
  assert.equal(calls[0].init.headers['Content-Type'], 'application/pdf');
});

test('extract refusals carry the service reason; a malformed reply is not trusted', async () => {
  const refuse = async () => new Response(JSON.stringify({ error: 'This file is not a PDF.' }), { status: 422 });
  await assert.rejects(extractDocument('https://t.invalid', async () => 't', pdf('a.pdf'), { request: refuse, wait: async () => {} }), /not a PDF/);
  const odd = async () => new Response(JSON.stringify({ text: 5 }));
  await assert.rejects(extractDocument('https://t.invalid', async () => 't', pdf('a.pdf'), { request: odd, wait: async () => {} }), /unsupported response/);
  await assert.rejects(extractDocument('https://t.invalid', async () => '', pdf('a.pdf'), { request: odd, wait: async () => {} }), /session expired/);
});

test('PDF support is read from the training API config and is off when missing', async () => {
  const configured = async () => new Response(JSON.stringify({ model: {}, documents: limits }));
  assert.deepEqual(await documentLimits('https://t.invalid', configured), limits);
  assert.equal(await documentLimits('https://t.invalid', async () => new Response(JSON.stringify({ model: {} }))), null);
  assert.equal(await documentLimits('https://t.invalid', async () => { throw new TypeError('offline'); }), null);
});
