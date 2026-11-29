export const githubRepo = 'ooo-hq/zils-sdk';
export const githubUrl = `https://github.com/${githubRepo}`;

/** GitHub's short form: 623, 1k, 1.2k, 15.4k. */
export function formatStars(n: number): string {
  if (n < 1000) return String(n);
  return `${Number((n / 1000).toFixed(1))}k`;
}

/** Star count from a GitHub repo response; null hides the count (error, rate limit, or zero). */
export function readStars(body: unknown): number | null {
  const n = (body as { stargazers_count?: unknown } | null)?.stargazers_count;
  return typeof n === 'number' && n > 0 ? n : null;
}
