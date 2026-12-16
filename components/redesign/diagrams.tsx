import s from './redesign.module.css';

interface GatewayDiagramProps {
  cutoff: string;
  handledPct: number;
  deferredPct: number;
  agreementText: string;
  isLive: boolean;
}

export function GatewaySchematic({
  cutoff,
  handledPct,
  deferredPct,
  agreementText,
  isLive,
}: GatewayDiagramProps) {
  return (
    <div className={s.diagramFrame}>
      <div className={s.diagramTop}>
        <span className={s.diagramLabel}>
          Live traffic split at cutoff <code>{cutoff}</code>
        </span>
        <span className={s.diagramMeta}>
          {isLive ? '500 unseen messages · 16 Nov live run' : '1,100 compared messages · calibration set'}
        </span>
      </div>

      {/* Part 1: Crisp HTML/CSS proportional split bar with exact cutoff needle */}
      <div
        className={s.splitWrap}
        role="img"
        aria-label={`At cutoff ${cutoff}, ${handledPct}% of requests are handled by Zils and ${deferredPct}% are passed to the provider.`}
      >
        <div className={s.splitBar}>
          <div className={s.splitZils} style={{ width: `${handledPct}%` }}>
            <span>Zils answered · {handledPct.toFixed(1)}%</span>
            <span className={s.splitSub}>{agreementText}</span>
          </div>
          <div className={s.splitProvider} style={{ width: `${deferredPct}%` }}>
            <span>Claude · {deferredPct.toFixed(1)}%</span>
          </div>
          <div className={s.cutoffNeedle} style={{ left: `${handledPct}%` }}>
            <span className={s.cutoffTag}>cutoff {cutoff}</span>
          </div>
        </div>
      </div>

      {/* Part 2: Architectural HTML/CSS routing flow (zero SVG text clipping) */}
      <div className={s.flowGrid} aria-label="Gateway routing flow">
        <div className={s.flowNode}>
          <strong>Incoming request</strong>
          <span>state + typed choices</span>
        </div>

        <div className={s.flowArrow} aria-hidden="true">
          <span className={s.arrowLine} />
        </div>

        <div className={`${s.flowNode} ${s.flowNodeMid}`}>
          <strong>Private Zils model</strong>
          <span>1 pass · scores every option</span>
          <span className={s.flowGate}>gate ≥ {cutoff}</span>
        </div>

        <div className={s.flowFork} aria-hidden="true">
          <div className={s.forkTop}>
            <span className={s.forkLabelZils}>sure ({handledPct.toFixed(0)}%)</span>
          </div>
          <div className={s.forkBottom}>
            <span className={s.forkLabelDefer}>unsure ({deferredPct.toFixed(0)}%)</span>
          </div>
        </div>

        <div className={s.flowOutcomes}>
          <div className={`${s.flowNode} ${s.flowNodeZils}`}>
            <strong>Zils answers directly</strong>
            <span>0.38s median · X-Zils-Answered: true</span>
          </div>
          <div className={s.checkBridge}>
            <span className={s.checkDash} aria-hidden="true" />
            <span>5% silent spot check · auto-stops on drift</span>
          </div>
          <div className={`${s.flowNode} ${s.flowNodeDefer}`}>
            <strong>Forwarded to your provider</strong>
            <span>1.37s median · Claude / OpenAI / Gemini</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export type PrimitiveGlyphId = 'Choice' | 'YesNo' | 'Score';

export function PrimitiveGlyph({ kind }: { kind: PrimitiveGlyphId }) {
  switch (kind) {
    case 'Choice':
      return (
        <svg viewBox="0 0 210 56" className={s.benchGlyph} aria-hidden="true">
          <rect x="0" y="6" width="144" height="9" fill="#4338ca" />
          <text x="152" y="14" fontFamily="var(--font-plex-mono), monospace" fontSize="10" fill="#4338ca" fontWeight="600">
            0.94
          </text>
          <rect x="0" y="23" width="42" height="9" fill="#d4d4d8" />
          <text x="50" y="31" fontFamily="var(--font-plex-mono), monospace" fontSize="10" fill="#71717a">
            0.04
          </text>
          <rect x="0" y="40" width="18" height="9" fill="#e4e4e7" />
          <text x="26" y="48" fontFamily="var(--font-plex-mono), monospace" fontSize="10" fill="#71717a">
            0.02
          </text>
        </svg>
      );
    case 'YesNo':
      return (
        <svg viewBox="0 0 210 56" className={s.benchGlyph} aria-hidden="true">
          <rect x="0" y="18" width="196" height="12" fill="#f5f5f3" stroke="#d4d4d8" strokeWidth="1" />
          <rect x="0" y="18" width="174" height="12" fill="#eef2ff" stroke="#4338ca" strokeWidth="1.4" />
          <line x1="174" y1="10" x2="174" y2="38" stroke="#0a0a0c" strokeWidth="2" />
          <text x="0" y="49" fontFamily="var(--font-plex-mono), monospace" fontSize="9.5" fill="#71717a">
            0.00 No
          </text>
          <text x="174" y="49" textAnchor="middle" fontFamily="var(--font-plex-mono), monospace" fontSize="9.5" fontWeight="600" fill="#4338ca">
            0.89 Yes
          </text>
        </svg>
      );
    case 'Score':
      return (
        <svg viewBox="0 0 210 56" className={s.benchGlyph} aria-hidden="true">
          <rect x="0" y="34" width="24" height="8" fill="#e4e4e7" />
          <rect x="30" y="30" width="24" height="12" fill="#e4e4e7" />
          <rect x="60" y="22" width="24" height="20" fill="#d4d4d8" />
          <rect x="90" y="6" width="24" height="36" fill="#4338ca" />
          <rect x="120" y="20" width="24" height="22" fill="#c7d2fe" />
          <text x="12" y="53" textAnchor="middle" fontFamily="var(--font-plex-mono), monospace" fontSize="9" fill="#71717a">1</text>
          <text x="42" y="53" textAnchor="middle" fontFamily="var(--font-plex-mono), monospace" fontSize="9" fill="#71717a">2</text>
          <text x="72" y="53" textAnchor="middle" fontFamily="var(--font-plex-mono), monospace" fontSize="9" fill="#71717a">3</text>
          <text x="102" y="53" textAnchor="middle" fontFamily="var(--font-plex-mono), monospace" fontSize="9" fontWeight="600" fill="#4338ca">4</text>
          <text x="132" y="53" textAnchor="middle" fontFamily="var(--font-plex-mono), monospace" fontSize="9" fill="#71717a">5</text>
          <text x="156" y="28" fontFamily="var(--font-plex-mono), monospace" fontSize="10" fontWeight="600" fill="#0a0a0c">
            μ 4.1
          </text>
        </svg>
      );
  }
}
