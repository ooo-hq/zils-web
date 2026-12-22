'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ArrowRight, ArrowUpRight, FlaskConical, LockKeyhole } from 'lucide-react';
import { PlanCard } from '@/components/plan-card';
import { tierApi } from '@/lib/account-tier';
import { useAuthSession } from '@/components/auth-session';
import { BillingUsage, BillingUsageDetails } from '@/components/billing-usage';
import { Section, workspacePage } from '@/components/workspace-page';
import { billingApi, BillingError, TOPUP_AMOUNTS_CENTS, AUTO_RECHARGE_THRESHOLDS_CENTS, AUTO_RECHARGE_CAPS_CENTS, formatBalance, formatCredit, checkoutIntent, pendingCheckout, attachCheckout, settleCheckout, clearCheckout, type BillingSummary, type CheckoutIntent } from '@/lib/billing';
import styles from '@/app/(home)/billing/billing.module.css';

type Config = { url: string; key: string; apiUrl: string };
type Props = { config: Config; testPreview: boolean; checkoutReturn: 'success' | 'cancelled' | null; setupReturn?: 'success' | 'cancelled' | null; view?: 'billing' | 'usage' };
const date = (value: string) => new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const labels = { topup: 'Credit added', inference: 'Model usage', training: 'Training run', refund: 'Refund', grant: 'Starter credit' };
const brandLabel = (brand: string) => brand.charAt(0).toUpperCase() + brand.slice(1);

export function BillingDashboard(props: Props) {
  const { client, session, error } = useAuthSession(props.config);
  if (session === undefined) return <p className={workspacePage.sub} role="status">Checking your session…</p>;
  if (!session || !client) return <section aria-labelledby="billing-sign-in">
    <Section label={props.view === 'usage' ? 'Sign in to view usage' : 'Sign in to view billing'} id="billing-sign-in" />
    <p className={workspacePage.sub}>{props.view === 'usage' ? 'See your API calls, training runs, and spend by model.' : 'Check your credit, manage top-ups, and view receipts for your account.'}</p>
    {error && <p role="alert" className={workspacePage.notice}>{error}</p>}
    <div className={workspacePage.actions}><Link href="/train" className={styles.button}>Sign in to Zils</Link></div>
  </section>;
  return <AccountBilling key={session.user.id} {...props} client={client} owner={session.user.id} />;
}

function AccountBilling({ config, client, owner, testPreview, checkoutReturn, setupReturn = null, view = 'billing' }: Props & { client: SupabaseClient; owner: string }) {
  const [summary, setSummary] = useState<BillingSummary | null>(null);
  const [pending, setPending] = useState<CheckoutIntent | null>(null);
  const [refreshing, setRefreshing] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [expired, setExpired] = useState(false);
  const [stale, setStale] = useState(false);
  const [autoEnabled, setAutoEnabled] = useState(false);
  const [autoThreshold, setAutoThreshold] = useState<number>(500);
  const [autoAmount, setAutoAmount] = useState<number>(2000);
  const [autoCap, setAutoCap] = useState<number>(10000);
  const life = useRef<AbortController | null>(null);
  const mutation = useRef(false);
  const api = useMemo(() => billingApi(config.apiUrl, async () => {
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    return data.session?.user.id === owner ? data.session.access_token : '';
  }), [config.apiUrl, client, owner]);
  const plan = useMemo(() => tierApi(config.apiUrl, async () => {
    const { data } = await client.auth.getSession();
    return data.session?.user.id === owner ? data.session.access_token : '';
  }), [config.apiUrl, client, owner]);
  const scopeFor = useCallback((mode: string) => `${config.apiUrl}:${owner}:${mode}`, [config.apiUrl, owner]);
  const handleError = useCallback((error: unknown) => {
    setError(error instanceof BillingError ? error.message : 'Billing could not be loaded. Please refresh and try again.');
    setExpired(error instanceof BillingError && error.status === 401 && error.code !== 'billing_unavailable');
  }, []);
  const syncAutoForm = useCallback((result: BillingSummary) => {
    if (!result.auto_recharge) return;
    setAutoEnabled(result.auto_recharge.enabled);
    setAutoThreshold(result.auto_recharge.threshold_cents);
    setAutoAmount(result.auto_recharge.amount_cents);
    setAutoCap(result.auto_recharge.monthly_cap_cents);
  }, []);

  const load = useCallback((signal: AbortSignal) => api.summary(signal)
    .then(result => {
      if (signal.aborted) return;
      setSummary(result); syncAutoForm(result); setStale(false); setExpired(false);
      const scope = scopeFor(result.mode);
      settleCheckout(window.localStorage, scope, result.payments);
      setPending(pendingCheckout(window.localStorage, scope));
    }).catch(error => {
      if (!signal.aborted) { setStale(true); handleError(error); }
    }).finally(() => { if (!signal.aborted) setRefreshing(false); }), [api, handleError, scopeFor, syncAutoForm]);
  useEffect(() => {
    const controller = new AbortController(); life.current = controller;
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  function refresh() {
    if (refreshing || busy || !life.current) return;
    setRefreshing(true); setError(''); void load(life.current.signal);
  }
  const canCheckout = summary?.mode === (testPreview ? 'test' : 'live') && !stale && !expired;
  const canClaimStarter = Boolean(canCheckout && summary?.starter_credit?.eligible && BigInt(summary.starter_credit.amount_nanos) > 0n);

  async function claimStarter() {
    const signal = life.current?.signal;
    if (!canClaimStarter || !summary || !signal || signal.aborted || mutation.current || refreshing) return;
    mutation.current = true; setBusy(true); setError(''); setNotice('');
    try {
      const granted = await api.claimStarterCredit(signal);
      if (signal.aborted) return;
      setSummary(granted.summary); setStale(false); setExpired(false);
      setNotice(`Added ${formatBalance(granted.amount_nanos)} inference-only starter credit to your balance.`);
    } catch (error) {
      if (!signal.aborted) handleError(error);
    } finally { mutation.current = false; if (!signal.aborted) setBusy(false); }
  }

  async function setupCard() {
    const signal = life.current?.signal;
    if (!canCheckout || !summary || !signal || signal.aborted || mutation.current || refreshing) return;
    mutation.current = true; setBusy(true); setError(''); setNotice('');
    try {
      const result = await api.setupPaymentMethod(signal);
      if (signal.aborted) return;
      window.location.assign(result.url);
    } catch (error) {
      if (!signal.aborted) handleError(error);
    } finally { mutation.current = false; if (!signal.aborted) setBusy(false); }
  }

  async function removeCard() {
    const signal = life.current?.signal;
    if (!canCheckout || !summary || !signal || signal.aborted || mutation.current || refreshing) return;
    mutation.current = true; setBusy(true); setError(''); setNotice('');
    try {
      const updated = await api.removePaymentMethod(signal);
      if (signal.aborted) return;
      setSummary(updated); syncAutoForm(updated); setStale(false); setExpired(false);
      setNotice('Saved card removed and auto-recharge disabled.');
    } catch (error) {
      if (!signal.aborted) handleError(error);
    } finally { mutation.current = false; if (!signal.aborted) setBusy(false); }
  }

  async function saveAutoRechargeSettings() {
    const signal = life.current?.signal;
    if (!canCheckout || !summary || !signal || signal.aborted || mutation.current || refreshing) return;
    const cap = Math.max(autoCap, autoAmount);
    mutation.current = true; setBusy(true); setError(''); setNotice('');
    try {
      const updated = await api.saveAutoRecharge({
        enabled: autoEnabled,
        threshold_cents: autoThreshold,
        amount_cents: autoAmount,
        monthly_cap_cents: cap,
      }, signal);
      if (signal.aborted) return;
      setSummary(updated); syncAutoForm(updated); setStale(false); setExpired(false);
      setNotice(autoEnabled
        ? `Auto-recharge enabled: add $${autoAmount / 100} when credit drops below $${autoThreshold / 100} (monthly cap $${cap / 100}).`
        : 'Auto-recharge settings saved (disabled).');
    } catch (error) {
      if (!signal.aborted) handleError(error);
    } finally { mutation.current = false; if (!signal.aborted) setBusy(false); }
  }

  async function topUp(amountCents: number) {
    const signal = life.current?.signal;
    if (!canCheckout || !summary || !signal || signal.aborted || mutation.current || refreshing) return;
    mutation.current = true; setBusy(true); setError(''); setNotice('');
    const scope = scopeFor(summary.mode);
    try {
      const intent = checkoutIntent(window.localStorage, scope, amountCents);
      setPending(intent);
      const checkout = await api.checkout(intent.amount_cents, intent.idempotency_key, signal);
      if (signal.aborted) return;
      attachCheckout(window.localStorage, scope, checkout.purchase_id);
      window.location.assign(checkout.url);
    } catch (error) {
      if (!signal.aborted) {
        if (error instanceof BillingError && (error.status === 410 || error.code === 'checkout_paid')) {
          try { clearCheckout(window.localStorage, scope); setPending(null); }
          catch (storageError) { handleError(storageError); return; }
          if (error.code === 'checkout_paid') {
            setNotice('Payment already confirmed.'); setRefreshing(true);
            await load(signal);
            return;
          }
        }
        handleError(error);
      }
    } finally { mutation.current = false; if (!signal.aborted) setBusy(false); }
  }

  if (view === 'usage') {
    const reload = <button type="button" onClick={refresh} disabled={refreshing || busy}>{refreshing ? 'Refreshing…' : 'Refresh'}</button>;
    return <>
      {error && <p className={workspacePage.notice} role="alert">{error}{expired && <> <Link href="/train">Sign in again</Link>.</>}</p>}
      {!summary || expired ? <><Section label="Account usage" action={reload} /><p className={workspacePage.sub} role="status">{expired ? 'Sign in again to view your account.' : refreshing ? 'Loading your usage…' : 'Your usage is unavailable. Refresh to try again.'}</p></> : <>
        <BillingUsage usage={summary.usage} action={reload} status={refreshing ? 'Updating usage…' : stale ? 'Usage could not be refreshed.' : summary.mode === 'test' ? 'Test mode. All amounts in USD.' : 'All amounts in USD.'} />
        <BillingUsageDetails usage={summary.usage} />
      </>}
    </>;
  }

  return <>
    {(summary?.mode === 'test' || (!summary && testPreview)) && <section className={styles.testNotice} aria-labelledby="test-mode-heading"><FlaskConical size={16} aria-hidden="true" /><div><h2 id="test-mode-heading">Test mode</h2><p>Use Stripe test payments only. This credit is for testing and is separate from real money. Real paid access is not open.</p></div></section>}
    {checkoutReturn && <p className={workspacePage.notice} role="status">{checkoutReturn === 'success'
      ? 'You returned from checkout. Credit is added only after payment is confirmed. Refresh to check your latest balance and payment status.'
      : 'Checkout was cancelled. Refresh to check your latest balance. You can continue an unfinished checkout when you’re ready.'}</p>}
    {setupReturn && <p className={workspacePage.notice} role="status">{setupReturn === 'success'
      ? 'You returned from card setup. Your saved card appears below once confirmed by Stripe—refresh if it has not appeared yet.'
      : 'Card setup was cancelled. No payment method was saved.'}</p>}
    {error && <p className={workspacePage.notice} role="alert">{error}{expired && <> <Link href="/train">Sign in again</Link>.</>}</p>}
    {notice && <p className={workspacePage.notice} role="status">{notice}</p>}
    <Section label="Credit" action={<button type="button" onClick={refresh} disabled={refreshing || busy}>{refreshing ? 'Refreshing…' : 'Refresh'}</button>} />
    {!summary || expired ? <p className={workspacePage.sub} role="status">{expired ? 'Sign in again to view your account.' : refreshing ? 'Loading your billing details…' : 'Your billing details are unavailable. Refresh to try again.'}</p> : <>
      {canClaimStarter && summary.starter_credit && (
        <section className={styles.starterCard} aria-labelledby="starter-credit-heading">
          <div className={styles.starterCopy}>
            <h2 id="starter-credit-heading">Start without a card — claim {formatBalance(summary.starter_credit.amount_nanos)} starter credit</h2>
            <p>
              Covers up to 50M logical input tokens at $0.04 / 1M (roughly 65k–130k hosted <code>approve()</code>, <code>verify()</code>, or <code>commit()</code> calls). Inference only—private GPU training runs still require a paid top-up or the free open miner tier.
            </p>
          </div>
          <button type="button" className={styles.button} onClick={() => void claimStarter()} disabled={busy || refreshing}>
            {busy ? 'Claiming credit…' : `Claim ${formatBalance(summary.starter_credit.amount_nanos)} starter credit`}
          </button>
        </section>
      )}
      <div className={workspacePage.split}>
          <section className={styles.start} aria-labelledby="credit-heading">
            <h2 id="credit-heading">Available credit</h2>
            <p className={styles.startAmount}><strong>{formatCredit(summary.available_nanos)}</strong><span>{summary.mode === 'test' ? 'test credit' : 'prepaid credit'}</span></p>
            <dl className={styles.balances}>
              <div><dt>Total balance</dt><dd>{formatCredit(summary.balance_nanos)}</dd></div>
              <div><dt>Reserved for work in progress</dt><dd>{formatCredit(summary.reserved_nanos)}</dd></div>
              {summary.promo_nanos && BigInt(summary.promo_nanos) > 0n && <div><dt>Starter credit (inference only)</dt><dd>{formatCredit(summary.promo_nanos)}</dd></div>}
            </dl>
            <p className={styles.balanceNote}>Shared across your models and API keys. {refreshing ? 'Updating billing…' : stale ? 'Billing details could not be refreshed.' : 'All amounts in USD.'}</p>
            {summary.mode !== 'off' && BigInt(summary.available_nanos) < 2_000_000_000n && <p className={styles.lowBalance}><strong>{BigInt(summary.available_nanos) <= 0n ? 'No available credit' : 'Low credit'}</strong><span>{summary.free_training_runs > 0 ? 'Your included training is still available.' : 'Top up to cover new paid usage.'}</span></p>}
          </section>
          <section className={styles.topUp} aria-labelledby="topup-heading">
            <div className={styles.topUpHeading}><h2 id="topup-heading">Add credit</h2><Link href="/pricing" className={styles.pricingLink}>View pricing<ArrowUpRight size={14} aria-hidden="true" /></Link></div><p>One-time top-up, or configure auto-recharge below.</p>
            {!canCheckout && <p className={styles.unavailable}>{summary.mode === 'off' ? 'Payments are currently disabled.' : 'Top-ups are unavailable in this environment.'}</p>}
            <div className={styles.amounts}>{TOPUP_AMOUNTS_CENTS.map(amount => <button type="button" key={amount} onClick={() => void topUp(amount)} disabled={!canCheckout || busy || refreshing || !summary.topup_amounts_cents.includes(amount) || Boolean(pending)} aria-label={`Add $${amount / 100}`}><span>Add <strong>${amount / 100}</strong></span><ArrowRight size={16} aria-hidden="true" /></button>)}</div>
            {pending && <div className={styles.pending}><p>An unfinished ${pending.amount_cents / 100} checkout is saved. Continue it to avoid starting the same purchase twice.</p><button type="button" className={styles.button} onClick={() => void topUp(pending.amount_cents)} disabled={!canCheckout || busy || refreshing}>{busy ? 'Opening checkout…' : `Continue $${pending.amount_cents / 100} checkout`}</button></div>}
            <p className={styles.checkoutNote}><LockKeyhole size={14} aria-hidden="true" /><span>{busy ? 'Opening secure checkout…' : 'Secure checkout with Stripe.'} Credit is added after payment is confirmed.</span></p>
          </section>
      </div>
      {summary.auto_recharge && (
        <>
          <Section label="Auto-recharge" id="auto-recharge-heading" />
          <section className={styles.autoRecharge} aria-labelledby="auto-recharge-heading">
            <div className={styles.autoCardCol}>
              <h3>Saved card</h3>
              {summary.auto_recharge.payment_method ? (
                <>
                  <p className={styles.savedCardLine}>
                    <strong>{brandLabel(summary.auto_recharge.payment_method.brand)} •••• {summary.auto_recharge.payment_method.last4}</strong>
                    <span>Expires {String(summary.auto_recharge.payment_method.exp_month).padStart(2, '0')}/{summary.auto_recharge.payment_method.exp_year}</span>
                  </p>
                  <p className={styles.autoNote}>
                    Monthly auto-recharge spend: <strong>${(summary.auto_recharge.monthly_spent_cents / 100).toFixed(2)}</strong> / ${(summary.auto_recharge.monthly_cap_cents / 100).toFixed(2)} (UTC month).
                  </p>
                  <div className={styles.autoActions}>
                    <button type="button" className={styles.secondaryBtn} onClick={() => void setupCard()} disabled={!canCheckout || busy || refreshing}>Replace card</button>
                    <button type="button" className={styles.textButton} onClick={() => void removeCard()} disabled={!canCheckout || busy || refreshing}>Remove card</button>
                  </div>
                </>
              ) : (
                <>
                  <p className={styles.autoNote}>Save a card via Stripe so production traffic never stops when prepaid credit runs low. No subscription fee—you are only charged when available credit drops below your threshold.</p>
                  <button type="button" className={styles.button} onClick={() => void setupCard()} disabled={!canCheckout || busy || refreshing}>
                    {busy ? 'Opening card setup…' : 'Save a card'}
                  </button>
                </>
              )}
            </div>
            <div className={styles.autoSettingsCol}>
              {summary.auto_recharge.paused && (
                <p className={styles.autoAlert} role="alert">
                  <strong>Auto-recharge paused:</strong> {summary.auto_recharge.last_error || 'Update your card or save settings to resume.'}
                </p>
              )}
              <label className={styles.autoToggle}>
                <input
                  type="checkbox"
                  checked={autoEnabled}
                  onChange={e => setAutoEnabled(e.target.checked)}
                  disabled={!canCheckout || busy || refreshing || !summary.auto_recharge.payment_method}
                />
                <span>Enable automatic top-ups when balance runs low</span>
              </label>
              <div className={styles.autoFields}>
                <label>
                  <span>When credit drops below</span>
                  <select value={autoThreshold} onChange={e => setAutoThreshold(Number(e.target.value))} disabled={!canCheckout || busy || refreshing || !summary.auto_recharge.payment_method}>
                    {AUTO_RECHARGE_THRESHOLDS_CENTS.map(v => <option key={v} value={v}>${v / 100}</option>)}
                  </select>
                </label>
                <label>
                  <span>Add amount</span>
                  <select
                    value={autoAmount}
                    onChange={e => {
                      const next = Number(e.target.value);
                      setAutoAmount(next);
                      if (autoCap < next) setAutoCap(next);
                    }}
                    disabled={!canCheckout || busy || refreshing || !summary.auto_recharge.payment_method}
                  >
                    {TOPUP_AMOUNTS_CENTS.map(v => <option key={v} value={v}>${v / 100}</option>)}
                  </select>
                </label>
                <label>
                  <span>Monthly cap</span>
                  <select value={Math.max(autoCap, autoAmount)} onChange={e => setAutoCap(Number(e.target.value))} disabled={!canCheckout || busy || refreshing || !summary.auto_recharge.payment_method}>
                    {AUTO_RECHARGE_CAPS_CENTS.filter(v => v >= autoAmount).map(v => <option key={v} value={v}>${v / 100} / mo</option>)}
                  </select>
                </label>
              </div>
              <div className={styles.autoSaveRow}>
                <button type="button" className={styles.button} onClick={() => void saveAutoRechargeSettings()} disabled={!canCheckout || busy || refreshing || !summary.auto_recharge.payment_method}>
                  {busy ? 'Saving…' : 'Save auto-recharge settings'}
                </button>
                <span className={styles.autoMeta}>5-minute cooldown · auto-pauses on decline</span>
              </div>
            </div>
          </section>
        </>
      )}
      <PlanCard api={plan} />
      <Section label="Included training" id="allowance-heading" />
      <section className={styles.allowance} aria-labelledby="allowance-heading"><div><p><span className={styles.lamp} data-on={summary.free_training_runs > 0 || undefined} aria-hidden="true" />{summary.free_training_runs === 1 ? '1 standard run available' : `${summary.free_training_runs} standard runs available`}</p></div><p>Your first completed top-up includes one standard run without using your credit. Additional runs cost $0.20 per million training tokens, with a $2 minimum; the included run covers the first $2.</p></section>
      <Section label="History" />
      <div className={`${workspacePage.split} ${styles.histories}`}>
        <section className={styles.history} aria-labelledby="payments-heading"><h2 id="payments-heading">Payments & receipts</h2>
          {!summary.payments.length ? <p className={styles.emptyHistory}>No payments yet. Your completed top-ups and receipts will appear here.</p> : <ul className={styles.rows}>{summary.payments.map(payment => <li key={payment.id}><div><strong>${(payment.amount_cents / 100).toFixed(2)} {payment.source === 'auto_recharge' ? 'auto-recharge' : 'top-up'}</strong><time dateTime={payment.created_at}>{date(payment.created_at)}</time></div><span className={styles.paymentStatus}>{payment.status === 'paid' ? 'Paid' : payment.status === 'refunded' ? 'Refunded' : payment.status === 'expired' ? 'Expired' : 'Pending'}</span>{payment.receipt_url ? <a href={payment.receipt_url} target="_blank" rel="noopener noreferrer" aria-label="Receipt">Receipt<ArrowUpRight size={13} aria-hidden="true" /></a> : <span className={styles.noReceipt}>{payment.status === 'pending' ? 'Awaiting payment' : 'No receipt'}</span>}</li>)}</ul>}
        </section>
        <section className={styles.history} aria-labelledby="activity-heading"><h2 id="activity-heading">Credit activity</h2>
          {!summary.transactions.length ? <p className={styles.emptyHistory}>No credit activity yet. Top-ups, usage, training, and refunds will appear here.</p> : <ul className={`${styles.rows} ${styles.activity}`}>{summary.transactions.map(transaction => <li key={transaction.id}><div><strong>{labels[transaction.kind]}</strong><time dateTime={transaction.created_at}>{date(transaction.created_at)}</time></div><span className={styles.transactionAmount}>{formatCredit(transaction.amount_nanos)}</span></li>)}</ul>}
        </section>
      </div>
    </>}
  </>;
}
