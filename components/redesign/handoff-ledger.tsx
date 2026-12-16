'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { GatewaySchematic } from './diagrams';
import s from './redesign.module.css';

type CutoffKey = 'live99' | 'cmp98' | 'cmp95';
type FilterKey = 'all' | 'zils' | 'claude' | 'disagree';

interface CutoffSnapshot {
  key: CutoffKey;
  label: string;
  badge: string;
  cutoff: string;
  handledPct: number;
  agreementPct: string;
  isLive: boolean;
  scopeNote: string;
  handledLabel: string;
  handledDetail: string;
  providerMatch: string;
  providerDetail: string;
  thirdStat: string;
  thirdLabel: string;
  fourthStat: string;
  fourthLabel: string;
}

const CUTOFFS: CutoffSnapshot[] = [
  {
    key: 'live99',
    label: '99% promise',
    badge: 'Live run · 500 unseen',
    cutoff: '0.98',
    handledPct: 51.0,
    agreementPct: '253/255 agreed',
    isLive: true,
    scopeNote:
      'Live answering run (16 Nov 2026) on 500 unseen Banking77 messages after calibrating the 0.98 cutoff. Zils answered 255 itself and passed 245 to Claude Haiku 5.5.',
    handledLabel: '255 / 500',
    handledDetail: '51.0% answered by Zils',
    providerMatch: '253 / 255',
    providerDetail: '99.2% matched Claude Haiku 5.5',
    thirdStat: '245 / 255',
    thirdLabel: '96.1% matched dataset label',
    fourthStat: '0.38s vs 1.37s',
    fourthLabel: 'Median latency (owner Mac)',
  },
  {
    key: 'cmp98',
    label: '98% promise',
    badge: 'Comparison set · 1,100',
    cutoff: '0.96',
    handledPct: 63.4,
    agreementPct: '693/697 agreed',
    isLive: false,
    scopeNote:
      'Calibration comparison counts (16 Nov 2026) on 1,100 compared Banking77 messages used to pick cutoffs—not a separate live answering run.',
    handledLabel: '697 / 1,100',
    handledDetail: '63.4% at or above 0.96 cutoff',
    providerMatch: '693 / 697',
    providerDetail: '99.4% agreed on comparison set',
    thirdStat: '403 / 1,100',
    thirdLabel: '36.6% stayed with provider',
    fourthStat: '5% live checks',
    fourthLabel: 'Ongoing sample sent to provider',
  },
  {
    key: 'cmp95',
    label: '95% promise',
    badge: 'Comparison set · 1,100',
    cutoff: '0.93',
    handledPct: 70.0,
    agreementPct: '757/770 agreed',
    isLive: false,
    scopeNote:
      'Calibration comparison counts (16 Nov 2026) on the same 1,100 compared Banking77 messages at a lower threshold—not a separate live answering run.',
    handledLabel: '770 / 1,100',
    handledDetail: '70.0% at or above 0.93 cutoff',
    providerMatch: '757 / 770',
    providerDetail: '98.3% agreed on comparison set',
    thirdStat: '330 / 1,100',
    thirdLabel: '30.0% stayed with provider',
    fourthStat: 'Auto-stops',
    fourthLabel: 'Halts if checks exceed 2× error share',
  },
];

interface LedgerRow {
  id: string;
  message: string;
  returnedLabel: string;
  route: 'zils' | 'claude';
  latency: string;
  auditStatus: 'agreed' | 'disagreed-zils-true' | 'both-missed-dataset' | 'deferred';
  auditSummary: string;
  claudeLabel: string;
  datasetLabel: string;
  detailNote: string;
}

// Verified verbatim rows from tmp/relay-deploy/claude/{answers-answer,answers-direct}.jsonl
// and skills/.private/gateway-copy-test-20261113/teacher.jsonl (16 Nov 2026 live 500-message run).
const VERIFIED_ROWS: LedgerRow[] = [
  {
    id: '642913bf',
    message: 'Where can I use my card?',
    returnedLabel: 'card_acceptance',
    route: 'zils',
    latency: '0.38 s',
    auditStatus: 'disagreed-zils-true',
    auditSummary: 'Differed from Claude · matched dataset',
    claudeLabel: 'supported_cards_and_currencies',
    datasetLabel: 'card_acceptance',
    detailNote:
      'One of only 2 disagreements among all 255 Zils-answered messages in the live run. Separate Claude replay picked supported_cards_and_currencies; Zils matched PolyAI’s dataset label.',
  },
  {
    id: '6e4eb00c',
    message: 'I am only 17. Can I make an account?',
    returnedLabel: 'age_limit',
    route: 'zils',
    latency: '0.40 s',
    auditStatus: 'agreed',
    auditSummary: 'Matched Claude & dataset',
    claudeLabel: 'age_limit',
    datasetLabel: 'age_limit',
    detailNote:
      'Met the 0.98 confidence cutoff. Returned directly by the private Zils adapter with X-Zils-Answered header and confirmed identical on direct Claude replay.',
  },
  {
    id: '1cf7f65a',
    message: 'I believe my credit card was stolen.',
    returnedLabel: 'lost_or_stolen_card',
    route: 'zils',
    latency: '0.42 s',
    auditStatus: 'disagreed-zils-true',
    auditSummary: 'Differed from Claude · matched dataset',
    claudeLabel: 'compromised_card',
    datasetLabel: 'lost_or_stolen_card',
    detailNote:
      'The second of the 2 disagreements with Claude across 255 handled calls. Claude chose compromised_card while Zils matched the Banking77 label lost_or_stolen_card.',
  },
  {
    id: '6b8a2f10',
    message: 'When will my transfer be available in my account.',
    returnedLabel: 'transfer_timing',
    route: 'zils',
    latency: '0.39 s',
    auditStatus: 'both-missed-dataset',
    auditSummary: 'Matched Claude · differed from dataset',
    claudeLabel: 'transfer_timing',
    datasetLabel: 'balance_not_updated_after_bank_transfer',
    detailNote:
      'Shows why provider agreement and ground-truth accuracy are reported separately: Zils and Claude agreed on transfer_timing, while the dataset label was balance_not_updated_after_bank_transfer.',
  },
  {
    id: 'cancel-xfer',
    message: 'Can I cancel a transfer if is already processed?',
    returnedLabel: 'cancel_transfer',
    route: 'claude',
    latency: '1.77 s',
    auditStatus: 'deferred',
    auditSummary: 'Below 0.98 cutoff · answered by Claude',
    claudeLabel: 'cancel_transfer',
    datasetLabel: 'cancel_transfer',
    detailNote:
      'Adapter confidence fell below the 0.98 threshold, so the gateway forwarded the request to Claude Haiku 5.5 untouched.',
  },
  {
    id: '104868a5',
    message: "I received my new card, but I don't see it in the app anywhere. What do I do?",
    returnedLabel: 'card_arrival',
    route: 'claude',
    latency: '1.62 s',
    auditStatus: 'deferred',
    auditSummary: 'Below 0.98 cutoff · answered by Claude',
    claudeLabel: 'card_arrival',
    datasetLabel: 'card_linking',
    detailNote:
      'Deferred automatically because Zils was uncertain. The provider answered card_arrival (dataset label: card_linking).',
  },
];

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'All 6' },
  { key: 'zils', label: 'Zils answered' },
  { key: 'claude', label: 'Passed to Claude' },
  { key: 'disagree', label: 'Disagreements' },
];

export function HandoffLedger() {
  const [cutoffKey, setCutoffKey] = useState<CutoffKey>('live99');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [openRow, setOpenRow] = useState<string>('642913bf');

  const snapshot = CUTOFFS.find((c) => c.key === cutoffKey)!;

  const rows = VERIFIED_ROWS.filter((row) => {
    if (filter === 'zils') return row.route === 'zils';
    if (filter === 'claude') return row.route === 'claude';
    if (filter === 'disagree') {
      return row.auditStatus === 'disagreed-zils-true' || row.auditStatus === 'both-missed-dataset';
    }
    return true;
  });

  return (
    <div className={s.ledgerWrap}>
      <div className={s.ledgerHead}>
        <div>
          <h2 id="ledger-heading">Real requests. Real cutoffs. Real disagreements.</h2>
          <p className={s.ledgerSub}>
            Every figure below comes from our recorded 16 Nov 2026 Banking77 learning-gateway test (77 intents, private Zils adapter vs. Claude Haiku 5.5).
          </p>
        </div>
        <div className={s.cutoffControls} role="tablist" aria-label="Confidence promise">
          {CUTOFFS.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={cutoffKey === item.key}
              className={cutoffKey === item.key ? `${s.cutoffBtn} ${s.cutoffBtnActive}` : s.cutoffBtn}
              onClick={() => setCutoffKey(item.key)}
            >
              <span className={s.cutoffName}>{item.label}</span>
              <span className={s.cutoffMeta}>
                cutoff {item.cutoff} · {item.badge}
              </span>
            </button>
          ))}
        </div>
      </div>

      <p className={s.scopeBanner}>{snapshot.scopeNote}</p>

      <GatewaySchematic
        cutoff={snapshot.cutoff}
        handledPct={snapshot.handledPct}
        deferredPct={Number((100 - snapshot.handledPct).toFixed(1))}
        agreementText={snapshot.agreementPct}
        isLive={snapshot.isLive}
      />

      <div className={s.statStrip}>
        <div className={s.statCell}>
          <span className={s.statValue}>{snapshot.handledLabel}</span>
          <span className={s.statLabel}>{snapshot.handledDetail}</span>
        </div>
        <div className={s.statCell}>
          <span className={s.statValue}>{snapshot.providerMatch}</span>
          <span className={s.statLabel}>{snapshot.providerDetail}</span>
        </div>
        <div className={s.statCell}>
          <span className={s.statValue}>{snapshot.thirdStat}</span>
          <span className={s.statLabel}>{snapshot.thirdLabel}</span>
        </div>
        <div className={s.statCell}>
          <span className={s.statValue}>{snapshot.fourthStat}</span>
          <span className={s.statLabel}>{snapshot.fourthLabel}</span>
        </div>
      </div>

      <div className={s.tableToolbar}>
        <span className={s.tableCaption}>
          Sample records from the 500-message live answering run (0.98 cutoff)
        </span>
        <div className={s.filterBar} role="group" aria-label="Filter sample records">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              className={filter === f.key ? `${s.filterBtn} ${s.filterBtnActive}` : s.filterBtn}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className={s.ledgerTable} role="region" aria-label="Recorded Banking77 decisions">
        <div className={s.ledgerCols} aria-hidden="true">
          <span>Incoming message</span>
          <span>Returned label</span>
          <span>Routing &amp; time</span>
          <span>Audit check</span>
        </div>
        {rows.map((row) => {
          const isOpen = openRow === row.id;
          return (
            <div key={row.id} className={s.ledgerItem}>
              <button
                type="button"
                className={s.ledgerRowBtn}
                aria-expanded={isOpen}
                onClick={() => setOpenRow(isOpen ? '' : row.id)}
              >
                <span className={s.msgCell}>“{row.message}”</span>
                <span className={s.labelCell}>
                  <code>{row.returnedLabel}</code>
                </span>
                <span className={s.routeCell}>
                  <span className={row.route === 'zils' ? s.badgeZils : s.badgeDefer}>
                    {row.route === 'zils' ? 'Zils answered' : 'Passed to Claude'}
                  </span>
                  <span className={s.latencyText}>{row.latency}</span>
                </span>
                <span className={s.auditCell}>
                  <span
                    className={
                      row.auditStatus === 'disagreed-zils-true' || row.auditStatus === 'both-missed-dataset'
                        ? s.auditFlag
                        : s.auditOk
                    }
                  >
                    {row.auditSummary}
                  </span>
                  <ChevronDown
                    size={15}
                    aria-hidden="true"
                    className={isOpen ? `${s.chev} ${s.chevOpen}` : s.chev}
                  />
                </span>
              </button>
              {isOpen && (
                <div className={s.ledgerDetail}>
                  <dl className={s.detailGrid}>
                    <div>
                      <dt>Returned to caller</dt>
                      <dd><code>{row.returnedLabel}</code></dd>
                    </div>
                    <div>
                      <dt>Direct Claude Haiku 5.5 replay</dt>
                      <dd><code>{row.claudeLabel}</code></dd>
                    </div>
                    <div>
                      <dt>PolyAI Banking77 label</dt>
                      <dd><code>{row.datasetLabel}</code></dd>
                    </div>
                  </dl>
                  <p className={s.detailNote}>{row.detailNote}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <details className={s.methodDetails}>
        <summary>
          <span>Methodology, limits, and how the 5% check guardrail works</span>
          <ChevronDown size={16} aria-hidden="true" />
        </summary>
        <div className={s.methodBody}>
          <p>
            Public dataset: <a href="https://huggingface.co/datasets/PolyAI/banking77">PolyAI Banking77</a> (CC BY 4.0), 77 customer-support intents. The 500 live-run messages were excluded from training and calibration.
          </p>
          <p>
            During live answering, Zils sends 5% of high-confidence calls to your upstream provider as silent spot checks (10 of 10 agreed during this run). If a question records 5 or more differing checks in its last 400 checks and exceeds twice the allowed disagreement rate, the gateway stops answering automatically and returns traffic to your provider.
          </p>
          <p>
            One 500-message test cannot establish a universal SLA or production savings guarantee; 253 of 255 fits a true agreement rate from roughly 97% to 99.9%. Agreement with a provider and accuracy against ground-truth labels measure different things.
          </p>
        </div>
      </details>
    </div>
  );
}
