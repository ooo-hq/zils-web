import type { Metadata } from 'next';
import { ArrowLeft } from 'lucide-react';
import { BenchmarkFrame } from '../frame';
import { SupersessionLab } from './supersession-lab';
import s from './supersession.module.css';

export const metadata: Metadata = {
  title: 'Supersession playground · Structured Decision Index',
  description: 'Explore non-destructive fact updates, temporary and conditional overrides, and safe withdrawals compiled into Zils System One choices.',
};

export default function SupersessionPage() {
  return (
    <BenchmarkFrame download="/supersession-examples.json">
      <div className={s.wrap}>
        <a className={s.back} href="/benchmark"><ArrowLeft size={16} /> Structured Decision Index</a>
        <div className={s.head}>
          <div>
            <h1>Supersession playground</h1>
            <p>
              Decide which prior record(s) a new update replaces, temporarily or conditionally overrides, or withdraws —
              without hard-deleting history or clobbering neighboring attributes.
            </p>
          </div>
          <a className={s.back} href="/benchmark/comparison#supersession">See WikiFactDiff benchmark →</a>
        </div>
        <SupersessionLab />
        <section id="methods" className={s.sdk}>
          <h2>How it works</h2>
          <p className={s.detail}>
            Supersession compiles into ordinary Zils System One choice questions with no text generation: (1) an optional
            eligibility gate separating ongoing rules, scoped overrides, withdrawals, and non-binding remarks; (2) per-record
            target matching across r1..rK so duplicate records are caught together; (3) an isolated pairwise same-attribute
            check rejecting same-object collisions (e.g., color vs. material); and (4) action and 3-way scope classification
            (permanent, temporary, conditional). Saved examples above are verbatim local d3-mini Q4_K_M replays; signed-in
            users can edit any field and run live against hosted Zils.
          </p>
        </section>
      </div>
    </BenchmarkFrame>
  );
}
