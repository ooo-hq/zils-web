import type { Metadata } from 'next';
import { BenchmarkFrame } from './frame';
import { Results } from './results';
import s from './benchmark.module.css';

export const metadata: Metadata = {
  title: 'Structured Decision Index · Zils',
  description: 'Compare model accuracy, probability quality and localization across structured decision tasks.',
  alternates: { canonical: 'https://benchmark.zils.ai' },
};

function Surface() {
  const faces = [];
  for (let i = 0; i < 16; i++) {
    for (let j = 0; j < 12; j++) {
      const peak = Math.exp(-((i - 10) ** 2 / 11 + (j - 4) ** 2 / 10));
      const ridge = Math.exp(-((i - 3) ** 2 / 9 + (j - 8) ** 2 / 7));
      const h = 4 + Math.round(peak * 12 + ridge * 6) * 8;
      const color = h > 62 ? '#ff9564' : h > 32 ? '#b5a0fc' : '#8481ec';
      faces.push(
        <g key={i * 12 + j} transform={`translate(${151 + (i-j)*13} ${96 + (i+j)*5.4 - h})`} fill={color}>
          <path d={`M-12 0 0 5v${h}l-12 -5Z`} fillOpacity=".6" />
          <path d={`M12 0 0 5v${h}l12 -5Z`} fillOpacity=".34" />
          <path d="M-12 0 0 -5 12 0 0 5Z"/>
        </g>
      );
    }
  }
  return <svg className={s.surface} viewBox="0 0 360 252" aria-hidden="true">{faces}</svg>;
}

export default function BenchmarkPage() {
  return (
    <BenchmarkFrame download="/structured-decisions.json">
      <section className={s.hero}>
        <div>
          <h1>Structured Decision Index</h1>
          <p>How well do models choose, locate and connect information? <br />Compare results on the same task, one dataset at a time.</p>
        </div>
        <Surface />
      </section>
      <Results />
      <section className={s.methods} id="methods">
        <h2>Methodology</h2>
        <div>
          <p>Each table compares runs on one dataset. Results come from separate Zils studies with different model configurations. No overall score combines these tasks.</p>
          <details><summary>Choice · comparing classifiers</summary>
            <p>Accuracy counts correct choices, using the most probable option when a model returns only probabilities. Macro F1 averages the F1 score of each class equally. Brier loss sums squared probability errors over the options, then averages over cases. A lower loss is better. Use the column headings to change the sort order. Rankings use the displayed precision and ties share a rank.</p>
            <p>The December 2026 study covers six public tasks. It excludes one private task and the smaller training budgets. Adapters, encoders and logistic regression used task labels. The base used no examples and Opus received 20. Results average runs over the same test cases, without counting repeated seeds as new cases. A higher point estimate alone does not establish a statistically reliable difference.</p>
            <p>The shared Banking77 table adds GPT-6.1 Sol from a separate zero-shot run. It includes only messages with identical text and matching labels in both test sets. The 500-case ABCD table uses a separate October study. We normalized rounded probabilities for Brier loss and kept the choices Jev returned for accuracy.</p>
          </details>
          <details><summary>Span · locating text</summary><p>Exact F1 requires the right label and both character offsets. Character F1 compares labeled non-whitespace characters. Both pool counts across cases before computing F1. We used the first Vela3-mini run from October and ran Vela3-fast and GLiNER2-base v1 in December on the same text. GLiNER2 used 384-word chunks with a 64-word overlap and a 0.5 threshold. On contact details, Vela3-mini omitted the opening parenthesis from every predicted phone span.</p></details>
          <details><summary>Box · locating objects</summary><p>Intersection over union measures shared box area divided by combined area. Mean IoU weights each image containing a target equally. Hits count boxes reaching 0.5 IoU. VisA and synthetic shapes use separate test sets. The everyday object photos were reviewed during development and include repeated scenes.</p></details>
          <details><summary>Keep · selecting tool output</summary>
            <p>The trace replay uses successful Terminal-Bench 2 runs. We looked for new identifiers that appeared in a Bash result and the next command. From 55 eligible transitions we selected one per task by hash. Selectors saw the task, command and result. We withheld the next command.</p>
            <p>Methods rank the same verbatim blocks, retaining up to a quarter of each result under the Vela3 tokenizer. All retained counts cases with every reused identifier. IDs kept counts individual identifiers once per case. Seeing a word again does not prove it was needed.</p>
            <p>The separate repair pilot uses four small Python libraries with four defects each, one defect at a time. Local d3-mini Q4 selected a replacement from four fixed options. We ran the tests for every choice. Full and absent logs serve as controls. Input tokens count d3-mini usage across the 16 decisions, excluding MiniLM and rule processing. This pilot does not measure real agent cost or completion.</p>
          </details>
          <details><summary>Match · recovering MCP arguments</summary>
            <p>We masked values and replayed ID arguments for issue tracking and training status. Each candidate came from one of the five most recent completed responses from the same service among the supported tools. The selector saw the operation, field names, entity types, ID formats, positions and recency. It had no user message or result text.</p>
            <p>We excluded 63 arguments with fewer than two candidate IDs and 65 with more than twelve. One session contributed 72 of the remaining 178 arguments. Seventeen groups of identical inputs had different recorded answers. The replay measures agreement with past calls. It cannot establish the user’s intent or whether another action is safe.</p>
          </details>
          <details><summary>Match · assigning fields</summary><p>Each field gets scores over columns plus an unmatched option. A decoder maximizes the product of selected probabilities while using each real column at most once. Exact assignment requires every field in a case to be correct, including missing fields.</p></details>
          <details><summary>Supersession · replacing prior facts</summary>
            <p>The WikiFactDiff benchmark selects 100 real Wikidata replacements across 46 relations with unique subjects. Each intact case offers five atomic 1-sentence records: one paraphrased obsolete fact, two different attributes of the same entity, and two neighboring entities sharing the same relation. The paired absent-target test removes the obsolete fact, leaving only the four distractors; False links counts absent cases where any distractor is linked.</p>
            <p>The trained Zils adapter used 690 strictly entity-disjoint pairs (115 subjects, 14 relations; 39 of the 100 holdout items test unseen relations). Claude Opus 5.5 and Haiku 5.5 received 12 balanced labeled examples from the same training split and structured JSON/tool outputs. MiniLM and Word Dice thresholds are matched to the adapter’s false-link budget.</p>
            <p>The blind memory pilot evaluates 15 unseen 16-turn synthetic conversations (150 stored-field checkpoints, 105 ignore statements). For raw multi-topic chat turns without atomic extraction, a separate LoRA trained on 900 synthetic chat pairs reached 42/68 exact on LongMemEval (matching Opus 5.5 with 14 vs. 20 false links) and 385/500 exact on unseen Schema-Guided Dialogue corrections (vs. Opus 397/500, 32 vs. 56 false links, ~120× lower estimated inference spend).</p>
            <p>The LongMemEval-S frontier-reader ablation (54 current-fact 47-session tasks, gpt-6.3-astra) tests read-time pruning vs. fast hybrid search (E5+BM25) and full user history. Read-time pruning did not beat 2.9 ms hybrid RAG in front of a frontier reader (48 vs. 51/54) and hard deletion broke two incremental updates, confirming Supersession belongs at write time with non-destructive lineage links.</p>
          </details>
        </div>
      </section>
    </BenchmarkFrame>
  );
}
