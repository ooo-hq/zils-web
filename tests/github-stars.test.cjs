const test = require('node:test');
const assert = require('node:assert/strict');
const { formatStars, readStars } = require('../.private/test-build/github-stars.js');

test('formats star counts like GitHub', () => {
  assert.equal(formatStars(623), '623');
  assert.equal(formatStars(999), '999');
  assert.equal(formatStars(1000), '1k');
  assert.equal(formatStars(1234), '1.2k');
  assert.equal(formatStars(15400), '15.4k');
});

test('reads stargazers_count, null when missing or zero', () => {
  assert.equal(readStars({ stargazers_count: 623 }), 623);
  assert.equal(readStars({ stargazers_count: 0 }), null);
  assert.equal(readStars({ message: 'API rate limit exceeded' }), null);
  assert.equal(readStars(null), null);
});
