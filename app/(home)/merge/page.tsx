import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { RedesignShell } from '@/components/redesign/shell';
import { MergeTool } from '@/components/redesign/merge-tool';
import s from '@/components/redesign/redesign.module.css';

export const metadata: Metadata = {
  title: 'Zils Merge — Build a local decision soup',
  description:
    'Pick two to five compatible decision models that share a Qwen base, choose a merge method, and run the merge on your own machine.',
  alternates: { canonical: 'https://zils.ai/merge' },
};

export default function MergePage() {
  return (
    <RedesignShell current="merge">
      <section className={s.subHero}>
        <div>
          <h1>Make a soup on your own machine.</h1>
          <p className={s.subMeta}>Local weights only · Same Qwen base · Apache-2.0 licenses</p>
        </div>
        <p className={s.subHeroLead}>
          Pick two to five compatible decision models from the same family, choose how to average their bodies, and copy one command to run locally.
        </p>
      </section>

      <section aria-label="Local merge recipe builder" style={{ paddingBottom: 56 }}>
        <MergeTool />
      </section>

      <section className={s.sectionMajor}>
        <div className={s.sectionIntro}>
          <h2>Good to know before merging.</h2>
        </div>
        <div className={s.compareGrid}>
          <div className={s.compareCol}>
            <h3>Compatibility &amp; readout</h3>
            <ul>
              <li><strong>Same family only.</strong> Models built on different bases have different tensor shapes and cannot be averaged.</li>
              <li><strong>First model keeps the readout.</strong> Put <code>d3-mini</code> or <code>d3-lite</code> first to keep the z3 config, tokenizer, and answer layer intact.</li>
            </ul>
          </div>
          <div className={`${s.compareCol} ${s.compareColMuted}`}>
            <h3>Evaluation &amp; licensing</h3>
            <ul>
              <li><strong>Nothing is uploaded or scored.</strong> A merge can beat every ingredient or fall behind them; enter it in a pool to score it on the sealed exam.</li>
              <li><strong>Check every license.</strong> Every listed model is Apache-2.0; each license and <code>merge.json</code> recipe is saved into your output folder.</li>
            </ul>
          </div>
        </div>
        <div className={s.evaluateLinks}>
          <Link href="/miners" className={s.textLink}>
            Compete for a base seat in the miner pool <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </section>
    </RedesignShell>
  );
}
