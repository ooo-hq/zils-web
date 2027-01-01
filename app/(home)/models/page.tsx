import type { Metadata } from 'next';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { ConsoleShell } from '@/components/console-shell';
import { WorkspaceModels } from '@/components/workspace-models';
import { PageHero, Section, workspacePage } from '@/components/workspace-page';
import { playgroundConfig } from '@/lib/playground-server';
import { trainingConfig } from '@/lib/training-config';
import styles from '../train/train.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Zils — models',
  description: 'Hosted shared models and private models trained on your examples, ready to call.',
  robots: { index: false, follow: false },
};

export default function ModelsPage() {
  const config = trainingConfig();
  const shared = playgroundConfig();
  const sharedModel = shared.configured && shared.models[0] ? { id: shared.models[0].id, label: shared.models[0].label } : null;
  return <ConsoleShell bleed className={styles.page}>
    <PageHero title="Models" intro="Hosted shared models available to every account, plus private models you have trained on your own examples." action={<Link className={styles.button} href="/train"><Plus size={16} aria-hidden="true" />Train a model</Link>} />
    {config ? <WorkspaceModels config={config} sharedModel={sharedModel} /> : <><Section label="Not available" /><p className={workspacePage.sub}>This environment is not connected to the training service.</p></>}
  </ConsoleShell>;
}
