import type { Metadata } from 'next';
import { SignInView } from '@/components/redesign/sign-in-view';

export const metadata: Metadata = {
  title: 'Sign in to Zils',
  description: 'Open your Zils workspace: training, models and usage.',
  alternates: { canonical: 'https://zils.ai/sign-in' },
};

export default function SignInPage() {
  return <SignInView />;
}
