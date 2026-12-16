import type { Metadata } from 'next';
import Link from 'next/link';
import { RedesignShell } from '@/components/redesign/shell';
import s from '@/components/redesign/redesign.module.css';

export const metadata: Metadata = {
  title: 'Zils — Terms of Use',
  description:
    'Terms for the Zils website, decision-model services, training submissions, and API access.',
  alternates: { canonical: 'https://zils.ai/terms' },
};

export default function TermsPage() {
  return (
    <RedesignShell current="terms">
      <section className={s.subHero}>
        <div>
          <h1>Terms of use.</h1>
          <p className={s.subMeta}>Updated 9 November 2026 · Applies to zils.ai and Zils services</p>
        </div>
        <p className={s.subHeroLead}>
          Plain terms covering experimental model access, private vs. open-tier training submissions, request data handling, and acceptable use.
        </p>
      </section>

      <section className={s.sectionMajor}>
        <div className={s.policyLayout}>
          <nav className={s.policyToc} aria-label="Terms sections">
            <a href="#experimental">An experimental service</a>
            <a href="#account">Your account &amp; access</a>
            <a href="#submissions">Training submissions</a>
            <a href="#request-data">Your request data</a>
            <a href="#outputs">Using model outputs</a>
            <a href="#acceptable">Acceptable use</a>
            <a href="#liability">Availability &amp; liability</a>
            <a href="#changes">Changes &amp; contact</a>
          </nav>

          <div className={s.policyBody}>
            <section id="experimental" className={s.policySection}>
              <h2>An experimental service</h2>
              <p>
                Zils provides decision-model research, model access, and an early training workflow. Features and availability may change. A training run can fail or finish without a model that meets its acceptance criteria. Published experiment results describe the stated test conditions and do not guarantee results on your data.
              </p>
            </section>

            <section id="account" className={s.policySection}>
              <h2>Your account and access</h2>
              <p>
                Keep sign-in access and API keys secure. Use only accounts and credentials you are authorized to use, and revoke keys that are exposed or no longer needed. You are responsible for the requests and submissions you authorize through your account.
              </p>
            </section>

            <section id="submissions" className={s.policySection}>
              <h2>Your training submissions</h2>
              <p>
                Submit only information you have the right to use and share for training and evaluation. You authorize Zils to process your submitted data, job settings, and resulting artifacts to carry out the requested run and provide its results.
              </p>
              <p>
                Training submission requires permission to export learning data to assigned, approved workers whose operators can read and retain it. Open-tier runs are free and permit sending learning data to independent Zils network miners (7-day deletion rule, unverified by Zils); open-tier models are served only through the Zils API and cannot be downloaded. Private runs are trained only by Zils workers at listed pricing, and qualifying model files can be downloaded. This is not confidential compute. See the <Link href="/privacy">privacy policy</Link> for details.
              </p>
            </section>

            <section id="request-data" className={s.policySection}>
              <h2>Your request data</h2>
              <p>
                For real-time text requests on a paid account, Zils does not store request contents or returned predictions once the response is sent, and does not use them to train models. Usage records (time, account, token counts) are retained for billing and limits. Bulk jobs, image uploads, training submissions, and the free tier store data as described in the <Link href="/privacy#what-we-keep-from-model-requests">privacy policy</Link>.
              </p>
            </section>

            <section id="outputs" className={s.policySection}>
              <h2>Using model outputs</h2>
              <p>
                Predictions and confidence scores can be wrong. Evaluate a model for your intended use and review outputs before relying on them. Acceptance means a model cleared recorded evaluation criteria; it does not establish suitability for every deployment.
              </p>
              <p>
                Open-source code, base models, and downloaded artifacts remain subject to their applicable licenses.
              </p>
            </section>

            <section id="acceptable" className={s.policySection}>
              <h2>Acceptable use</h2>
              <p>
                Do not use Zils unlawfully, infringe others’ rights, submit data without permission, attempt to access other customers’ information, bypass limits, or disrupt the service. Access may be restricted to address abuse or security issues.
              </p>
            </section>

            <section id="liability" className={s.policySection}>
              <h2>Availability and responsibility</h2>
              <p>
                The service is provided as is and as available, without warranties to the extent permitted by law. Zils does not guarantee uninterrupted access, error-free predictions, or a successful training outcome. To the extent permitted by law, Zils’s authors and contributors are not liable for damages arising from use of the service.
              </p>
            </section>

            <section id="changes" className={s.policySection}>
              <h2>Changes and contact</h2>
              <p>
                Updates appear on this page with an updated date. For questions about the service or these terms, use the <Link href="/contact">Zils contact form</Link>.
              </p>
            </section>
          </div>
        </div>
      </section>
    </RedesignShell>
  );
}
