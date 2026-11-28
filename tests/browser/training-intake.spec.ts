import { legacyConfig } from './model-pools-fixture';
import { test, expect, type Page } from '@playwright/test';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zipSync, strToU8 } from 'fflate';

const example = readFileSync('public/training/support-routing-example.csv', 'utf8');
const jobId = '10000000-0000-4000-8000-000000000001';

// All service requests are intercepted. These tests never send customer data or
// start a job on a real coordinator, even when a developer has local env files.
async function workspace(page: Page, start = true, documents = false) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const uploads: Record<string, string> = {};
  const mutations: string[] = [];
  const created: Record<string, unknown> = {};
  const extracts: { authorization?: string; type?: string; text: string }[] = [];
  const user = { id: '10000000-0000-4000-8000-000000000002', email: 'client@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const token = `${Buffer.from(JSON.stringify({ alg: 'HS256' })).toString('base64url')}.${Buffer.from(JSON.stringify({ sub: user.id, exp: expires })).toString('base64url')}.browser-test`;
  await page.addInitScript(({ user, token, expires }) => {
    localStorage.setItem('zils-training-auth', JSON.stringify({ user, access_token: token, refresh_token: 'browser-test', token_type: 'bearer', expires_in: 3600, expires_at: expires }));
  }, { user, token, expires });
  let job: { id: string; name: string; status: string } | undefined;
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === 'http://127.0.0.1:3107') return route.continue();
    if (!['http://127.0.0.1:8998', 'http://127.0.0.1:8999'].includes(url.origin)) return route.abort();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, PUT, OPTIONS' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (url.pathname === '/v1/config') return route.fulfill({ headers, json: documents ? { ...legacyConfig, documents: { formats: ['pdf'], max_bytes: 20 * 1024 * 1024, max_chars: 12000 } } : legacyConfig });
    if (url.pathname === '/v1/documents/extract' && documents) {
      // Stands in for the training API: the PDF's own text, as PDFium would return it for these test files.
      const text = [...request.postDataBuffer()!.toString('latin1').matchAll(/\((.*?)\) Tj/g)].map(match => match[1]).join('\n\n');
      extracts.push({ authorization: request.headers().authorization, type: request.headers()['content-type'], text });
      return route.fulfill({ headers, json: { text, page_count: 2, pages_used: 1, truncated: true, extractor: 'pdfium-test/rule-1' } });
    }
    if (url.pathname.startsWith('/auth/v1/')) return route.fulfill({ json: user, headers });
    if (url.pathname === '/v1/image-models') return route.fulfill({ headers, json: { models: [{ name: 'image-stock', stock: true, capabilities: { modalities: ['image', 'text'] } }], training_enabled: true, training_profile: { model: 'd3-mini-4.5b-v1', capabilities: { modalities: ['text', 'image', 'video'], question_types: ['noul', 'choice', 'score'], max_images: 4, max_videos: 1, max_questions: 8, max_options: 255, max_input_tokens: 4096, unknown_key: null }, images_per_example: 1, max_train: 1024, max_calibration: 256, max_test: 512, max_source_bytes: 10485760, max_pixels: 16000000, max_edge: 8192 } } });
    if (request.method() !== 'GET') mutations.push(`${request.method()} ${url.pathname}`);
    if (request.method() === 'PUT' && url.pathname.startsWith('/storage/v1/object/')) {
      uploads[url.pathname.split('/').at(-1)!.replace(/\.jsonl$/, '')] = request.postDataBuffer()!.toString('utf8');
      return route.fulfill({ json: {}, headers });
    }
    if (url.pathname === '/v1/jobs' && request.method() === 'GET') return route.fulfill({ json: { jobs: job ? [job] : [] }, headers });
    if (url.pathname === '/v1/jobs' && request.method() === 'POST') {
      Object.assign(created, request.postDataJSON());
      job = { id: jobId, name: request.postDataJSON().name, status: 'uploading' };
      const slots = Object.fromEntries(['train', 'calibration', 'test'].map(split => [split, { url: `http://127.0.0.1:8998/storage/v1/object/upload/sign/fez-training-data/${jobId}/inputs/${split}.jsonl?token=test-upload`, method: 'PUT', headers: { 'Content-Type': 'application/octet-stream', 'x-upsert': 'false' } }]));
      return route.fulfill({ json: { job, uploads: slots }, headers });
    }
    if (url.pathname === `/v1/jobs/${jobId}/submit` && job) {
      job.status = 'validating';
      return route.fulfill({ json: { job }, headers });
    }
    return route.fulfill({ status: 404, json: { error: 'Unexpected test request' }, headers });
  });
  await page.goto('/train');
  await expect(page.getByRole('button', { name: 'Classic setup', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Continue bulk import', exact: true })).toHaveCount(0);
  if (!start) return { uploads, mutations, created, extracts };
  await page.goto('/train?by=examples');
  await expect(page.getByRole('link', { name: 'Import labeled examples', exact: true })).not.toBeVisible();
  await expect(page.getByRole('link', { name: 'Import labeled photos', exact: true })).not.toBeVisible();
  await expect(page.getByRole('link', { name: 'Bulk import', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'I have training data', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Prepared training', exact: true }).getByRole('link', { name: 'Import labeled examples', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Import labeled photos', exact: true })).not.toBeVisible();
  await page.getByRole('link', { name: 'Import labeled examples', exact: true }).click();
  await expect(page.getByRole('tablist', { name: 'Decision capability' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Text examples', exact: true }).click();
  await page.getByLabel('The decision', { exact: true }).fill('Which team should handle this support ticket?');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  return { uploads, mutations, created, extracts };
}

function workbook(rows: string[][]) {
  const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const sheet = (data: string[][]) => strToU8(`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${data.map((row, index) => `<row r="${index + 1}">${row.map((value, column) => `<c r="${String.fromCharCode(65 + column)}${index + 1}" t="inlineStr"><is><t>${escape(value)}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`);
  return Buffer.from(zipSync({
    '[Content_Types].xml': strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>'),
    'xl/workbook.xml': strToU8('<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Instructions" sheetId="1" r:id="rId1"/><sheet name="Examples" sheetId="2" r:id="rId2"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet"/><Relationship Id="rId2" Target="worksheets/sheet2.xml" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet"/></Relationships>'),
    'xl/worksheets/sheet1.xml': sheet([['Instructions']]),
    'xl/worksheets/sheet2.xml': sheet(rows),
  }));
}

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

test('a folder of PDFs becomes examples whose answers are the folder names', async ({ page }) => {
  const { uploads, created, extracts } = await workspace(page, true, true);
  const root = mkdtempSync(join(tmpdir(), 'zils-pdfs-'));
  for (const answer of ['Billing', 'Technical support', 'Account changes']) {
    mkdirSync(join(root, 'tickets', answer), { recursive: true });
    for (let index = 0; index < 3; index++) writeFileSync(join(root, 'tickets', answer, `case-${index}.pdf`), pdf(`${answer} letter ${index}`));
  }
  writeFileSync(join(root, 'tickets', 'notes.txt'), 'not a PDF');
  await page.locator('#decision-folder').setInputFiles(join(root, 'tickets'));
  await expect(page.getByText('9 examples found')).toBeVisible();
  expect(extracts).toHaveLength(9);
  expect(extracts.every(item => item.type === 'application/pdf' && item.authorization?.startsWith('Bearer '))).toBe(true);
  await expect(page.locator('#spreadsheet-answers')).toHaveValue(/Billing/);
  await page.getByRole('button', { name: 'Review examples', exact: true }).click();
  await expect(page.locator('canvas[aria-label^="Page 1 of"]')).toBeVisible();
  await expect(page.getByText('Zils reads page 1 of 2; the rest of this document is left out.')).toBeVisible();
  await page.getByRole('button', { name: 'Check readiness' }).click();
  await expect(page.getByText('9 examples from 9 separate cases.')).toBeVisible();
  await page.getByLabel('Run name', { exact: true }).fill('pdf-folder-run');
  await page.getByLabel('I checked the answers', { exact: false }).check();
  await page.getByRole('radio', { name: /^Open tier · free/ }).check();
  await page.getByLabel('I am authorized', { exact: false }).check();
  await page.getByRole('button', { name: 'Send for training', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  expect(created).toMatchObject({ tier: 'open' });
  const examples = Object.values(uploads).flatMap(text => text.trim().split('\n').map(line => JSON.parse(line)));
  expect(examples).toHaveLength(9);
  expect(examples.every(row => Object.keys(row.state.information).join() === 'text')).toBe(true);
  const billing = examples.find(row => row.state.information.text.startsWith('Billing letter 0\n'));
  expect(billing.question.criteria[billing.label]).toBe('Billing');
  expect(JSON.stringify(examples)).not.toContain('case-0.pdf');
});

test('loose PDFs get their answers in review, beside the page', async ({ page }) => {
  const { mutations, extracts } = await workspace(page, true, true);
  const files = Array.from({ length: 6 }, (_, index) => ({ name: `scan-${index}.pdf`, mimeType: 'application/pdf', buffer: pdf(`Letter number ${index}`) }));
  await page.getByLabel('Drop your data here or choose a file').setInputFiles(files);
  await expect(page.getByText('6 examples found')).toBeVisible();
  expect(extracts).toHaveLength(6);
  await page.locator('#spreadsheet-answers').fill('Billing\nSupport');
  await page.getByRole('button', { name: 'Review examples', exact: true }).click();
  await expect(page.getByLabel('Examples to review')).toHaveValue('issues');
  await expect(page.locator('canvas[aria-label="Page 1 of scan-0.pdf"]')).toBeVisible();
  await page.getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(page.getByText('Zils does not read this page. It reads pages 1–1.')).toBeVisible();
  for (let index = 0; index < 6; index++) await page.getByLabel('Correct answer', { exact: true }).selectOption(index % 2 ? 'Support' : 'Billing');
  await expect(page.getByText('No examples need attention.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Check readiness' }).click();
  await expect(page.getByText('6 examples from 6 separate cases.')).toBeVisible();
  expect(mutations).toEqual([]);
});

test('PDFs are not offered when the training API does not read them', async ({ page }) => {
  await workspace(page);
  await expect(page.locator('#decision-folder')).toHaveCount(0);
  await page.getByLabel('Drop your data here or choose a file').setInputFiles({ name: 'a.pdf', mimeType: 'application/pdf', buffer: pdf('x') });
  await expect(page.getByRole('alert')).toContainText('PDFs are not available yet');
});

test('bulk import accepts more than the guided 500-example limit', async ({ page }) => {
  const { mutations } = await workspace(page);
  const rows = ['case_id,message,answer', ...Array.from({ length: 501 }, (_, i) => `case-${i},Request ${i},${i % 2 ? 'Billing' : 'Support'}`)];
  await page.getByLabel('Drop your data here or choose a file').setInputFiles({ name: 'bulk.csv', mimeType: 'text/csv', buffer: Buffer.from(rows.join('\n')) });
  await expect(page.getByText('501 examples found')).toBeVisible();
  await page.getByRole('button', { name: 'Review examples', exact: true }).click();
  await page.getByRole('button', { name: 'Check readiness' }).click();
  await expect(page.getByText('501 examples from 501 separate cases.')).toBeVisible();
  expect(mutations).toEqual([]);
});

test('Excel import, corrections and exclusions reach the existing submission contract', async ({ page }) => {
  const { uploads, mutations, created } = await workspace(page);
  const rows = [['Ticket ID', 'Message', 'Correct Answer', 'Customer Email'], ...Array.from({ length: 18 }, (_, index) => [`case-${index}`, `Help with request ${index}`, ['Billing', 'Technical support', 'Account changes'][index % 3], 'private@example.com'])];
  rows[1][2] = '';
  rows.push([...rows[2]]);
  await page.getByLabel('Drop your data here or choose a file').setInputFiles({ name: 'tickets.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: workbook(rows) });
  await expect(page.getByText('19 examples found')).toBeVisible();
  await expect(page.getByLabel('Choose the examples to use')).toHaveValue('1');
  await page.getByLabel('Choose the examples to use').selectOption('0');
  await expect(page.getByRole('alert')).toContainText('header');
  await page.getByLabel('Choose the examples to use').selectOption('1');
  await expect(page.getByLabel('Use this reference to identify each case')).toHaveValue('Ticket ID');
  await page.getByRole('button', { name: 'Review examples', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Check readiness' })).toBeDisabled();
  await page.getByLabel('Examples to review').selectOption('issues');
  await expect(page.getByText(/Source record 2$/)).toBeVisible();
  await page.getByLabel('Correct answer', { exact: true }).selectOption('Billing');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByText(/Source record 20$/)).toBeVisible();
  await page.getByRole('button', { name: 'Leave out of this run' }).click();
  await expect(page.getByText('No examples need attention.', { exact: false })).toBeVisible();
  await page.getByLabel('Examples to review').selectOption('sample');
  await page.getByRole('heading', { name: 'Check what your model will learn.' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: '.private/onboarding-review-desktop.png', fullPage: true, animations: 'disabled' });
  await page.getByRole('button', { name: 'Check readiness' }).click();
  await expect(page.getByRole('heading', { name: 'Your data is ready for an experiment.' })).toBeVisible();
  await expect(page.getByText('18 examples from 18 separate cases.')).toBeVisible();
  expect(mutations).toEqual([]);
  await page.getByLabel('Run name', { exact: true }).fill('reviewed-client-run');
  await page.getByLabel('I checked the answers', { exact: false }).check();
  await expect(page.getByLabel('I am authorized', { exact: false })).not.toContainText('network miners');
  await page.getByRole('radio', { name: /^Open tier · free/ }).check();
  await expect(page.getByText('copied to Zils network miners and assigned, approved workers', { exact: false })).toBeVisible();
  await page.getByLabel('I am authorized', { exact: false }).check();
  await page.getByRole('button', { name: 'Send for training', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  expect(created).toMatchObject({ tier: 'open', allow_open_tier_training: true, allow_training_data_export: true });
  expect(Object.keys(uploads).sort()).toEqual(['calibration', 'test', 'train']);
  const examples = Object.values(uploads).flatMap(text => text.trim().split('\n').map(line => JSON.parse(line)));
  expect(examples).toHaveLength(18);
  expect(examples.every(row => row.family === 'reviewed-client-run')).toBe(true);
  expect(examples.every(row => Object.keys(row.state.information).join() === 'Message')).toBe(true);
  expect(JSON.stringify(examples)).not.toContain('private@example.com');
  const corrected = examples.find(row => row.state.information.Message === 'Help with request 0');
  expect(corrected.question.criteria[corrected.label]).toBe('Billing');
  expect(mutations).toHaveLength(5);
});

test('mobile CSV review preserves the draft and requires resolving expert flags', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  const { mutations } = await workspace(page);
  const background = await page.locator('body').evaluate(element => getComputedStyle(element).backgroundColor);
  await expect(page.getByRole('dialog')).toHaveCSS('background-color', background);
  await expect(page.getByRole('dialog')).toHaveCSS('color-scheme', 'dark');
  const input = page.getByLabel('Drop your data here or choose a file');
  await input.setInputFiles({ name: 'old.xls', mimeType: 'application/vnd.ms-excel', buffer: Buffer.from('old') });
  await expect(page.getByRole('alert')).toContainText('.xlsx');
  await input.setInputFiles({ name: 'examples.csv', mimeType: 'text/csv', buffer: Buffer.from(example) });
  await expect(page.getByText('18 examples found')).toBeVisible();
  await page.getByRole('button', { name: 'Review examples', exact: true }).click();
  await page.getByRole('button', { name: 'Needs an expert' }).click();
  await expect(page.getByRole('button', { name: 'Check readiness' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.getByRole('button', { name: 'Continue bulk import', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Check what your model will learn.' })).toBeVisible();
  await page.getByLabel('Examples to review').selectOption('issues');
  await page.getByRole('button', { name: 'Confirm answer', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Check readiness' })).toBeEnabled();
  await page.getByLabel('Examples to review').selectOption('all');
  await page.getByRole('button', { name: 'Leave out of this run' }).click();
  await expect(page.getByRole('button', { name: 'Include again' })).toBeVisible();
  await page.getByRole('button', { name: 'Include again' }).click();
  await page.getByRole('heading', { name: 'Check what your model will learn.' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: '.private/onboarding-review-mobile.png', fullPage: true, animations: 'disabled' });
  expect(await page.getByRole('dialog').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.getByRole('button', { name: 'Check readiness' }).click();
  await expect(page.getByText('18 examples from 18 separate cases.')).toBeVisible();
  expect(mutations).toEqual([]);
});

for (const kind of ['text', 'images'] as const) test(`guided ${kind} setup clarifies, suggests and keeps an editable draft`, async ({ page }) => {
  const { mutations } = await workspace(page, false);
  const requests: object[] = [];
  await page.route('**/api/setup', async route => {
    requests.push(route.request().postDataJSON());
    await route.fulfill({ json: requests.length === 1 ? { kind: 'clarify', message: 'What should count as damage?', choices: ['Visible cracks or dents', 'Any color variation'] } : { kind: 'draft', message: 'Here is a focused decision.', draft: { title: 'Damage inspection', questions: [{ id: 'damage', kind: 'choice', prompt: 'Does this product show visible damage?', options: [{ label: 'Normal', description: '' }, { label: 'Damaged', description: '' }] }] } } });
  });
  await page.goto('/train?by=examples');
  await page.getByRole('button', { name: 'I have training data', exact: true }).click();
  await page.getByRole('link', { name: 'Import labeled examples', exact: true }).click();
  await expect(page.getByRole('tablist', { name: 'Decision capability' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'What will your model learn from?' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Images', exact: true })).toBeEnabled();
  if (kind === 'text') await page.screenshot({ path: '.private/training-chooser-desktop.png', fullPage: true, animations: 'disabled' });
  await page.getByRole('button', { name: kind === 'text' ? 'Text examples' : 'Images', exact: true }).click();
  const question = page.getByLabel(kind === 'text' ? 'The decision' : 'Image training decision', { exact: true });
  const answers = page.getByLabel(kind === 'text' ? 'Possible answers (optional)' : 'Image training answers', { exact: true });
  await question.fill('I need to catch damaged products.');
  await page.getByRole('button', { name: 'Help me set this up', exact: true }).click();
  await page.getByRole('button', { name: 'Visible cracks or dents', exact: true }).click();
  await expect(question).toHaveValue('Does this product show visible damage?');
  await expect(answers).toHaveValue('Normal\nDamaged');
  expect(JSON.stringify(requests)).toContain('exactly one choice question');
  await question.fill('Is this packaging visibly damaged?');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Continue bulk import', exact: true }).click();
  await expect(question).toHaveValue('Is this packaging visibly damaged?');
  await page.getByRole('button', { name: 'Change example type' }).click();
  await page.getByRole('button', { name: kind === 'text' ? 'Images' : 'Text examples', exact: true }).click();
  await page.getByRole('button', { name: 'Change example type' }).click();
  await page.getByRole('button', { name: kind === 'text' ? 'Text examples' : 'Images', exact: true }).click();
  await expect(question).toHaveValue('Is this packaging visibly damaged?');
  if (kind === 'images') { await page.setViewportSize({ width: 390, height: 844 }); await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' }); }
  await page.screenshot({ path: `.private/training-setup-${kind}.png`, fullPage: true, animations: 'disabled' });
  expect(await page.getByRole('dialog').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Bring examples of your work.' })).toBeVisible();
  expect(mutations).toEqual([]);
});

test('unsupported assistant suggestions leave the training draft unchanged', async ({ page }) => {
  await workspace(page, false);
  await page.route('**/api/setup', route => route.fulfill({ json: { kind: 'draft', message: 'Two questions.', draft: { title: 'Wrong shape', questions: ['first', 'second'].map(id => ({ id, kind: 'choice', prompt: 'A different question?', options: [{ label: 'A', description: '' }, { label: 'B', description: '' }] })) } } }));
  await page.goto('/train?by=examples');
  await page.getByRole('button', { name: 'I have training data', exact: true }).click();
  await page.getByRole('link', { name: 'Import labeled examples', exact: true }).click();
  await page.getByRole('button', { name: 'Text examples', exact: true }).click();
  await page.getByRole('button', { name: 'Route support tickets', exact: true }).click();
  await page.getByRole('button', { name: 'Help me set this up', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Your draft is unchanged');
  await expect(page.getByLabel('The decision', { exact: true })).toHaveValue('Which team should handle this support ticket?');
  await expect(page.getByLabel('Possible answers (optional)', { exact: true })).toHaveValue('Billing\nTechnical support\nAccount changes');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Try sample examples' })).toBeVisible();
});

for (const format of ['json', 'jsonl', 'paste']) test(`${format} intake preserves nested data through review and submission`, async ({ page }) => {
  const { mutations, uploads, created } = await workspace(page);
  const records = Array.from({ length: 6 }, (_, index) => ({
    case_id: `case-${index}`, content: { transcript: [{ text: `Request ${index}`, start: 0 }], brief: 'Route to the right team' },
    answer: index % 2 ? 'Billing' : 'Technical support', private_email: 'private@example.com',
  }));
  const source = format === 'jsonl' ? records.map(record => JSON.stringify(record)).join('\n') : JSON.stringify(records, null, 2);
  const input = page.getByLabel('Drop your data here or choose a file');
  await expect(input).toHaveAttribute('accept', /\.json.*\.jsonl/);
  if (format === 'paste') {
    await page.getByText('Or paste your data', { exact: true }).click();
    await page.getByLabel('Paste JSON or JSONL').fill(source);
    await page.getByRole('button', { name: 'Use pasted data', exact: true }).click();
  } else {
    await input.setInputFiles({ name: `cases.${format}`, mimeType: 'application/json', buffer: Buffer.from(source) });
  }
  await expect(page.getByText('6 examples found')).toBeVisible();
  await page.getByRole('button', { name: 'Review examples', exact: true }).click();
  await expect(page.getByText(/Source record 1$/)).toBeVisible();
  await expect(page.getByRole('definition')).toContainText('Request 0');
  await page.getByRole('button', { name: 'Check readiness' }).click();
  await expect(page.getByText('6 examples from 6 separate cases.')).toBeVisible();
  expect(mutations).toEqual([]);
  await page.getByLabel('I checked the answers', { exact: false }).check();
  await page.getByLabel('I am authorized', { exact: false }).check();
  await page.getByRole('button', { name: 'Send for training', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Choose who trains this run.');
  await page.getByRole('radio', { name: /^Private/ }).check();
  await page.getByRole('button', { name: 'Send for training', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  expect(created).toMatchObject({ tier: 'private' });
  expect(created).not.toHaveProperty('allow_open_tier_training');
  const examples = Object.values(uploads).flatMap(text => text.trim().split('\n').map(line => JSON.parse(line)));
  expect(examples).toHaveLength(6);
  expect(examples.every(row => Object.keys(row.state.information).join() === 'content')).toBe(true);
  expect(examples.map(row => JSON.parse(row.state.information.content).transcript[0].text).sort()).toEqual(records.map(record => record.content.transcript[0].text).sort());
  expect(JSON.stringify(examples)).not.toContain('private@example.com');
});

test('mobile pasted payload lets users select records and clears stale data after an invalid edit', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { mutations } = await workspace(page);
  await page.getByText('Or paste your data', { exact: true }).click();
  const paste = page.getByLabel('Paste JSON or JSONL');
  await paste.fill(JSON.stringify({ version: 'v1', data: [{ message: 'Invoice', answer: 'Billing' }, { message: 'Login', answer: 'Technical support' }] }, null, 2));
  await page.getByRole('button', { name: 'Use pasted data', exact: true }).click();
  await page.getByLabel('Choose the examples to use').selectOption('1');
  await expect(page.getByText('2 examples found')).toBeVisible();
  await expect(page.getByText('Fields outside the selected list are not included.')).toBeVisible();
  await paste.fill('{"message":');
  await expect(page.getByRole('button', { name: 'Review examples', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Use pasted data', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('JSON');
  await expect(page.getByText('2 examples found')).not.toBeVisible();
  await paste.fill('{"message":"Invoice","answer":"Billing"}\n{"message":"Login","answer":"Technical support"}');
  await page.getByRole('button', { name: 'Use pasted data', exact: true }).click();
  await expect(page.getByText('2 examples found')).toBeVisible();
  await page.getByRole('heading', { name: 'Bring examples of your work.' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: '.private/onboarding-data-mobile.png', fullPage: true, animations: 'disabled' });
  expect(await page.getByRole('dialog').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(mutations).toEqual([]);
});

test('a column that gives away the answer is flagged when chosen as information', async ({ page }) => {
  const { mutations } = await workspace(page);
  const agents: Record<string, string> = { Billing: 'Ana', Support: 'Raj', Accounts: 'Li' };
  const teams = Object.keys(agents);
  const rows = ['message,handled_by,team', ...Array.from({ length: 30 }, (_, i) => `Request ${i},${agents[teams[i % 3]]},${teams[i % 3]}`)];
  await page.getByLabel('Drop your data here or choose a file').setInputFiles({ name: 'tickets.csv', mimeType: 'text/csv', buffer: Buffer.from(rows.join('\n')) });
  await expect(page.getByText('30 examples found')).toBeVisible();
  const warning = page.getByRole('status').filter({ hasText: 'handled_by' });
  await expect(warning).toHaveCount(0);
  await page.getByText('Change what Zils reads or answers').click();
  const choice = page.locator('label').filter({ has: page.getByRole('checkbox') }).filter({ hasText: 'handled_by' });
  await expect(choice).toContainText('Gives away the answer in 100% of examples');
  await choice.getByRole('checkbox').check();
  await expect(warning).toContainText('handled_by gives away the answer in 100% of examples');
  await page.screenshot({ path: '.private/leak-warning.png', fullPage: true, animations: 'disabled' });
  await choice.getByRole('checkbox').uncheck();
  await expect(warning).toHaveCount(0);
  expect(mutations).toEqual([]);
});
