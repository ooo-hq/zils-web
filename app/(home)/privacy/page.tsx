import type { Metadata } from 'next';
import Link from 'next/link';
import { RedesignShell } from '@/components/redesign/shell';
import s from '@/components/redesign/redesign.module.css';

export const metadata: Metadata = {
  title: 'Zils — Privacy Policy',
  description:
    'How Zils handles real-time paid API calls, private training runs, open-tier network miners, bulk jobs, and account records.',
  alternates: { canonical: 'https://zils.ai/privacy' },
};

export default function PrivacyPage() {
  return (
    <RedesignShell current="privacy">
      <section className={s.subHero}>
        <div>
          <h1>How Zils handles your data.</h1>
          <p className={s.subMeta}>Updated 7 November 2026 · Plain-language summary + full notice</p>
        </div>
        <p className={s.subHeroLead}>
          Paid real-time text API requests are not stored or logged. Training runs let you choose explicitly between private Zils workers and free open-tier network miners.
        </p>
      </section>

      <section aria-label="Data handling at a glance" style={{ paddingBottom: 56 }}>
        <div className={s.privacyTable}>
          <div className={s.privacyRowHead}>
            <span>Surface</span>
            <span>Retention &amp; visibility</span>
            <span>Used for training?</span>
          </div>
          <div className={s.privacyRow}>
            <strong>Paid real-time text API</strong>
            <span>Held in memory only; discarded when response is sent. Only timestamp, account, token counts, and status are logged for billing.</span>
            <span>Never.</span>
          </div>
          <div className={s.privacyRow}>
            <strong>Private training runs</strong>
            <span>Zils workers only (DigitalOcean Spaces private storage). Never sent to miners. Not confidential compute.</span>
            <span>Your private model only.</span>
          </div>
          <div className={s.privacyRow}>
            <strong>Open-tier training (free)</strong>
            <span>Approved network miners receive learning split under a 7-day deletion policy that Zils cannot verify.</span>
            <span>Use public/non-sensitive data only.</span>
          </div>
          <div className={s.privacyRow}>
            <strong>Bulk jobs &amp; images</strong>
            <span>Bulk text inputs/results retained 7 days (+ up to 7 days in DB backups). Images kept 24h for prediction, 30 days after training.</span>
            <span>Free-tier calls covered by free-tier terms.</span>
          </div>
        </div>
      </section>

      <section className={s.sectionMajor}>
        <div className={s.policyLayout}>
          <nav className={s.policyToc} aria-label="Privacy policy sections">
            <a href="#accounts">Accounts &amp; browser storage</a>
            <a href="#submissions">Files you prepare &amp; submit</a>
            <a href="#workers">Training workers &amp; copies</a>
            <a href="#requests">Model requests</a>
            <a href="#what-we-keep-from-model-requests">What we keep</a>
            <a href="#analytics">Website analytics</a>
            <a href="#providers">Service providers</a>
            <a href="#contact-privacy">Data requests</a>
          </nav>

          <div className={s.policyBody}>
            <section id="accounts" className={s.policySection}>
              <h2>Accounts and browser storage</h2>
              <p>
                Zils uses Supabase for sign-in. Your email address, account identifier, and authentication records are used to manage access to your workspace. Training jobs and API-key records are associated with your account.
              </p>
              <p>
                Your browser stores your sign-in session and theme preference. Choosing Save setup in the playground stores your question setup locally in that browser without example text or conversations.
              </p>
            </section>

            <section id="submissions" className={s.policySection}>
              <h2>Files you prepare and submit</h2>
              <p>
                Data review and preparation happen in your browser. Selecting a file or pasting data for review does not upload it. When you submit a training run, prepared datasets are uploaded to private storage and the service records job settings, progress, evaluation results, and model artifacts.
              </p>
              <p>
                DigitalOcean Spaces stores newly uploaded datasets, images, and model artifacts in private storage. Authorized service operators process submissions to validate runs, coordinate training, evaluate candidates, and deliver results.
              </p>
            </section>

            <section id="workers" className={s.policySection}>
              <h2>Training workers and retained copies</h2>
              <p>
                Each run is private or open tier, chosen when you submit it. Private runs are trained only by Zils workers. Open-tier runs are free and may be trained by independent Zils network miners who receive only the learning dataset, must delete it within 7 days, and must not use it for anything else—though Zils cannot verify miner deletion.
              </p>
              <p>
                Confidence-check and final-evaluation splits stay with the evaluation service rather than worker exports. This workflow is not confidential computing; canceling a job does not erase data already downloaded. Check your upstream LLM provider’s terms before training on provider-generated answers.
              </p>
            </section>

            <section id="requests" className={s.policySection}>
              <h2>Model requests</h2>
              <p>
                New text-training submissions include permission for a one-time comparison with TypeSafe JEV after a model is approved, sending held-out evaluation inputs and questions (never correct-answer labels or training examples). Running the playground or calling the model API sends your context and questions to Zils servers.
              </p>
            </section>

            <section id="what-we-keep-from-model-requests" className={s.policySection}>
              <h2>What we keep from model requests</h2>
              <p>
                When you call the model API in real time with text on a paid account, we do not store what you send or the predictions returned. Inputs are held in memory to produce the answer and discarded immediately. We record only time, account, token counts, and success status for billing and limits.
              </p>
              <p>
                Bulk jobs retain inputs and results for 7 days after completion (plus up to 7 days in database backups). Uploaded images are kept 24 hours for predictions and 30 days after training. Free-tier requests are governed by <Link href="/free-tier-terms">free tier terms</Link>.
              </p>
            </section>

            <section id="analytics" className={s.policySection}>
              <h2>Website analytics</h2>
              <p>
                We use Plausible Analytics without cookies or raw IP storage. Query parameters, form contents, account IDs, API keys, training files, and private workspace routes are excluded from analytics events.
              </p>
            </section>

            <section id="providers" className={s.policySection}>
              <h2>Contact messages and service providers</h2>
              <p>
                Vercel hosts the website; Supabase handles auth and job metadata; DigitalOcean Spaces stores private files and artifacts; Resend delivers contact form submissions to the Zils support inbox.
              </p>
            </section>

            <section id="contact-privacy" className={s.policySection}>
              <h2>Questions and data requests</h2>
              <p>
                Use the <Link href="/contact">Zils contact form</Link> to request access, correction, or deletion of your account or job records. Do not send passwords or API keys in contact messages.
              </p>
            </section>
          </div>
        </div>
      </section>
    </RedesignShell>
  );
}
