'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { useAuthSession } from '@/components/auth-session';
import { SignInPrompt } from '@/components/signed-in-only';
import { RunRows } from '@/components/run-rows';
import { readyModels, TrainedModelLibrary } from '@/components/trained-model-library';
import { WorkspaceLoading } from '@/components/workspace-loading';
import { Section, workspacePage } from '@/components/workspace-page';
import { canDownload, terminal, trainingApi, type Job } from '@/lib/training';
import { trainingBase, type BaseConfig } from '@/lib/base-model';
import type { TrainingConfig } from '@/lib/training-config';
import training from '@/app/(home)/train/train.module.css';

/** The signed-in session plus the account's ready models and its recent runs (null while loading). */
export function useWorkspaceModels(config: TrainingConfig) {
  const { client, session } = useAuthSession(config);
  const owner = session?.user.id;
  const [models, setModels] = useState<Job[] | null>(null);
  const [runs, setRuns] = useState<Job[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!client || !owner) return;
    const controller = new AbortController();
    const token = async () => { const { data } = await client.auth.getSession(); return data.session?.user.id === owner ? data.session.access_token : ''; };
    const api = trainingApi(config.apiUrl, config.storage, token);
    let timer: ReturnType<typeof setTimeout>, loaded = false;
    // While a run is on its way (training, or passed and waiting for API access), check again so its row moves by itself.
    const load = () => api.list(controller.signal)
      .then(({ jobs, models }) => {
        if (controller.signal.aborted) return;
        loaded = true; setRuns(jobs); setModels(readyModels(models ?? jobs));
        if (jobs.some(job => !terminal(job) || job.workflow?.state === 'activating')) timer = setTimeout(load, 10_000);
      })
      // A failed re-check keeps the list already shown and tries again.
      .catch(() => { if (controller.signal.aborted) return; if (loaded) timer = setTimeout(load, 10_000); else setError('Your models could not be loaded. Refresh to try again.'); });
    void load();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [client, owner, config.apiUrl, config.storage]);
  return { client, session, models, runs, error };
}

export function WorkspaceModels({ config, sharedModel }: { config: TrainingConfig; sharedModel?: { id: string; label: string } | null }) {
  const { session, models, runs, error } = useWorkspaceModels(config);
  const [bases, setBases] = useState<BaseConfig | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    trainingBase(config.apiUrl, controller.signal).then(value => { if (!controller.signal.aborted) setBases(value); })
      .catch(() => { if (!controller.signal.aborted) setBases(null); });
    return () => controller.abort();
  }, [config.apiUrl]);
  if (session === undefined) return <WorkspaceLoading label="Loading your models" />;
  if (!session) return <SignInPrompt title="Sign in to see your models">Hosted shared models and models you train on your own examples appear here, ready to call from your app.</SignInPrompt>;
  if (error) return <p role="alert" className={training.error}>{error}</p>;
  if (!models) return <WorkspaceLoading label="Loading your models" />;
  const sharedSection = sharedModel ? <>
    <Section label="Shared model" />
    <div className={workspacePage.split}>
      <div>
        <p className={workspacePage.sub}><strong>{sharedModel.label}</strong> — ready to call immediately with any API key at $0.04 / 1M logical input tokens ($0 output).</p>
        <p className={workspacePage.fine}>API names: <code>{sharedModel.id}</code>{sharedModel.id !== 'zils-shared' ? <> · <code>zils-shared</code></> : null}{sharedModel.id.startsWith('zeppelin') ? <> · <code>zeppelin</code></> : null}</p>
      </div>
      <div>
        <div className={workspacePage.actions}><Link href="/playground" className={training.button}>Try in playground</Link></div>
      </div>
    </div>
  </> : null;
  // Everything made here, by where it stands: still on its way, ready to call, or finished without a model.
  const ready = new Set(models.map(job => job.id));
  const progress = runs.filter(job => !ready.has(job.id) && (!terminal(job) || canDownload(job)));
  const none = runs.filter(job => terminal(job) && !canDownload(job));
  if (!models.length && !runs.length) return <>
    {sharedSection}
    <Section label="Your trained models" />
    <div className={workspacePage.split}>
      <div><p className={workspacePage.sub}>Train a model on examples your team has reviewed. When it passes evaluation, it appears here with its API name.</p></div>
      <div><p className={workspacePage.fine}>Bring a spreadsheet with the right answer in one column.</p><div className={workspacePage.actions}><Link href="/train" className={training.button}><Plus size={16} aria-hidden="true" />Train a model</Link></div></div>
    </div>
  </>;
  return <>
    {sharedSection}
    <RunRows items={progress} title="In progress" />
    {models.length > 0 && <><Section label="Ready to call" /><TrainedModelLibrary jobs={models} bases={bases} bare /></>}
    <RunRows items={none} title="No model" />
  </>;
}
