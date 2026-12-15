import { ArrowLeft } from 'lucide-react';
import data from '@/public/paired-decisions.json';
import { BenchmarkFrame } from '../frame';
import s from './comparison.module.css';

export const metadata = {
  title: 'Paired comparisons · Structured Decision Index',
  description: 'Compare decision accuracy, coverage, timing and inference costs on matched cases.',
};

const pct = (a: number, n = 1) => (100 * a / n).toFixed(1) + '%';
const number = (n: number) => n.toLocaleString('en-US');
const ms = (n: number) => n < 1 ? '<1' : number(Math.round(n));
const levels = ['Original', 'Typos', 'Distractors', 'Long text'];
const { choice, stress, span, box, match, supersession } = data;

function Table({ title, columns, rows }: {
  title: string;
  columns: string[];
  rows: (string | number)[][];
}) {
  return (
    <table className={s.table}>
      <caption>{title}</caption>
      <thead><tr>{columns.map(c => <th scope="col" key={c}>{c}</th>)}</tr></thead>
      <tbody>{rows.map(([name, ...values]) => (
        <tr key={name}>
          <th scope="row">{name}</th>
          {values.map((v, i) => <td key={columns[i+1]} data-metric={columns[i+1]}>{v}</td>)}
        </tr>
      ))}</tbody>
    </table>
  );
}

export default function Comparison() {
  const route = choice.fallback;
  return (
    <BenchmarkFrame download="/paired-decisions.json">
      <article className={s.report}>
        <a href="/benchmark"><ArrowLeft size={16} /> Structured Decision Index</a>
        <h1>Paired comparisons</h1>
        <p>Which decisions can a model handle reliably? Each table uses the same cases for every row. Training, answer formats and hardware vary.</p>
        <nav>{['Choice', 'Span', 'Box', 'Match', 'Supersession'].map(label => <a key={label} href={'#'+label.toLowerCase()}>{label}</a>)}</nav>

        <section id="choice">
          <h2>Choice <span>Banking77 · {number(choice.cases)} messages</span></h2>
          <p>Zils trained on dataset labels made the most correct decisions. The same model family trained on GPT answers finished behind MiniLM trained on dataset labels.</p>
          <Table title="Full test split · November 2026 predictions and December MiniLM replay"
            columns={['Model and supervision', 'Correct', 'Accuracy', 'Est. $ / 1,000 correct']}
            rows={choice.rows.map(r => [r.name, number(r.correct), pct(r.correct, choice.cases), r.usdPer1000Correct == null ? 'Unpriced' : '$'+r.usdPer1000Correct.toFixed(4)])} />
          <p className={s.note}>“Labels” means dataset labels. “GPT labels” means GPT-6.1 Sol supplied the training answers. All test scores use the dataset labels. Inference prices are a historical scenario. Training, local hardware, review and error costs are excluded.</p>
          <Table title="How much could run automatically?"
            columns={['Trained on dataset labels', 'Accepted', 'Coverage', 'Errors', 'Accepted accuracy']}
            rows={choice.automatic.map(r => [r.name, number(r.accepted), pct(r.accepted,choice.cases), r.errors, pct(r.accepted-r.errors,r.accepted)])} />
          <p>Both models missed the 99% target on accepted test messages. Each threshold was set on 600 separate calibration messages. The remaining test messages would need another decision.</p>
          <p><strong>GPT fallback reduced accuracy.</strong> On the {route.deferred} messages below the Zils cutoff, GPT corrected {route.corrected} mistakes and changed {route.spoiled} correct answers to wrong ones. The combined result was {pct(route.correct,choice.cases)} at an estimated ${route.usdPer1000Correct.toFixed(4)} per 1,000 correct decisions.</p>
          <Table title="Does the result hold across tasks?"
            columns={['December study', 'Cases', 'Zils d3-mini', 'Opus 5.5', '95% interval for difference']}
            rows={data.study.map(r => [r.name, number(r.cases), r.zils.toFixed(4), r.opus.toFixed(4), r.low.toFixed(4)+' to '+r.high.toFixed(4)])} />
          <p>This separate study scored probability quality with Brier loss. Lower is better. Zils had lower loss on Banking77 and Civil Comments. Opus had lower loss on ABCD, flight delay and prompt injection. SMS spam was inconclusive.</p>
          <p className={s.note}>The intervals show Zils minus Opus. We reproduced the full training budget results for the six public tasks, excluding the private task and smaller budgets. The December Banking77 sample overlaps the November split.</p>
          <Table title="Separate stress sample · one message per intent"
            columns={['Accuracy', ...levels]}
            rows={stress.rows.map(r => [r.name, ...r.levels.map(l => pct(l.correct,stress.cases))])} />
          <p>Local d3-mini went from 70 correct to 66 as the input grew noisier. With the closed ticket and repeated receipt present, word TF-IDF got eight right and character TF-IDF got one. The classifiers had no training on separating tickets.</p>
          <p className={s.note}>Same {stress.cases} messages per level, selected by case ID from the December 1,500-case split. The local quantized d3-mini is a separate model from the hosted Zils adapters above. See the <a href="/benchmark/stress">stress protocol</a>.</p>
        </section>

        <section id="span">
          <h2>Span <span>Timetable evidence · {span.cases} synthetic cases</span></h2>
          <p>Return the sentence answering a ferry question, or nothing. A case passes only when the entire set of labeled spans is correct. Returning an extra sentence fails the case.</p>
          <Table title="Whole cases correct · same 40 questions per level"
            columns={['Method', ...levels]}
            rows={span.rows.map(r => [r.name, ...r.levels.map(l => l.exact)])} />
          <Table title="Long text · 100 extra log entries"
            columns={['Method', 'Span F1', 'False answers', 'p50 ms', 'p95 ms']}
            rows={span.rows.map(r => {
              const l=r.levels[3];
              return [r.name, pct(l.f1), l.falseAnswers+' / '+span.empty, ms(l.p50), ms(l.p95)];
            })} />
          <p>Word overlap and MiniLM both got every case right at all four levels. These templates expose extraction errors but do little to distinguish models that can select a complete line.</p>
          <p className={s.note}>Vela3-fast can return several spans. The other methods get complete lines as candidates and can select at most one. This gives them a structural advantage on single-sentence answers. False answers count empty cases with a prediction.</p>
        </section>

        <section id="box">
          <h2>Box <span>Object localization · October 2026</span></h2>
          <p>The trained adapter located more defects than Jev. Its four edge predictions took substantially longer in the recorded setup. On synthetic shapes, just one hit separated the two.</p>
          {box.map(group => (
            <Table key={group.name} title={group.name+' · '+group.cases+' target-present images'}
              columns={['Model', 'Hits ≥ 0.5', 'Mean IoU', 'p50 ms', 'p95 ms']}
              rows={group.rows.map(r => [r.name,r.hits,r.meanIoU.toFixed(3),ms(r.p50),ms(r.p95)])} />
          ))}
          <p className={s.note}>The October study timed d3-mini on a shared RTX 4090. Jev timings cover one hosted request. VisA excludes thin boxes and multiple defects. The adapter used separate training images from both tasks. Jev was zero-shot.</p>
        </section>

        <section id="match">
          <h2>Match <span>Column mapping · {match.cases} synthetic cases</span></h2>
          <p>Map three fields to source columns. Each schema appears once complete and once with a source column replaced by a distractor. A missing field must remain unassigned.</p>
          <Table title="Correct mappings by input type"
            columns={['Method', 'Complete', 'Missing one', 'Fields', 'p50 ms', 'p95 ms']}
            rows={match.rows.map(r => [r.name,r.complete+' / 12',r.incomplete+' / 12',r.correct+' / '+match.fields,ms(r.p50),ms(r.p95)])} />
          <p>Local d3-mini mapped 20 of 24 schemas exactly, compared with 10 for MiniLM. Both used the same one-to-one rule. The templates were written for this pilot, and two controls were added after inspecting the initial d3-mini outputs.</p>
          <p>The assignment rule changed none of the independent d3-mini choices. These examples show no gain from enforcing unique columns. Both rows reuse the same call and timing.</p>
        </section>

        <section id="supersession">
          <h2>Supersession <span>WikiFactDiff · {supersession.cases} real updates across {supersession.relations} relations</span></h2>
          <p>Identify which prior atomic record a new fact replaces among five candidates (one paraphrased old fact, two different attributes of the same entity, and two different entities with the same relation), and reject all four distractors when the old fact is absent. <a href="/benchmark/supersession">Try the interactive Supersession playground →</a></p>
          <Table title="Intact (100 cases) vs. absent-target stress test (100 cases)"
            columns={['Model and setup', 'Exact replace', 'Exact target', 'Absent false replace', 'Est. $ / 1,000 decisions']}
            rows={supersession.rows.map(r => [
              r.name,
              r.exactReplace == null ? '—' : r.exactReplace + ' / 100',
              r.exactTarget + ' / 100',
              r.absentFalseReplace == null ? r.absentFalseLinks + ' links' : r.absentFalseReplace + ' / 100',
              r.usdPer1000Cached == null
                ? 'Unpriced'
                : r.usdPer1000Cached === r.usdPer1000Uncached
                  ? '$' + r.usdPer1000Cached.toFixed(3)
                  : '$' + r.usdPer1000Cached.toFixed(2) + ' cached · $' + r.usdPer1000Uncached.toFixed(2),
            ])} />
          <p>Even zero-shot hosted Zils ({supersession.rows[2].exactReplace}/100 exact replace) beat 12-shot Haiku 5.5 ({supersession.rows[3].exactReplace}/100). A ${supersession.trainingCostUSD.toFixed(2)} LoRA trained on {supersession.trainingPairs} strictly entity-disjoint pairs reached {supersession.rows[1].exactReplace}/100 with {supersession.rows[1].absentFalseReplace}/100 false overwrites — within two cases of 12-shot Opus 5.5 ({supersession.rows[0].exactReplace}/100, {supersession.rows[0].absentFalseReplace}/100 false overwrites) at ~29× lower cached cost (~107× uncached).</p>
          <Table title={`Generalization · ${supersession.seenCases} seen vs. ${supersession.unseenCases} completely unseen Wikidata relations`}
            columns={['Model', `Seen (${supersession.seenCases}) replace`, `Unseen (${supersession.unseenCases}) replace`, 'Unseen false replace']}
            rows={supersession.rows.filter(r => r.seenReplace != null).map(r => [
              r.name,
              r.seenReplace + ' / ' + supersession.seenCases + ' (' + pct(r.seenReplace!, supersession.seenCases) + ')',
              r.unseenReplace + ' / ' + supersession.unseenCases + ' (' + pct(r.unseenReplace!, supersession.unseenCases) + ')',
              r.unseenFalseReplace + ' / ' + supersession.unseenCases,
            ])} />
          <p className={s.note}>Estimated inference spend per 1,000 five-record decisions uses $0.06/M billable Zils tokens (excluding the one-time $2.01 training fee), $4/$5/$0.20/$20 per 1M for Opus 5.5, and $1/$1.25/$0.10/$5 per 1M for Haiku 5.5. Zils scored five pairs sequentially at 198 ms/pair; Haiku and Opus scored all five records in one call (792 ms and 1,456 ms median). On raw multi-topic chat turns (LongMemEval, {supersession.rawChatBoundary.cases} cases), zero-shot Zils dropped to {supersession.rawChatBoundary.zilsExact}/{supersession.rawChatBoundary.cases} exact ({supersession.rawChatBoundary.zilsFalseLinks} false links): extract atomic facts upstream before running Supersession.</p>
        </section>

        <section id="methods">
          <h2>Methodology <span>14 December 2026</span></h2>
          <p>Choice uses archived predictions on the full Banking77 test split. Each trained model in the November comparison used 2,400 training messages. The dataset and GPT supervision groups used different training partitions. GPT received a zero-shot enum question. Coverage uses the lowest confidence cutoff reaching 99% calibration accuracy including all ties. GPT returned no confidence score.</p>
          <p>The December study compared the average of three trained d3-mini runs with one Opus 5.5 run given 20 examples. Per-task 95% intervals use 5,000 paired bootstrap samples by group. They do not adjust for multiple comparisons. A difference spanning zero is inconclusive.</p>
          <p>Estimated inference cost divides spend on all test requests by correct decisions. The scenario uses $0.06 per million billable Zils tokens and $2 input / $10 output per million GPT tokens. These assumptions reproduce the archived rounded costs. They are not verified invoices or current quotes. The fallback simulation charges for all Zils calls plus the GPT requests below threshold.</p>
          <p>Stress steps add typos, distractors and unrelated text cumulatively. The choice sample uses the lowest hashed case ID for each intent. The same cases recur across levels. Vela3-fast was rerun locally and checked against its prior predictions. MiniLM uses cosine similarity and the lexical control uses word overlap. Both use 0.50 as the score for no match.</p>
          <p>Local d3-mini Q4_K_M used llama.cpp on one Mac with one request at a time. Timings include loopback overhead. Local controls ran in process on CPU. Some runs overlapped, so timings describe these setups only. Local timings exclude model startup. Choice API timings and comparable costs outside Choice were unavailable.</p>
          <p>These exploratory comparisons use public or synthetic examples. The small pilots reuse templates. No customer traffic, production savings or universal model ranking is inferred.</p>
        </section>
      </article>
    </BenchmarkFrame>
  );
}
