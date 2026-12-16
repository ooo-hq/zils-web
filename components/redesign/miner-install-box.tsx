'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import s from './redesign.module.css';

const INSTALL_CMD = 'curl -fsSL https://zils.ai/install.sh | sh';

export function MinerInstallBox() {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(INSTALL_CMD);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div style={{ marginTop: 16 }}>
      <div className={s.copyRow}>
        <code className={s.copyCmd} aria-label="Miner install command">
          {INSTALL_CMD}
        </code>
        <button type="button" className={s.copyBtn} onClick={handleCopy} aria-label="Copy install command">
          {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <p className={s.specimenHint}>
        Then run <code>zils-miner setup</code> to configure your hotkey and commit a body to any active z3 pool.
      </p>
    </div>
  );
}
