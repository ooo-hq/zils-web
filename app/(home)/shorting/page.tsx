import type { Metadata } from 'next';
import { SiteFrame } from '@/components/site/site-frame';
import rawShowcase from '@/data/shorting-showcase.json';
import { showcaseSchema } from '@/lib/shorting';
import { shortingLiveConfig } from '@/lib/shorting-server';
import { ShortingShowcase } from './shorting-showcase';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Bittensor Subnet Shorting Risk Radar · Zils',
  description:
    'Live 7-day squeeze & tail-risk Payoff Box across 118 Bittensor mainnet subnets for live Mainnet pallet-lending shorting — trained free on Subnet 127 miners in 24 minutes.',
  alternates: { canonical: 'https://shorting.zils.ai' },
  openGraph: {
    title: 'Bittensor Subnet Shorting Risk Radar · Zils',
    description:
      '~7× squeeze-trap separation (2.3% safest vs 15.7% danger) across 444 held-out subnet-weeks. Explore all 118 mainnet subnets under live Bittensor Mainnet shorting rules.',
    url: 'https://shorting.zils.ai',
    siteName: 'Zils',
    type: 'website',
  },
};

export default function ShortingPage() {
  const data = showcaseSchema.parse(rawShowcase);
  const liveApiConfigured = shortingLiveConfig().configured;

  return (
    <SiteFrame>
      <ShortingShowcase data={data} liveApiConfigured={liveApiConfigured} />
    </SiteFrame>
  );
}
