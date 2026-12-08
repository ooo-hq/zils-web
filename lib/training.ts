import { z } from 'zod';
import { uploadSchema, uploadDescriptor, storageUrl, type StorageLocations } from './storage';

export const SPLITS = ['train', 'calibration', 'test'] as const;
export type Split = typeof SPLITS[number];
/** Open runs are free and may be trained by Zils network miners; private runs are charged and stay on Zils workers. */
export const TRAINING_TIERS = ['open', 'private'] as const;
export type TrainingTier = typeof TRAINING_TIERS[number];
export const MAX_DATASET_BYTES = 384 * 1024 * 1024;
/** Text adapters train on the pinned d3-mini profile, which accepts up to 255 outcomes per question; image questions use the image training profile's max_options. */
export const MAX_TEXT_OUTCOMES = 255;
export const acceptanceSchema = z.object({ min_accuracy: z.number().min(0).max(1), min_brier_improvement: z.number().min(0).max(2), previous_job_id: z.string().uuid().optional(), base_change: z.literal(true).optional(), migration: z.union([z.literal('no_regression'), z.literal(true)]).optional() })
  .refine(policy => !policy.base_change || Boolean(policy.previous_job_id), { message: 'A base change requires a previous model.', path: ['previous_job_id'] })
  .refine(policy => !policy.migration || policy.base_change === true, { message: 'Migration requires a base change.', path: ['base_change'] });
export const submissionSchema = z.object({
  name: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/, 'Use 1–64 lowercase letters, digits, or hyphens; start with a letter or digit.'),
  acceptance: acceptanceSchema,
  allow_training_data_export: z.literal(true, { error: 'Confirm permission to export training data to approved workers.' }),
  allow_jev_comparison: z.literal(true).optional(),
  pool: z.enum(['d3-lite', 'd3-nano', 'd3-mini', 'd3-flash', 'd3']).optional(),
  base_channel: z.enum(['stable', 'latest']).optional(),
  model: z.string().min(1).optional(),
  tier: z.enum(TRAINING_TIERS).optional(),
  allow_open_tier_training: z.literal(true).optional(),
});
export type Submission = z.infer<typeof submissionSchema>;
/** The request fields for a tier: an open run always carries the permission to share its training data with network miners. */
export const tierFields = (tier: TrainingTier) => tier === 'open' ? { tier, allow_open_tier_training: true as const } : { tier };
export const imageAcceptanceSchema = acceptanceSchema.safeExtend({ positive_class: z.string().min(1).optional(), min_positive_recall: z.number().min(0).max(1).optional(), max_false_positive_rate: z.number().min(0).max(1).optional(), min_class_recall: z.record(z.string(), z.number().min(0).max(1)).optional() });
export const imageIntakeSchema = z.object({ version: z.literal('zils-image-intake/v1'), seed: z.string().min(1).max(100), snapshot_sha256: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
export const imageSubmissionSchema = submissionSchema.extend({ model: z.string().min(1), image_intake: imageIntakeSchema,
  acceptance: imageAcceptanceSchema,
});
export type ImageSubmission = z.infer<typeof imageSubmissionSchema>;

export const STATUSES = ['uploading', 'validating', 'awaiting_approval', 'queued', 'running', 'evaluating', 'completed', 'failed'] as const;
const metrics = z.object({ accuracy: z.number().min(0).max(1), brier: z.number().min(0).max(2), skill: z.number().min(0).max(1) });
const count = z.number().int().nonnegative();
const rate = z.number().min(0).max(1);
const imageMetricFields = { count: count.optional(), cases: count.optional(), nll: z.number().nonnegative().optional(), unknown_rate: rate.optional(), unknown_count: count.optional(), outcome_order: z.array(z.string()).optional(), confusion: z.record(z.string(), z.record(z.string(), count)).optional(), per_class: z.record(z.string(), z.object({ support: count, true_positives: count, false_negatives: count, false_positives: count, negatives: count, recall: rate.nullable(), false_positive_rate: rate.nullable() })).optional() };
export const modelProfileIdSchema = z.enum(['kev-0.8b-v1', 'jevk5-4b-v0.3', 'h2o-lightning-4b-v1.2.3', 'imajev-4b-v1', 'd3-mini-4.5b-v1', 'd3-lite-0.8b-v1', 'd3-nano-2.2b-v1', 'd3-flash-8.4b-v1', 'd3-26b-v1'])
  .or(z.string().regex(/^d3-(?:mini-4\.5b|lite-0\.8b|nano-2\.2b|flash-8\.4b|26b)-zils-r[1-9]\d{0,8}$/))
  // The latest channel's weekly z3-mini soups, e.g. d3-mini-4.5b-2026w49.
  .or(z.string().regex(/^d3-mini-4\.5b-20\d\dw(?:0[1-9]|[1-4]\d|5[0-3])$/));
const modelSchema = z.object({ id: modelProfileIdSchema, name: z.string(), base: z.string(), base_revision: z.string().regex(/^[a-f0-9]{40}$/), inputs: z.object({ images: z.number().int().nonnegative().optional(), video: z.boolean().optional() }).nullable().optional() });
const jevComparisonSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('completed'), model: z.string().min(1), accuracy: rate, brier: z.number().min(0).max(2), trained_accuracy: rate, count: count.positive(), evaluated_at: z.string().datetime({ offset: true }), test_sha256: z.string().regex(/^[a-f0-9]{64}$/), checkpoint_sha256: z.string().regex(/^[a-f0-9]{64}$/) }),
  z.object({ status: z.enum(['pending', 'running', 'failed', 'skipped']), model: z.string().min(1), count: count.optional(), completed_cases: count.optional() }),
]);
export const jobSchema = z.object({
  id: z.string().uuid(), name: z.string(), status: z.enum(STATUSES), created_at: z.string().optional(), error: z.string().nullable().optional(),
  tier: z.enum(TRAINING_TIERS).optional(),
  model: modelSchema.nullable().optional(),
  dataset_source: z.object({ job_id: z.string().uuid(), job_sha256: z.string().regex(/^[a-f0-9]{64}$/), request_id: z.string().uuid() }).nullable().optional(),
  jev_comparison: jevComparisonSchema.nullable().optional().catch(null),
  acceptance: imageAcceptanceSchema.optional(),
  image_intake: imageIntakeSchema.nullable().optional(),
  selection: z.object({ version: z.literal('zils-version-selection/v1'), root_job_id: z.string().uuid(), previous: z.object({ job_id: z.string().uuid(), model_id: z.string().min(1), sha256: z.string().regex(/^[a-f0-9]{64}$/) }).nullable() }).nullable().optional(),
  data_expires_at: z.string().nullable().optional(),
  // Opt-in email when the run finishes; absent on a coordinator that predates it.
  email_when_done: z.boolean().optional(),
  email_sent: z.boolean().optional(),
  workflow: z.object({ state: z.string(), message: z.string().optional(), model_id: z.string().optional(), model_alias: z.string().optional(), model_name: z.string().min(1).max(128).optional(), fingerprint: z.string().optional() }).nullable().optional(),
  result: z.object({
    delivery: z.object({ status: z.enum(['accepted', 'no_qualifying_model', 'qualification_complete']), uid: z.number().optional(), sha256: z.string().optional(), brier_improvement: z.number().optional(), acceptance: imageAcceptanceSchema.optional() }),
    image_metrics_version: z.literal('zils-image-metrics/v1').optional(),
    baseline: metrics.extend(imageMetricFields),
    miners: z.array(z.object({ uid: z.number(), status: z.string(), accuracy: z.number().optional(), brier: z.number().optional(), skill: z.number().optional(), ...imageMetricFields })),
    weights: z.record(z.string(), z.number()),
  }).nullable().optional(),
});
export type Job = z.infer<typeof jobSchema>;
export const migrationPreviewSchema = z.object({
  job: jobSchema,
  counts: z.object({ train: count.positive(), calibration: count.positive(), test: count.positive() }),
  acceptance: acceptanceSchema,
  allow_jev_comparison: z.boolean(),
});
export const migrationRequestSchema = submissionSchema.pick({ model: true, pool: true, base_channel: true }).extend({ model: modelProfileIdSchema, request_id: z.string().uuid() });
export type MigrationPreview = z.infer<typeof migrationPreviewSchema>;
/** Multimodal base capability alone does not make a text dataset an image job. */
export const isImageJob = (job: Job) => Boolean(job.image_intake) || job.model?.id === 'imajev-4b-v1';
/** Who trains a run, for its label; runs created before tiers have none. */
export const tierLabel = (job: Job) => job.tier === 'open' ? 'Open tier · free' : job.tier === 'private' ? 'Private' : null;
export const terminal = (job: Job) => job.status === 'completed' || job.status === 'failed';
export const canDownload = (job: Job) => job.status === 'completed' && job.result?.delivery.status === 'accepted';
/** Open-tier models are served by Zils and used through the API; model files come with private training. */
export const canDownloadFiles = (job: Job) => canDownload(job) && job.tier !== 'open';
export const DOWNLOAD_FILES = ['adapter_config.json', 'adapter_model.safetensors', 'head.pt', 'release.json'] as const;
const TEXT_ADAPTER_DOWNLOAD_FILES = ['adapter_config.json', 'adapter_model.safetensors', 'model.json', 'release.json'] as const;
const IMAGE_DOWNLOAD_FILES = ['adapter_config.json', 'adapter_model.safetensors', 'decision_readout.json', 'decision_readout.safetensors', 'model.json', 'release.json'] as const;
export const downloadFiles = (job: Job) => job.model?.id === 'imajev-4b-v1' ? IMAGE_DOWNLOAD_FILES : (job.model?.id === 'jevk5-4b-v0.3' || job.model?.id === 'h2o-lightning-4b-v1.2.3' || job.model?.id?.startsWith('d3-')) ? TEXT_ADAPTER_DOWNLOAD_FILES : DOWNLOAD_FILES;

export function serviceUrl(raw: string): string {
  const url = new URL(raw);
  if (url.username || url.password || url.search || url.hash || !(url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) throw new Error('Use an HTTPS service URL (HTTP is allowed only for local development).');
  return url.href.replace(/\/$/, '');
}

const json = z.json();
const rowSchema = z.object({ id: z.string().min(1), group_id: z.string().min(1), family: z.string().min(1), state: json, question: z.object({ type: z.enum(['noul', 'choice', 'score']), criteria: json.optional() }).passthrough(), label: z.string().min(1) });
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
  return JSON.stringify(value);
}

/** Stream files locally; retain only IDs, group membership, and prompt hashes. */
export async function validateDatasets(files: Record<Split, Blob>, signal?: AbortSignal): Promise<Record<Split, number>> {
  const ids = new Set<string>();
  const groups = new Map<string, Split>();
  const prompts = new Map<string, Split>();
  const families = { train: new Set<string>(), calibration: new Set<string>(), test: new Set<string>() };
  const counts = { train: 0, calibration: 0, test: 0 };
  for (const split of SPLITS) {
    const file = files[split];
    if (!file || file.size === 0 || file.size > MAX_DATASET_BYTES) throw new Error(`${split}: choose a nonempty JSONL file, at most 384 MiB.`);
    let line = 0;
    const consume = async (text: string) => {
      signal?.throwIfAborted();
      line++;
      if (!text.trim()) return;
      let input: unknown;
      try { input = JSON.parse(text); } catch { throw new Error(`${split}, line ${line}: invalid JSON.`); }
      const parsed = rowSchema.safeParse(input);
      if (!parsed.success) throw new Error(`${split}, line ${line}: requires id, group_id, family, state, question, and label with valid types.`);
      const row = parsed.data;
      const q = row.question;
      const choices = q.type === 'noul' ? ['false', 'true'] : q.type === 'score' && Array.isArray(q.criteria) ? q.criteria.map((_, i) => String(i)) : q.type === 'choice' && q.criteria && typeof q.criteria === 'object' && !Array.isArray(q.criteria) ? Object.keys(q.criteria) : [];
      if (q.type === 'noul' && q.criteria != null && (typeof q.criteria !== 'object' || Array.isArray(q.criteria) || Object.keys(q.criteria).some(key => !['true', 'false'].includes(key)))) throw new Error(`${split}, line ${line}: noul criteria must use true/false keys.`);
      if (new TextEncoder().encode(JSON.stringify(input)).length > 128 * 1024) throw new Error(`${split}, line ${line}: case exceeds 128 KiB.`);
      if (choices.length < 2 || choices.length > MAX_TEXT_OUTCOMES || choices.some(key => !key) || !choices.includes(row.label)) throw new Error(`${split}, line ${line}: question needs 2–${MAX_TEXT_OUTCOMES} outcomes and a label matching an outcome.`);
      if (ids.has(row.id)) throw new Error(`${split}, line ${line}: duplicate case ID across the datasets.`);
      ids.add(row.id);
      if (groups.has(row.group_id) && groups.get(row.group_id) !== split) throw new Error(`${split}, line ${line}: related source group crosses dataset splits.`);
      groups.set(row.group_id, split);
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical([row.state, row.question])));
      const key = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
      if (prompts.has(key) && prompts.get(key) !== split) throw new Error(`${split}, line ${line}: exact prompt crosses dataset splits.`);
      prompts.set(key, split);
      families[split].add(row.family);
      counts[split]++;
    };
    const reader = file.stream().getReader();
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let pending = '';
    try {
      while (true) {
        signal?.throwIfAborted();
        const { done, value } = await reader.read();
        pending += done ? decoder.decode() : decoder.decode(value, { stream: true });
        let start = 0;
        for (let end = pending.indexOf('\n'); end !== -1; end = pending.indexOf('\n', start)) {
          await consume(pending.slice(start, end));
          start = end + 1;
        }
        pending = pending.slice(start);
        if (done) { if (pending) await consume(pending); break; }
      }
    } finally { await reader.cancel(); reader.releaseLock(); }
    if (!counts[split]) throw new Error(`${split}: no dataset rows found.`);
  }
  if (families.calibration.size !== families.test.size || [...families.test].some(family => !families.calibration.has(family) || !families.train.has(family))) throw new Error('Calibration and test must have the same families, all present in training.');
  return counts;
}

const uploadSlot = z.union([uploadSchema, z.object({ uploaded: z.literal(true) })]);
const uploadsSchema = z.object({ train: uploadSlot, calibration: uploadSlot, test: uploadSlot });
export class TrainingApiError extends Error { constructor(message: string, public status: number) { super(message); } }

export function trainingApi(baseUrl: string, storage: StorageLocations, token: () => Promise<string>, request: typeof fetch = fetch) {
  const base = serviceUrl(baseUrl);
  async function call<T>(path: string, schema: z.ZodType<T>, body?: unknown, signal?: AbortSignal): Promise<T> {
    const accessToken = await token();
    if (!accessToken) throw new TrainingApiError('Your session expired. Sign in again.', 401);
    let response: Response;
    try {
      response = await request(`${base}/v1/jobs${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { Authorization: `Bearer ${accessToken}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(30_000)]) : AbortSignal.timeout(30_000), cache: 'no-store', credentials: 'omit', redirect: 'error' });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new Error('Cannot reach the training coordinator. Check your connection and try again.');
    }
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const error = z.object({ error: z.string().max(2000) }).safeParse(data);
      throw new TrainingApiError(response.status === 401 ? 'Your session expired. Sign in again.' : error.success ? error.data.error : `Training request failed (${response.status}).`, response.status);
    }
    const parsed = schema.safeParse(data);
    if (!parsed.success) throw new Error('The coordinator returned an unsupported response. Refresh or contact the operator.');
    return parsed.data;
  }
  const idPath = (id: string) => `/${z.string().uuid().parse(id)}`;
  function checkedUploads<T extends { job: Job; uploads: z.infer<typeof uploadsSchema> }>(result: T, expectedId?: string): T {
    if (expectedId && result.job.id !== expectedId) throw new Error('The upload does not match this job.');
    for (const split of SPLITS) {
      const descriptor = result.uploads[split];
      if ('uploaded' in descriptor) continue;
      const slot = uploadDescriptor(descriptor, storage, 'dataset-upload');
      if (!new URL(slot.url).pathname.endsWith(`/${result.job.id}/inputs/${split}.jsonl`)) throw new Error('The upload does not match this job.');
    }
    return result;
  }
  return {
    list: (signal?: AbortSignal) => call('', z.object({ jobs: z.array(jobSchema), models: z.array(jobSchema).optional() }), undefined, signal),
    get: (id: string, signal?: AbortSignal) => call(idPath(id), z.object({ job: jobSchema }), undefined, signal),
    migrationPreview: async (id: string, signal?: AbortSignal) => {
      const result = await call(`${idPath(id)}/migration`, migrationPreviewSchema, undefined, signal);
      if (result.job.id !== id) throw new Error('The saved dataset belongs to a different model.');
      return result;
    },
    migrate: async (id: string, input: z.infer<typeof migrationRequestSchema>, signal?: AbortSignal) => {
      const body = migrationRequestSchema.parse(input);
      const result = await call(`${idPath(id)}/migration`, z.object({ job: jobSchema }), body, signal);
      if (result.job.model?.id !== body.model || result.job.dataset_source?.job_id !== id || result.job.dataset_source.request_id !== body.request_id) throw new Error('The migration response did not match. Retry to recover your saved run.');
      return result;
    },
    create: (input: Submission, signal?: AbortSignal) => call('', z.object({ job: jobSchema, uploads: uploadsSchema }), submissionSchema.parse(input), signal).then(result => { if (input.model && result.job.model?.id !== input.model) throw new Error('The returned job profile differs from your selected model. Check saved runs before submitting again.'); return checkedUploads(result); }),
    createImage: (input: ImageSubmission, signal?: AbortSignal) => call('', z.object({ job: jobSchema, uploads: uploadsSchema }), imageSubmissionSchema.parse(input), signal).then(result => { if (result.job.model?.id !== input.model) throw new Error('The returned job profile differs from your selected model. Check saved runs before submitting again.'); return checkedUploads(result); }),
    imageAssets: (id: string, signal?: AbortSignal) => call(`${idPath(id)}/image-assets`, z.object({ assets: z.array(z.object({ id: z.string().uuid(), filename: z.string(), source_sha256: z.string() })) }), undefined, signal),
    resume: (id: string, signal?: AbortSignal) => call(`${idPath(id)}/uploads`, z.object({ job: jobSchema, uploads: uploadsSchema }), {}, signal).then(result => checkedUploads(result, id)),
    cancel: (id: string, signal?: AbortSignal) => call(`${idPath(id)}/cancel`, z.object({ job: jobSchema }), {}, signal),
    notify: (id: string, emailWhenDone: boolean, signal?: AbortSignal) => call(`${idPath(id)}/notify`, z.object({ job: jobSchema }), { email_when_done: emailWhenDone }, signal),
    submit: (id: string, signal?: AbortSignal) => call(`${idPath(id)}/submit`, z.object({ job: jobSchema }), {}, signal),
    downloads: async (job: Job, signal?: AbortSignal) => {
      if (!canDownload(job)) throw new Error('Downloads require a completed, accepted model.');
      if (!canDownloadFiles(job)) throw new Error('Models trained on the open tier are served by Zils through the API. Model files come with private training.');
      const schema = z.object({ downloads: z.record(z.string(), z.object({ url: z.string() })) });
      const data = await call(`${idPath(job.id)}/downloads`, schema, undefined, signal);
      const files = downloadFiles(job);
      if (Object.keys(data.downloads).length !== files.length || files.some(name => !data.downloads[name])) throw new Error('The model download does not match this job’s model version.');
      return files.map(name => {
        const url = storageUrl(data.downloads[name].url, storage, 'model-download');
        if (!url.pathname.includes(`/fez-training-models/${job.id}/releases/`) || !url.pathname.endsWith(`/${name}`)) throw new Error('The model download does not match this job.');
        return { name, url: url.href };
      });
    },
    upload: async (split: Split, descriptor: z.infer<typeof uploadSchema>, file: Blob, signal?: AbortSignal) => {
      const valid = uploadDescriptor(descriptor, storage, 'dataset-upload');
      if (!new URL(valid.url).pathname.endsWith(`/inputs/${split}.jsonl`)) throw new Error('The upload does not match this split.');
      if (!file.size || file.size > MAX_DATASET_BYTES) throw new Error(`${split}: file must be nonempty and at most 384 MiB.`);
      try {
        const response = await request(valid.url, { method: valid.method, headers: valid.headers, body: file, credentials: 'omit', redirect: 'error', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(600_000)]) : AbortSignal.timeout(600_000) });
        if (!response.ok) throw new Error('Upload rejected.');
      } catch (error) {
        if (signal?.aborted) throw error;
        throw new Error(`${split} upload failed. Uploaded files are not overwritten. Use Resume missing uploads with the original files, or retry submission if all files arrived.`);
      }
    },
  };
}
