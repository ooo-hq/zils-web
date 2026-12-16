import type { Metadata } from 'next';
import { RedesignShell } from '@/components/redesign/shell';
import r from '@/components/redesign/redesign.module.css';
import pg from '@/components/redesign/playground-shell.module.css';
import { MinerDashboardView } from './view';

export const metadata: Metadata = {
  title: 'Zils — your miner',
  description: 'A miner’s private page: where its body stands, its round report, its seats and its customer jobs.',
  robots: { index: false, follow: false },
};

export default function MinerDashboardPage() {
  return (
    <RedesignShell>
      <div className={r.wrap}>
        <div className={pg.host} style={{ borderTop: 0, paddingTop: 12 }}>
          <MinerDashboardView />
        </div>
      </div>
    </RedesignShell>
  );
}
