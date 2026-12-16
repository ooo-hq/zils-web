import { buildShortingState, WEEK } from './shorting-state';
import {
  BIN_MIDPOINTS,
  SHORTING_QUESTIONS,
  decodeLendingMarket,
  decodeLendingParams,
  type LendingMarket,
  type LendingParams,
  type ReturnBinKey,
  type ShortingScore,
  type ShortingFeatures,
} from './shorting';

export const DEFAULT_CUSTOM_MODEL_ID =
  'zils-adapter-08a46987-a8d7-42ff-9c3c-a454ab49f8e2-4ec7c8d0e12ba073249d67b9dd291bac28d295daf2ae6579af755cd110482b01';
export const DEFAULT_STOCK_MODEL_ID = 'zils-shared';
export const MAINNET_RPC_URL = 'https://entrypoint-finney.opentensor.ai';

export function shortingRpcUrl(): string {
  return process.env.ZILS_SHORTING_RPC_URL?.trim() || MAINNET_RPC_URL;
}

export class ShortingServiceError extends Error {
  constructor(
    message: string,
    public status = 503,
  ) {
    super(message);
  }
}

export function shortingLiveConfig(): {
  configured: boolean;
  endpoint: string;
  apiKey: string;
  customModel: string;
  stockModel: string;
} {
  const shortingKey = process.env.ZILS_SHORTING_API_KEY?.trim() || '';
  const sharedKey = (process.env.ZILS_DECISION_API_KEY ?? process.env.FEZ_DECISION_API_KEY)?.trim() || '';
  const apiKey = shortingKey || sharedKey;

  const explicitEndpoint =
    process.env.ZILS_SHORTING_API_URL?.trim() ||
    (process.env.ZILS_DECISION_API_URL ?? process.env.FEZ_DECISION_API_URL)?.trim() ||
    '';
  const endpoint = explicitEndpoint || (shortingKey ? 'https://api.zils.ai/v1/systemone' : '');

  const customModel = process.env.ZILS_SHORTING_MODEL?.trim() || DEFAULT_CUSTOM_MODEL_ID;
  const stockModel = process.env.ZILS_SHORTING_STOCK_MODEL?.trim() || DEFAULT_STOCK_MODEL_ID;

  return {
    configured: Boolean(apiKey && endpoint),
    endpoint,
    apiKey,
    customModel,
    stockModel,
  };
}

// Per-IP sliding window rate limiter (12 requests / 60s) to allow real live demos without spam abuse.
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 12;
const ipHits = new Map<string, number[]>();

export function checkRateLimit(ip: string, now = Date.now()): { allowed: boolean; retryAfterSec: number } {
  const cutoff = now - RATE_WINDOW_MS;
  const prev = (ipHits.get(ip) ?? []).filter((t) => t > cutoff);
  if (prev.length >= RATE_LIMIT_MAX) {
    const oldest = prev[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + RATE_WINDOW_MS - now) / 1000));
    ipHits.set(ip, prev);
    return { allowed: false, retryAfterSec };
  }
  prev.push(now);
  ipHits.set(ip, prev);
  if (ipHits.size > 2000) {
    for (const [k, v] of ipHits) {
      if (v.every((t) => t <= cutoff)) ipHits.delete(k);
    }
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function clientIpFromRequest(request: Request): string {
  const fwd = request.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0]?.trim() || 'unknown';
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

export interface LiveScoreResult {
  name: string;
  block_now: number;
  features: ShortingFeatures;
  market: LendingMarket;
  netuid: number;
  scored_at: string;
  cached: boolean;
  custom: ShortingScore;
  stock: ShortingScore;
}

const SCORE_CACHE_TTL_MS = 30_000;
const scoreCache = new Map<number, { expiresAt: number; value: LiveScoreResult }>();

export async function callZilsModel(
  endpoint: string,
  apiKey: string,
  modelId: string,
  rec: Awaited<ReturnType<typeof buildShortingState>>,
  signal: AbortSignal,
  send: typeof fetch,
): Promise<ShortingScore> {
  const t0 = performance.now();
  const res = await send(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: modelId,
      state: rec.state,
      questions: SHORTING_QUESTIONS,
    }),
    cache: 'no-store',
    redirect: 'error',
    signal,
  });

  if (!res.ok) {
    await res.body?.cancel().catch(() => {});
    if (res.status === 429) {
      throw new ShortingServiceError('The Zils API is at its rate limit. Try again in a moment.', 429);
    }
    if (res.status === 401 || res.status === 402) {
      throw new ShortingServiceError('Live Zils scoring is temporarily unavailable (account check failed).', 503);
    }
    throw new ShortingServiceError(`Zils API returned HTTP ${res.status}.`, 502);
  }

  const raw = (await res.json()) as {
    model?: string;
    usage?: { input_tokens?: number };
    answers?: {
      'subnet-short-return-band'?: { choice?: string; probabilities?: Record<string, number> };
      'subnet-short-beats-carry'?: { noul?: number };
      'subnet-short-drop10'?: { noul?: number };
      'subnet-short-squeeze10'?: { noul?: number };
    };
  };

  const latencyMs = Number((performance.now() - t0).toFixed(1));
  const ans = raw.answers;
  const rb = ans?.['subnet-short-return-band'];
  const probs = rb?.probabilities;
  const probabilities = [
    ans?.['subnet-short-beats-carry']?.noul, ans?.['subnet-short-drop10']?.noul, ans?.['subnet-short-squeeze10']?.noul,
    ...Object.keys(BIN_MIDPOINTS).map(key => probs?.[key]),
  ];
  if (!rb?.choice || !probs || probabilities.some(p => typeof p !== 'number' || !(p >= 0 && p <= 1))) {
    throw new ShortingServiceError('Incomplete Payoff-Box answer from Zils API.', 502);
  }

  let expRet = 0;
  const normalizedProbs: Record<string, number> = {};
  for (const key of Object.keys(BIN_MIDPOINTS) as ReturnBinKey[]) {
    const p = Number(probs[key] ?? 0);
    normalizedProbs[key] = Number(p.toFixed(5));
    expRet += p * BIN_MIDPOINTS[key];
  }

  const pBoxDrop10 = (probs.lt_m20 ?? 0) + (probs.m20_m14 ?? 0) + (probs.m14_m10 ?? 0);
  const pBoxSqueeze10 = probs.gt_p10 ?? 0;

  return {
    model: raw.model ?? modelId,
    latency_ms: latencyMs,
    input_tokens: raw.usage?.input_tokens ?? 0,
    return_band_choice: rb.choice,
    return_band_probs: normalizedProbs,
    exp_ret_7d_pct: Number(expRet.toFixed(2)),
    exp_short_pnl_pct: Number((-expRet - rec.features.est_7d_carry_and_fee_pct).toFixed(2)),
    p_box_drop10: Number(pBoxDrop10.toFixed(4)),
    p_box_squeeze10: Number(pBoxSqueeze10.toFixed(4)),
    p_beats_carry: Number(Number(ans?.['subnet-short-beats-carry']?.noul ?? 0).toFixed(4)),
    p_drop10: Number(Number(ans?.['subnet-short-drop10']?.noul ?? 0).toFixed(4)),
    p_squeeze10: Number(Number(ans?.['subnet-short-squeeze10']?.noul ?? 0).toFixed(4)),
  };
}

export async function scoreLiveSubnet(
  netuid: number,
  allowed: ReadonlySet<number>,
  signal: AbortSignal,
  send: typeof fetch = fetch,
  bypassCache = false,
): Promise<LiveScoreResult> {
  if (!allowed.has(netuid)) {
    throw new ShortingServiceError(`Subnet SN${netuid} is not in the live mainnet snapshot.`, 404);
  }

  const now = Date.now();
  const hit = scoreCache.get(netuid);
  if (!bypassCache && hit && hit.expiresAt > now) {
    return { ...hit.value, cached: true };
  }

  const cfg = shortingLiveConfig();
  if (!cfg.configured) {
    throw new ShortingServiceError('Live Zils scoring is not configured on this deployment.', 503);
  }

  const { rec, market } = await freshInputs(netuid, signal, send);
  const [custom, stock] = await Promise.all([
    callZilsModel(cfg.endpoint, cfg.apiKey, cfg.customModel, rec, signal, send),
    callZilsModel(cfg.endpoint, cfg.apiKey, cfg.stockModel, rec, signal, send),
  ]);

  const value: LiveScoreResult = {
    netuid,
    name: rec.name,
    block_now: rec.block_now,
    features: rec.features,
    market,
    scored_at: new Date().toISOString(),
    cached: false,
    custom,
    stock,
  };
  scoreCache.set(netuid, { expiresAt: now + SCORE_CACHE_TTL_MS, value });
  return value;
}

export async function chainRpc<T>(
  rpcUrl: string,
  method: string,
  params: unknown[],
  signal: AbortSignal,
  send: typeof fetch,
): Promise<T> {
  const res = await send(rpcUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'zils-shorting-showcase/1.0',
    },
    body: JSON.stringify({ id: 1, jsonrpc: '2.0', method, params }),
    cache: 'no-store',
    signal,
  });
  if (!res.ok) {
    await res.body?.cancel().catch(() => {});
    throw new ShortingServiceError(`Bittensor mainnet RPC returned HTTP ${res.status}.`, 502);
  }
  const body = (await res.json()) as { result?: T; error?: { message?: string } };
  if (body.error) {
    throw new ShortingServiceError(body.error.message || 'Bittensor mainnet RPC error.', 502);
  }
  return body.result as T;
}

export function archiveRpcUrl() {
  return process.env.ZILS_SHORTING_ARCHIVE_RPC_URL?.trim() || 'https://archive.chain.opentensor.ai';
}

export async function finalizedBlock(signal: AbortSignal, send = fetch) {
  const rpc = shortingRpcUrl();
  const head = await chainRpc<string>(rpc, 'chain_getFinalizedHead', [], signal, send);
  if (!/^0x[0-9a-f]{64}$/i.test(head)) throw new Error('Missing finalized block');
  const header = await chainRpc<{ number: string }>(rpc, 'chain_getHeader', [head], signal, send);
  const block = Number(header.number);
  if (!Number.isSafeInteger(block) || block <= WEEK) throw new Error('Invalid block number');
  return { block, head };
}

export async function archiveHash(block: number, signal: AbortSignal, send = fetch) {
  const hash = await chainRpc<string>(archiveRpcUrl(), 'chain_getBlockHash', [block], signal, send);
  if (!/^0x[0-9a-f]{64}$/i.test(hash)) throw new Error('Missing history');
  return hash;
}

// Share the common pool, basket and pruning reads across a batch pinned to one block.
export function readAt(url: string, hash: string, signal: AbortSignal, send = fetch) {
  const shared = new Map<string, Promise<string>>();
  return (method: string, data = '0x') => {
    const load = () => chainRpc<string>(url, 'state_call', [method, data, hash], signal, send);
    if (data !== '0x') return load();
    if (!shared.has(method)) shared.set(method, load().catch(e => { shared.delete(method); throw e; }));
    return shared.get(method)!;
  };
}

async function freshInputs(netuid: number, signal: AbortSignal, send: typeof fetch) {
  try {
    const { head, block } = await finalizedBlock(signal, send);
    const [past, market] = await Promise.all([
      archiveHash(block - WEEK, signal, send),
      fetchMainnetMarket(netuid, signal, send, head),
    ]);
    if (past === head) throw new Error('Missing history');
    if (!market.exists || market.is_dissolving) {
      throw new ShortingServiceError(`SN${netuid} has no active lending market.`, 422);
    }
    const rec = await buildShortingState(netuid, block,
      readAt(shortingRpcUrl(), head, signal, send), readAt(archiveRpcUrl(), past, signal, send), market);
    return { rec, market };
  } catch (err) {
    if (err instanceof ShortingServiceError && err.status === 422) throw err;
    throw new ShortingServiceError(`Could not verify current and 7-day mainnet data for SN${netuid}. Try again later.`, 502);
  }
}

export async function fetchMainnetParams(signal: AbortSignal, send: typeof fetch = fetch): Promise<LendingParams> {
  const rpcUrl = shortingRpcUrl();
  const t0 = performance.now();
  const [ver, paramsHex, longParamsHex] = await Promise.all([
    chainRpc<{ specVersion: number; transactionVersion: number }>(rpcUrl, 'state_getRuntimeVersion', [], signal, send),
    chainRpc<string>(rpcUrl, 'state_call', ['LendingRuntimeApi_params', '0x'], signal, send),
    chainRpc<string>(rpcUrl, 'state_call', ['LendingRuntimeApi_long_params', '0x'], signal, send),
  ]);
  const latencyMs = Number((performance.now() - t0).toFixed(1));
  return decodeLendingParams(paramsHex, longParamsHex, {
    endpoint: rpcUrl,
    latency_ms: latencyMs,
    spec_version: ver.specVersion,
    transaction_version: ver.transactionVersion,
  });
}

export async function fetchMainnetMarket(
  netuid: number,
  signal: AbortSignal,
  send: typeof fetch = fetch,
  blockHash?: string,
): Promise<LendingMarket> {
  if (!Number.isInteger(netuid) || netuid < 1 || netuid > 65535) {
    throw new ShortingServiceError('Invalid netuid.', 400);
  }
  const rpcUrl = shortingRpcUrl();
  const t0 = performance.now();
  const lo = (netuid & 0xff).toString(16).padStart(2, '0');
  const hi = ((netuid >> 8) & 0xff).toString(16).padStart(2, '0');
  const args = ['LendingRuntimeApi_market', `0x${lo}${hi}`];
  if (blockHash) args.push(blockHash);
  const hex = await chainRpc<string>(rpcUrl, 'state_call', args, signal, send);
  if (!/^0x(?:00|01[0-9a-f]{188})$/i.test(hex)) throw new ShortingServiceError('Invalid lending market response.', 502);
  const latencyMs = Number((performance.now() - t0).toFixed(1));
  return decodeLendingMarket(netuid, hex, latencyMs);
}

export const fetchTestnetParams = fetchMainnetParams;
export const fetchTestnetMarket = fetchMainnetMarket;
