const { test } = require('node:test');
const assert = require('node:assert/strict');

test('benchmark.zils.ai is served by its standalone repo and /benchmark redirects cleanly', async () => {
  const { default: config } = await import('../next.config.mjs');
  const rewrites = (await config.rewrites()).beforeFiles;
  assert.equal(rewrites.filter(r => r.destination.startsWith('/benchmark')).length, 0);

  const redirects = await config.redirects();
  const benchRedirects = redirects.filter(r => r.source.startsWith('/benchmark'));
  assert.deepEqual(
    benchRedirects.map(r => [r.source, r.destination, r.permanent]),
    [
      ['/benchmark', 'https://benchmark.zils.ai', true],
      ['/benchmark/:path*', 'https://benchmark.zils.ai/:path*', true],
    ],
  );
});
