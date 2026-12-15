import { ArrowLeft } from 'lucide-react';
import { BenchmarkFrame } from '../frame';
import { StressTest } from './stress-test';
import s from '../benchmark.module.css';
import styles from './stress.module.css';

export const metadata = {
  title: 'Stress test · Structured Decision Index',
  description: 'Compare the same decisions with typos, distracting details and longer inputs.',
};

export default function StressPage() {
  return (
    <BenchmarkFrame download="/decision-stress.json">
      <section className={styles.intro}>
        <a href="/benchmark"><ArrowLeft size={16} /> Structured Decision Index</a>
        <h1>Stress test</h1>
        <p>Keep the answer fixed. Change the input and see which decisions break.</p>
      </section>
      <StressTest />
      <section className={s.methods} id="methods">
        <h2>Methodology</h2>
        <div>
          <p>Each step builds on the last. We scored the same cases at all four levels. The chart shows measured scores at each step. The lines connect those measurements. Change is in percentage points from the original.</p>
          <p>Lost counts cases that were correct on the original and wrong at the selected step. Recovered counts the reverse. A span case passes only if the entire set of labels and boundaries matches.</p>
          <details><summary>Banking77 · local classifiers</summary>
            <p>Two logistic regressions used the same 3,000 training messages and all 1,500 test messages. Both used C = 1,000. One used words and word pairs, the other used groups of three to five characters within word boundaries. The word model reproduced all archived baseline decisions.</p>
            <p>Accuracy counts correct intents. Macro F1 weights all 77 intents equally. The closed ticket comes from another test case. Its intent differs from the current request. Neither classifier was trained to separate tickets. The strongest stress level repeats boilerplate deliberately.</p>
          </details>
          <details><summary>Spans · synthetic cases</summary>
            <p>Each task uses 32 cases with answers and eight without. We preserved the answer text and shifted its offsets when adding context. Exact span F1 requires both boundaries and the right label. Character F1 compares labeled non-whitespace characters. Both pool counts across cases.</p>
            <p>False answers count empty cases where the model returned any span. For contact details, inventory codes formatted like phone numbers are distractors under this labeling rule. Their interpretation can be ambiguous.</p>
            <p>We reused the original local outputs and ran the same Vela3-fast and GLiNER2-base v1 configurations on the variants. GLiNER2 runs only on the two entity tasks. These templates measure specific failure modes and do not estimate real traffic.</p>
          </details>
        </div>
      </section>
    </BenchmarkFrame>
  );
}
