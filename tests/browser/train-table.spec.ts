import { legacyConfig } from './model-pools-fixture';
import { test, expect, type Page } from '@playwright/test';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// All service requests are intercepted: nothing reaches a real coordinator, storage or account.
const jobId = '50000000-0000-4000-8000-000000000001';
const owner = '50000000-0000-4000-8000-000000000002';
const teams = ['Billing', 'Technical support', 'Account changes'];
const agents: Record<string, string> = { Billing: 'Ana', 'Technical support': 'Raj', 'Account changes': 'Li' };
const csv = ['ticket_id,customer_id,message,channel,assigned_agent,team',
  ...Array.from({ length: 90 }, (_, i) => `T-${i},C-${i % 30},Message number ${i} about ${teams[i % 3].toLowerCase()},${['chat', 'email'][i % 2]},${agents[teams[i % 3]]},${teams[i % 3]}`)].join('\n');

async function workspace(page: Page, documents = false) {
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const user = { id: owner, email: 'trainer@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
  await page.addInitScript(({ user, expires }) => {
    localStorage.setItem('zils-welcome-seen', '1');
    localStorage.setItem('zils-training-auth', JSON.stringify({ user, access_token: `${btoa('{"alg":"HS256"}')}.${btoa(JSON.stringify({ sub: user.id, exp: expires }))}.fixture`, refresh_token: 'fixture', expires_at: expires, expires_in: 3600, token_type: 'bearer' }));
  }, { user, expires });
  const state = { created: undefined as Record<string, unknown> | undefined, uploads: {} as Record<string, string>, status: 'uploading', hold: null as Promise<void> | null, extracts: [] as string[] };
  const job = () => ({ id: jobId, name: String(state.created?.name || 'run'), status: state.status });
  const grant = (split: string) => ({ url: `http://127.0.0.1:8998/storage/v1/object/upload/sign/fez-training-data/${jobId}/inputs/${split}.jsonl`, method: 'PUT', headers: { 'Content-Type': 'application/octet-stream', 'x-upsert': 'false' } });
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname;
    if (url.origin === 'http://127.0.0.1:3107') return route.continue();
    if (!['http://127.0.0.1:8998', 'http://127.0.0.1:8999'].includes(url.origin)) return route.abort();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, PUT, OPTIONS' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (path.startsWith('/auth/v1/')) return route.fulfill({ headers, json: user });
    if (path === '/v1/config') return route.fulfill({ headers, json: documents ? { ...legacyConfig, documents: { formats: ['pdf'], max_bytes: 20 * 1024 * 1024, max_chars: 12000 } } : legacyConfig });
    if (path === '/v1/documents/extract' && documents) {
      // Stands in for the training API: page 1's text, as PDFium returns it for these test files.
      const text = [...request.postDataBuffer()!.toString('latin1').matchAll(/\((.*?)\) Tj/g)].map(match => match[1]).join('\n\n');
      state.extracts.push(`${request.headers()['content-type']} ${request.headers().authorization?.split(' ')[0]}`);
      return route.fulfill({ headers, json: { text, page_count: 2, pages_used: 1, truncated: true, extractor: 'pdfium-test/rule-1' } });
    }
    if (path === '/v1/jobs' && request.method() === 'GET') return route.fulfill({ headers, json: { jobs: state.created ? [job()] : [] } });
    if (path === '/v1/jobs' && request.method() === 'POST') {
      state.created = request.postDataJSON();
      return route.fulfill({ headers, json: { job: job(), uploads: Object.fromEntries(['train', 'calibration', 'test'].map(s => [s, grant(s)])) } });
    }
    if (path === `/v1/jobs/${jobId}`) return route.fulfill({ headers, json: { job: job() } });
    if (path === `/v1/jobs/${jobId}/submit`) { await state.hold?.catch(() => {}); state.status = 'validating'; return route.fulfill({ headers, json: { job: job() } }); }
    if (request.method() === 'PUT' && path.endsWith('.jsonl')) { state.uploads[path.split('/').at(-1)!.replace('.jsonl', '')] = request.postData()!; return route.fulfill({ headers, json: {} }); }
    return route.fulfill({ status: 404, headers, json: {} });
  });
  await page.goto('/train');
  return state;
}

test('a spreadsheet becomes a training run on one screen', async ({ page }) => {
  const state = await workspace(page);
  await page.getByLabel('Choose a file of examples').setInputFiles({ name: 'tickets.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });

  // The guess: team on the right, the id and the give-away column out, customers kept together.
  const table = page.getByRole('region', { name: 'Your examples' });
  await expect(table.getByRole('columnheader', { name: /team/ })).toContainText('picks 1 of 3');
  await expect(table.getByText('Not used:')).toContainText('ticket_id');
  await expect(table.getByText('Not used:')).toContainText('assigned_agent');
  await expect(table.getByText(/Rows with the same/)).toContainText('customer_id');
  await expect(page.getByText('Learns team (picks 1 of 3) from message and channel, using 90 examples.')).toBeVisible();

  // Reading the give-away column is allowed, but flagged.
  await table.getByRole('button', { name: 'assigned_agent' }).click();
  await expect(table.getByRole('columnheader', { name: /assigned_agent/ })).toContainText('Gives away the answer');
  await table.getByRole('button', { name: 'assigned_agent' }).click();
  await page.getByRole('menuitem', { name: 'Don’t use it' }).click();

  // One decision per run: deciding channel sends team back to the left.
  await table.getByRole('button', { name: 'channel' }).click();
  await page.getByRole('menuitem', { name: 'It decides this' }).click();
  await expect(page.getByText(/Learns channel \(picks 1 of 2\) from message and team/)).toBeVisible();
  await table.getByRole('button', { name: 'team' }).click();
  await page.getByRole('menuitem', { name: 'It decides this' }).click();
  await expect(page.getByText('Learns team (picks 1 of 3) from message and channel, using 90 examples.')).toBeVisible();

  await page.getByRole('button', { name: 'Train', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Train on 90 examples?' })).toBeVisible();
  await expect(page.getByLabel('The question it answers', { exact: false })).toHaveValue('Which team?');
  await expect(page.getByRole('region', { name: 'Submit training run' }).getByText('trainer@example.com')).toBeVisible();  // the account it will train on
  await page.getByRole('radio', { name: /^Open/ }).check();
  await page.getByLabel('I am authorized to share these examples.', { exact: false }).check();
  await page.getByRole('button', { name: 'Start training', exact: true }).click();
  await expect(page).toHaveURL(`/train?run=${jobId}`);

  expect(state.created).toMatchObject({ name: 'tickets-team', tier: 'open', acceptance: { min_accuracy: 0.8, min_brier_improvement: 0.01 } });
  const rows = state.uploads.train.trim().split('\n').map(line => JSON.parse(line));
  const all = ['train', 'calibration', 'test'].flatMap(split => state.uploads[split].trim().split('\n'));
  expect(all).toHaveLength(90);
  expect(JSON.stringify(rows[0])).toContain('Which team?');
  expect(state.uploads.train + state.uploads.test).not.toContain('Raj');  // the give-away column never left the browser
  expect(state.uploads.train).not.toContain('T-1,');
});

test('Start training opens a dialog that shows where the run is, until the run opens', async ({ page }) => {
  const state = await workspace(page);
  let release = () => {};
  state.hold = new Promise(resolve => { release = resolve; });
  await page.getByLabel('Choose a file of examples').setInputFiles({ name: 'tickets.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.getByRole('button', { name: 'Train', exact: true }).click();
  await page.getByRole('radio', { name: /^Private/ }).check();
  await page.getByLabel('I am authorized to share these examples.', { exact: false }).check();
  await page.getByRole('button', { name: 'Start training', exact: true }).click();
  // The page behind is out of reach while the run is being sent; the dialog names the run and the step it is on.
  const dialog = page.getByRole('dialog', { name: 'Starting your training run' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('tickets-team')).toBeVisible();
  const steps = dialog.getByRole('list', { name: 'Steps' }).getByRole('listitem');
  await expect(steps).toHaveText(['Save the run', 'Upload your examples', 'Hand it over for checking', 'Open the run']);
  await expect(steps.nth(2)).toHaveAttribute('aria-current', 'step');
  await expect(dialog.getByRole('status')).toHaveText('Submitting for validation…');
  await expect(dialog.getByRole('button', { name: 'Stop upload' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Back', exact: true })).toHaveCount(0);
  release();
  await expect(page).toHaveURL(`/train?run=${jobId}`);
});

test('stopping a run from the dialog closes it and says what was kept', async ({ page }) => {
  const state = await workspace(page);
  state.hold = new Promise(() => {});
  await page.getByLabel('Choose a file of examples').setInputFiles({ name: 'tickets.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.getByRole('button', { name: 'Train', exact: true }).click();
  await page.getByRole('radio', { name: /^Private/ }).check();
  await page.getByLabel('I am authorized to share these examples.', { exact: false }).check();
  await page.getByRole('button', { name: 'Start training', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Stop upload' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const after = page.getByRole('group', { name: 'Your saved run' });
  await expect(after.getByRole('alert')).toHaveText('Upload stopped. Any saved run and completed uploads remain available.');
  await expect(after.getByRole('link', { name: 'Open saved run' })).toBeVisible();
  await expect(after.getByRole('button', { name: 'Download train.jsonl' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resume training submission', exact: true })).toBeEnabled();
});

test('saved gateway answers load as the table and train privately', async ({ page }) => {
  const state = await workspace(page);
  const id = 'a'.repeat(64), intents = ['refund', 'shipping', 'other'];
  const saved = { question: { id, instructions: 'Pick the intent of the customer message.', fields: { intent: intents } },
    rows: Array.from({ length: 60 }, (_, i) => intents[i % 10 === 0 ? 2 : i % 2]).map((intent, i) => ({ text: `Customer message ${i} about ${intent}`, answers: { intent } })), truncated: false };
  let asked = '', noted: unknown;
  await page.route(`**/v1/relay/questions/${id}/trainings`, route => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    noted = route.request().postDataJSON();
    return route.fulfill({ headers, json: { status: 'ok' } });
  });
  await page.route(`**/v1/relay/questions/${id}/rows`, route => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    asked = route.request().headers().authorization || '';
    return route.fulfill({ headers, json: saved });
  });
  await page.goto(`/train?gateway=${id}`);
  await expect(page.getByText('Learns intent (picks 1 of 3) from text, using 60 examples.')).toBeVisible();
  expect(asked).toMatch(/^Bearer .+/);  // the signed-in account's own rows
  await page.getByRole('button', { name: 'Train', exact: true }).click();
  await expect(page.getByLabel('The question it answers', { exact: false })).toHaveValue('Pick the intent of the customer message.');
  await expect(page.getByText('Fewer than 20 examples of “other”. The model may rarely choose it.')).toBeVisible();
  // Answers that came from a provider train on Zils workers only: there is no open tier to choose.
  await expect(page.getByRole('radio', { name: /^Open/ })).toHaveCount(0);
  await expect(page.getByText('Gateway answers train privately', { exact: false })).toBeVisible();
  await page.getByLabel('I am authorized to share these examples.', { exact: false }).check();
  await page.getByRole('button', { name: 'Start training', exact: true }).click();
  await expect(page).toHaveURL(`/train?run=${jobId}`);
  expect(state.created).toMatchObject({ name: 'gateway-intent', tier: 'private' });
  // The run is noted against its question, with the wording and answers it was trained on.
  expect(noted).toEqual({ field: 'intent', job_id: jobId, decision: 'Pick the intent of the customer message.', outcomes: ['other', 'refund', 'shipping'] });
  const first = JSON.parse(state.uploads.train.trim().split('\n')[0]);
  expect(first.state.decision).toBe('Pick the intent of the customer message.');
  expect(Object.keys(first.state.information)).toEqual(['text']);
});

test('a gateway question that cannot be loaded says so', async ({ page }) => {
  await workspace(page);
  const id = 'b'.repeat(64);
  await page.route(`**/v1/relay/questions/${id}/rows`, route => route.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, json: { error: { code: 'no_question', message: 'No such question for this account.' } } }));
  await page.goto(`/train?gateway=${id}`);
  await expect(page.getByText('That gateway question has no saved messages for this account.')).toBeVisible();
});

test('photos and PDFs say where they go instead of failing', async ({ page }) => {
  await workspace(page);
  const examples = page.getByRole('region', { name: 'Your examples' });
  await page.getByLabel('Choose a file of examples').setInputFiles({ name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
  await expect(examples.getByRole('alert')).toContainText('PDFs come later');
  await page.getByLabel('Choose a file of examples').setInputFiles({ name: 'part.png', mimeType: 'image/png', buffer: Buffer.from('png') });
  await expect(examples.getByRole('alert')).toContainText('photo setup');
  await expect(page.getByRole('button', { name: /Decide from photos/ })).toBeVisible();
});

test('decisions made in code are a starting point of their own, through the coding agent', async ({ page }) => {
  await workspace(page);
  const code = page.getByRole('region', { name: 'Your coding agent', exact: true });
  await expect(page.getByRole('heading', { name: 'Drop a file' })).toBeVisible();
  await expect(code).toContainText('claude mcp add zils -- npx -y @zils/cli mcp');
  await expect(code).toContainText('Find the decisions in this repo that Zils could make, measure Zils on them, and train a model for any it misses.');
  await code.getByRole('button', { name: 'Codex' }).click();
  await expect(code).toContainText('codex mcp add zils -- npx -y @zils/cli mcp');
  // Once a file is chosen, the page is about that file.
  await page.getByLabel('Choose a file of examples').setInputFiles({ name: 'tickets.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await expect(code).toHaveCount(0);
});

/** A small valid two-page PDF; page 1 carries `text`. */
function pdf(text: string) {
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [5 0 R 7 0 R] /Count 2 >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  const page = (content: string) => [`<< /Length ${content.length} >>\nstream\n${content}\nendstream`, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${objects.length + 1} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`];
  objects.push(...page(`BT /F1 24 Tf 72 700 Td (${text}) Tj ET`));
  objects.push(...page('BT /F1 12 Tf 72 700 Td (Terms and conditions) Tj ET'));
  let out = '%PDF-1.4\n';
  const offsets = objects.map((body, index) => { const offset = out.length; out += `${index + 1} 0 obj\n${body}\nendobj\n`; return offset; });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

test('a folder of PDFs becomes the table, answers from the folder names', async ({ page }) => {
  const state = await workspace(page, true);
  const root = mkdtempSync(join(tmpdir(), 'zils-pdfs-'));
  for (const answer of teams) {
    mkdirSync(join(root, 'letters', answer), { recursive: true });
    for (let index = 0; index < 3; index++) writeFileSync(join(root, 'letters', answer, `case-${index}.pdf`), pdf(`${answer} letter ${index}`));
  }
  writeFileSync(join(root, 'letters', 'notes.txt'), 'not a PDF');
  await page.getByLabel('Choose a folder of PDFs').setInputFiles(join(root, 'letters'));
  await expect(page.getByText('Learns to pick “Account changes”, “Billing” and “Technical support” by reading each PDF, using 9 examples.')).toBeVisible();
  expect(state.extracts).toEqual(Array(9).fill('application/pdf Bearer'));
  const answers = page.getByRole('region', { name: 'Answers for your PDFs' });
  await expect(answers.locator('canvas[aria-label^="Page 1 of"]')).toBeVisible();
  await expect(answers.getByText('Zils reads page 1 of 2. The rest is left out.')).toBeVisible();
  await expect(answers.getByText('All 9 answered')).toBeVisible();

  await page.getByRole('button', { name: 'Train', exact: true }).click();
  await expect(page.getByLabel('The question it answers', { exact: false })).toHaveValue('What kind of document is this?');
  await page.getByLabel('The question it answers', { exact: false }).fill('Which team handles this letter?');
  await page.getByRole('radio', { name: /^Open/ }).check();
  await page.getByLabel('I am authorized to share these examples.', { exact: false }).check();
  await page.getByRole('button', { name: 'Start training', exact: true }).click();
  await expect(page).toHaveURL(`/train?run=${jobId}`);
  const rows = ['train', 'calibration', 'test'].flatMap(split => state.uploads[split].trim().split('\n').map(line => JSON.parse(line)));
  expect(rows).toHaveLength(9);
  expect(rows.every(row => Object.keys(row.state.information).join() === 'text')).toBe(true);
  const billing = rows.find(row => row.state.information.text.startsWith('Billing letter 0'));
  expect(billing.question.criteria[billing.label]).toBe('Billing');
  expect(JSON.stringify(rows)).not.toContain('case-0.pdf');  // the file name is not something the model reads
});

test('loose PDFs are answered one at a time beside the page', async ({ page }) => {
  const state = await workspace(page, true);
  const files = Array.from({ length: 4 }, (_, index) => ({ name: `scan-${index}.pdf`, mimeType: 'application/pdf', buffer: pdf(`Letter number ${index}`) }));
  await page.getByLabel('Choose a file of examples').setInputFiles(files);
  const answers = page.getByRole('region', { name: 'Answers for your PDFs' });
  await expect(answers.getByText('0 of 4 answered')).toBeVisible();
  await expect(answers.locator('canvas[aria-label="Page 1 of scan-0.pdf"]')).toBeVisible();
  await answers.getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(answers.getByText('Zils does not read this page. It reads pages 1–1.')).toBeVisible();
  await answers.getByLabel('Its answer').fill('Billing');
  await answers.getByLabel('Its answer').press('Enter');
  await expect(answers.getByText('1 of 4 answered')).toBeVisible();
  await answers.getByLabel('Its answer').fill('Support');
  await answers.getByLabel('Its answer').press('Enter');
  await answers.getByRole('button', { name: 'Billing', exact: true }).click();
  await answers.getByRole('button', { name: 'Support', exact: true }).click();
  await expect(answers.getByText('All 4 answered')).toBeVisible();
  // Answered PDFs go through the same readiness checks as spreadsheet rows.
  await expect(page.getByText('“Billing” needs at least 3 separate cases', { exact: false })).toBeVisible();
  expect(state.extracts).toHaveLength(4);
  expect(state.created).toBeUndefined();
});

test('PDFs mixed with a spreadsheet are refused', async ({ page }) => {
  await workspace(page, true);
  await page.getByLabel('Choose a file of examples').setInputFiles([{ name: 'a.pdf', mimeType: 'application/pdf', buffer: pdf('x') }, { name: 'tickets.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) }]);
  await expect(page.getByRole('region', { name: 'Your examples' }).getByRole('alert')).toContainText('Drop PDFs or one data file, not both.');
});
