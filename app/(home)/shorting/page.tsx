import type { Metadata } from 'next';
import { RedesignShell } from '@/components/redesign/shell';
import rawShowcase from '@/data/shorting-showcase.json';
import { showcaseSchema } from '@/lib/shorting';
import { shortingLiveConfig } from '@/lib/shorting-server';
import { ShortingShowcase } from './shorting-showcase';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Bittensor Subnet Shorting Risk Radar · Zils',
  description:
    'Compare daily 7-day squeeze and drop forecasts for Bittensor mainnet subnets with outcomes recorded after 50,400 blocks.',
  alternates: { canonical: 'https://shorting.zils.ai' },
  openGraph: {
    title: 'Bittensor Subnet Shorting Risk Radar · Zils',
    description:
      '~7× squeeze-trap separation (2.3% safest vs 15.7% danger) across 444 held-out subnet-weeks. Track daily forecasts against on-chain outcomes.',
    url: 'https://shorting.zils.ai',
    siteName: 'Zils',
    type: 'website',
  },
};

export default async function ShortingPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const streaming = (await searchParams).view === 'streaming';
  const data = showcaseSchema.parse(rawShowcase);
  const liveApiConfigured = shortingLiveConfig().configured;

  return (
    <RedesignShell>
      <ShortingShowcase data={data} streaming={streaming} liveApiConfigured={liveApiConfigured} />
    </RedesignShell>
  );
}
