import { z } from 'zod';
import { serviceUrl } from './training';

export const TOPUP_AMOUNTS_CENTS = [500, 2000, 5000, 10000] as const;
export const AUTO_RECHARGE_THRESHOLDS_CENTS = [100, 500, 1000, 2500, 5000] as const;
export const AUTO_RECHARGE_CAPS_CENTS = [2000, 5000, 10000, 25000, 50000, 100000] as const;
const amount = z.number().int().refine(value => TOPUP_AMOUNTS_CENTS.some(allowed => allowed === value));
const autoThreshold = z.number().int().refine(value => AUTO_RECHARGE_THRESHOLDS_CENTS.some(allowed => allowed === value));
const nanos = z.string().max(40).regex(/^-?(0|[1-9]\d*)$/);
const timestamp = z.string().datetime({ offset: true });
const count = z.string().max(40).regex(/^(0|[1-9]\d*)$/);
const usageSchema = z.object({
  since: timestamp, until: timestamp,
  calls: count, failed_calls: count, active_calls: count, input_tokens: count, unmetered_calls: count,
  training_runs: count, failed_training_runs: count, active_training_runs: count,
  inference_spend_nanos: count, training_spend_nanos: count,
  models: z.array(z.object({
    model_id: z.string().nullable(), model_name: z.string().nullable(),
    calls: count, failed_calls: count, active_calls: count, input_tokens: count, spend_nanos: count,
  })),
});
export type UsageSummary = z.infer<typeof usageSchema>;

function stripeUrl(value: string, hosts: string[]): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && hosts.includes(url.hostname) && !url.username && !url.password && !url.port;
  } catch { return false; }
}

const payment = z.object({
  id: z.string().uuid(), amount_cents: z.number().int().nonnegative(), status: z.enum(['pending', 'paid', 'refunded', 'expired']),
  source: z.enum(['checkout', 'auto_recharge']).optional(),
  created_at: timestamp,
  receipt_url: z.string().nullable().transform(value => value && stripeUrl(value, ['pay.stripe.com', 'receipts.stripe.com']) ? value : null),
});
const starterCreditSchema = z.object({
  enabled: z.boolean(),
  amount_nanos: count,
  claimed: z.boolean(),
  eligible: z.boolean(),
});
const savedCardSchema = z.object({
  brand: z.string().min(1).max(40),
  last4: z.string().regex(/^\d{4}$/),
  exp_month: z.number().int().min(1).max(12),
  exp_year: z.number().int().min(2020).max(2100),
});
const autoRechargeSchema = z.object({
  enabled: z.boolean(),
  threshold_cents: z.number().int().positive(),
  amount_cents: z.number().int().positive(),
  monthly_cap_cents: z.number().int().positive(),
  monthly_spent_cents: z.number().int().nonnegative(),
  paused: z.boolean(),
  last_error: z.string().nullable(),
  payment_method: savedCardSchema.nullable(),
});
const autoRechargeUpdateSchema = z.object({
  enabled: z.boolean(),
  threshold_cents: autoThreshold,
  amount_cents: amount,
  monthly_cap_cents: z.number().int().min(500).max(1_000_000),
}).refine(value => value.monthly_cap_cents >= value.amount_cents);
const summarySchema = z.object({
  mode: z.enum(['off', 'test', 'live']), currency: z.literal('usd'),
  balance_nanos: nanos, reserved_nanos: z.string().max(40).regex(/^(0|[1-9]\d*)$/), available_nanos: nanos,
  promo_nanos: count.optional(),
  free_training_runs: z.number().int().nonnegative(), topup_amounts_cents: z.array(amount),
  starter_credit: starterCreditSchema.optional(),
  auto_recharge: autoRechargeSchema.optional(),
  transactions: z.array(z.object({ id: z.string().min(1), kind: z.enum(['topup', 'inference', 'training', 'refund', 'grant']), amount_nanos: nanos, created_at: timestamp, reference: z.string() })),
  payments: z.array(payment),
  usage: usageSchema.optional(),
}).refine(value => {
  try { return BigInt(value.available_nanos) === BigInt(value.balance_nanos) - BigInt(value.reserved_nanos); }
  catch { return false; }
});
const checkoutSchema = z.object({ url: z.string().refine(value => stripeUrl(value, ['checkout.stripe.com'])), purchase_id: z.string().uuid() });
const setupUrlSchema = z.object({ url: z.string().refine(value => stripeUrl(value, ['checkout.stripe.com'])) });
const starterClaimSchema = z.object({
  status: z.literal('granted'),
  amount_nanos: count,
  summary: summarySchema,
});
const intentSchema = z.object({ amount_cents: amount, idempotency_key: z.string().uuid(), purchase_id: z.string().uuid().optional() });
export type BillingSummary = z.infer<typeof summarySchema>;
export type AutoRechargeSettings = z.infer<typeof autoRechargeUpdateSchema>;
export type CheckoutIntent = z.infer<typeof intentSchema>;

export class BillingError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?:
      | 'checkout_paid'
      | 'billing_unavailable'
      | 'email_unconfirmed'
      | 'starter_credit_claimed'
      | 'starter_credit_ineligible'
      | 'starter_credit_unavailable'
      | 'payment_method_required'
      | 'invalid_auto_recharge',
  ) { super(message); this.name = 'BillingError'; }
}

type InflightSummary = {
  promise: Promise<BillingSummary>;
  controller: AbortController;
  waiters: number;
};

const inflightSummaries = new WeakMap<typeof fetch, Map<string, InflightSummary>>();

function summaryMapFor(request: typeof fetch): Map<string, InflightSummary> {
  let map = inflightSummaries.get(request);
  if (!map) {
    map = new Map();
    inflightSummaries.set(request, map);
  }
  return map;
}

function waitForSummary(entry: InflightSummary, signal?: AbortSignal): Promise<BillingSummary> {
  entry.waiters += 1;
  let released = false;
  const release = (abort: boolean) => {
    if (released) return;
    released = true;
    entry.waiters -= 1;
    if (abort && entry.waiters === 0) entry.controller.abort();
  };
  if (!signal) {
    return entry.promise.finally(() => release(false));
  }
  return new Promise<BillingSummary>((resolve, reject) => {
    const onAbort = () => {
      release(true);
      reject(new BillingError('The billing service could not be reached. Check your connection and try again.', 0));
    };
    if (signal.aborted) { onAbort(); return; }
    signal.addEventListener('abort', onAbort, { once: true });
    entry.promise.then(
      value => { signal.removeEventListener('abort', onAbort); release(false); resolve(value); },
      error => { signal.removeEventListener('abort', onAbort); release(false); reject(error); },
    );
  });
}

export function billingApi(rawUrl: string, token: () => Promise<string>, request: typeof fetch = fetch) {
  const base = serviceUrl(rawUrl);
  async function readToken(): Promise<string> {
    let accessToken: string;
    try { accessToken = await token(); }
    catch { throw new BillingError('Your sign-in session could not be checked. Please try again.', 0); }
    if (!accessToken) throw new BillingError('Your session has expired. Please sign in again.', 401);
    return accessToken;
  }
  async function fetchJson<T>(path: string, accessToken: string, schema: z.ZodType<T>, body?: object, signal?: AbortSignal): Promise<T> {
    const timeout = AbortSignal.timeout(30_000);
    let response: Response;
    try {
      response = await request(`${base}${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        cache: 'no-store', credentials: 'omit', redirect: 'error',
      });
    } catch { throw new BillingError('The billing service could not be reached. Check your connection and try again.', 0); }
    if (!response.ok) {
      const failure = z.object({
        error: z.object({
          code: z.enum([
            'checkout_paid',
            'invalid_credentials',
            'email_unconfirmed',
            'starter_credit_claimed',
            'starter_credit_ineligible',
            'starter_credit_unavailable',
            'payment_method_required',
            'invalid_auto_recharge',
          ]),
        }),
      }).safeParse(await response.json().catch(() => null));
      const serviceCode = failure.success ? failure.data.error.code : undefined;
      // Older gateways send unknown billing routes through API-key authentication.
      // That rejection does not mean the Supabase user session has expired.
      const code = response.status === 401 && serviceCode === 'invalid_credentials' ? 'billing_unavailable'
        : response.status === 409 && serviceCode === 'checkout_paid' ? 'checkout_paid'
        : serviceCode === 'email_unconfirmed' || serviceCode === 'starter_credit_claimed' || serviceCode === 'starter_credit_ineligible' || serviceCode === 'starter_credit_unavailable' || serviceCode === 'payment_method_required' || serviceCode === 'invalid_auto_recharge' ? serviceCode
        : undefined;
      const message = code === 'billing_unavailable' ? 'Billing is not connected on this site yet. Please try again later.'
        : code === 'email_unconfirmed' ? 'Confirm your account’s email address before claiming starter credit.'
        : code === 'starter_credit_claimed' ? 'Starter credit has already been claimed for this account.'
        : code === 'starter_credit_ineligible' ? 'This email or account is not eligible for starter credit. Use a standard personal or work email before your first top-up.'
        : code === 'starter_credit_unavailable' ? (response.status === 429
          ? 'Today’s starter credit limit has been reached. Try again tomorrow or add credit now.'
          : 'Starter credit is currently unavailable.')
        : code === 'payment_method_required' ? 'Save a card before enabling auto-recharge.'
        : code === 'invalid_auto_recharge' ? 'Choose valid auto-recharge threshold, amount, and monthly limit values.'
        : response.status === 401 ? 'Your session has expired. Please sign in again.'
        : response.status === 403 ? 'Your account does not have permission to manage billing.'
        : response.status === 409 ? 'This checkout could not be continued. Refresh your billing details to check its status.'
        : response.status === 410 ? 'This checkout has expired. Choose an amount to start again.'
        : response.status === 429 ? 'Too many requests. Wait a moment before trying again.'
        : response.status === 503 ? (body === undefined
          ? 'Billing and usage are temporarily unavailable. Please try again later.'
          : 'Top-ups are not configured in this environment yet. Please try again later.')
        : 'The billing service could not complete this request. Please try again.';
      throw new BillingError(message, response.status, code);
    }
    const result = schema.safeParse(await response.json().catch(() => null));
    if (!result.success) throw new BillingError('The billing service returned an unexpected response.', 502);
    return result.data;
  }
  async function send<T>(path: string, schema: z.ZodType<T>, body?: object, signal?: AbortSignal): Promise<T> {
    const accessToken = await readToken();
    return fetchJson(path, accessToken, schema, body, signal);
  }
  async function loadSummary(signal?: AbortSignal): Promise<BillingSummary> {
    const accessToken = await readToken();
    if (signal?.aborted) throw new BillingError('The billing service could not be reached. Check your connection and try again.', 0);
    const map = summaryMapFor(request);
    const key = `${base}\0${accessToken}`;
    let entry = map.get(key);
    if (!entry) {
      const controller = new AbortController();
      const promise = fetchJson('/v1/billing', accessToken, summarySchema, undefined, controller.signal);
      entry = { promise, controller, waiters: 0 };
      map.set(key, entry);
      const created = entry;
      const cleanup = () => { if (map.get(key) === created) map.delete(key); };
      void promise.then(cleanup, cleanup);
    }
    return waitForSummary(entry, signal);
  }
  return {
    summary: loadSummary,
    checkout: (amountCents: number, idempotencyKey: string, signal?: AbortSignal) => {
      const parsed = intentSchema.safeParse({ amount_cents: amountCents, idempotency_key: idempotencyKey });
      if (!parsed.success) return Promise.reject(new BillingError('Choose a valid top-up amount and try again.', 400));
      return send('/v1/billing/checkout', checkoutSchema, parsed.data, signal);
    },
    claimStarterCredit: (signal?: AbortSignal) =>
      send('/v1/billing/starter-credit', starterClaimSchema, {}, signal),
    setupPaymentMethod: (signal?: AbortSignal) =>
      send('/v1/billing/payment-method/setup', setupUrlSchema, {}, signal),
    removePaymentMethod: (signal?: AbortSignal) =>
      send('/v1/billing/payment-method/remove', summarySchema, {}, signal),
    saveAutoRecharge: (settings: AutoRechargeSettings, signal?: AbortSignal) => {
      const parsed = autoRechargeUpdateSchema.safeParse(settings);
      if (!parsed.success) return Promise.reject(new BillingError('Choose valid auto-recharge threshold, amount, and monthly limit values.', 422, 'invalid_auto_recharge'));
      return send('/v1/billing/auto-recharge', summarySchema, parsed.data, signal);
    },
  };
}

/** Exact dollars: retain small inference charges without floating-point rounding. */
export function formatCredit(value: string): string {
  const number = BigInt(value);
  const absolute = number < 0n ? -number : number;
  const whole = (absolute / 1_000_000_000n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fraction = (absolute % 1_000_000_000n).toString().padStart(9, '0').replace(/0+$/, '').padEnd(2, '0');
  return `${number < 0n ? '−' : ''}$${whole}.${fraction}`;
}

/** Two-decimal amount for balances and spend; ledger rows use `formatCredit` for the exact charge. */
export function formatBalance(value: string): string {
  const number = BigInt(value), absolute = number < 0n ? -number : number;
  if (absolute > 0n && absolute < 10_000_000n) return number < 0n ? '<$0.01 owed' : '<$0.01';
  const rounded = (absolute + 5_000_000n) / 10_000_000n * 10_000_000n;
  return formatCredit((number < 0n ? -rounded : rounded).toString());
}

type IntentStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const storageKey = (scope: string) => `zils-billing-checkout:${scope}`;
const storageError = () => new BillingError('Allow browser storage to safely start or continue a top-up.', 0);

export function pendingCheckout(storage: IntentStorage, scope: string): CheckoutIntent | null {
  try {
    const raw = storage.getItem(storageKey(scope));
    if (!raw) return null;
    const result = intentSchema.safeParse(JSON.parse(raw));
    if (!result.success) throw storageError();
    return result.data;
  } catch { throw storageError(); }
}

export function checkoutIntent(storage: IntentStorage, scope: string, amountCents: number, makeId: () => string = () => crypto.randomUUID()): CheckoutIntent {
  const pending = pendingCheckout(storage, scope);
  if (pending) {
    if (pending.amount_cents !== amountCents) throw new BillingError('Continue your existing checkout before starting another top-up.', 409);
    return pending;
  }
  const intent = intentSchema.parse({ amount_cents: amountCents, idempotency_key: makeId() });
  try { storage.setItem(storageKey(scope), JSON.stringify(intent)); }
  catch { throw storageError(); }
  return intent;
}

export function attachCheckout(storage: IntentStorage, scope: string, purchaseId: string): void {
  const pending = pendingCheckout(storage, scope);
  if (!pending) throw new BillingError('Checkout could not be saved. Refresh and try again.', 0);
  const intent = intentSchema.parse({ ...pending, purchase_id: purchaseId });
  try { storage.setItem(storageKey(scope), JSON.stringify(intent)); }
  catch { throw storageError(); }
}

export function settleCheckout(storage: IntentStorage, scope: string, payments: BillingSummary['payments']): void {
  const pending = pendingCheckout(storage, scope);
  if (pending?.purchase_id && payments.some(payment => payment.id === pending.purchase_id && payment.status !== 'pending')) clearCheckout(storage, scope);
}

/** Call only after a verified terminal payment or a 410 from the checkout service. */
export function clearCheckout(storage: IntentStorage, scope: string): void {
  try { storage.removeItem(storageKey(scope)); }
  catch { throw storageError(); }
}
