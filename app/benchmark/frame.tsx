import { Download } from 'lucide-react';
import { ZilsWordmark } from '@/components/zils-wordmark';
import { ThemeToggle } from '@/components/theme';
import s from './benchmark.module.css';

export function BenchmarkFrame({ download, children }: { download: string; children: React.ReactNode }) {
  return (
    <main id="top" className={s.page}>
      <header className={s.header}>
        <a className={s.brand} href="https://zils.ai"><ZilsWordmark /></a>
        <span className={s.label}>Benchmark</span>
        <nav>
          <a href="#methods">Methodology</a>
          <a href={download} download><Download size={16} /> Data <span>JSON</span></a>
          <ThemeToggle className={s.theme} />
        </nav>
      </header>
      {children}
      <footer><span>Zils research</span><a href="#top">Back to top ↑</a></footer>
    </main>
  );
}
