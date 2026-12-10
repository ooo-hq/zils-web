const test = require('node:test');
const assert = require('node:assert/strict');
const { gatewayTools } = require('../.private/test-build/gateway-tools.js');

const address = 'https://training.example/relay/' + 'r'.repeat(40) + '/v1';
const groups = gatewayTools(address);
const tools = groups.flatMap(group => group.tools);

test('the tools are the ones apps use to ask for a fixed answer, in two groups', () => {
  assert.deepEqual(groups.map(group => [group.label, group.tools.map(tool => tool.name)]), [
    ['SDKs', ['OpenAI Python', 'OpenAI Node', 'cURL']],
    ['Frameworks', ['LangChain', 'Vercel AI SDK', 'LlamaIndex', 'Instructor', 'LiteLLM', 'LiteLLM Proxy']],
  ]);
  assert.equal(new Set(tools.map(tool => tool.id)).size, tools.length);
});

test('every tool points at the address, asks for a fixed answer list, and carries no key', () => {
  for (const tool of tools) {
    const code = tool.steps.map(step => step.code).join('\n');
    assert.ok(tool.steps.length >= 2 && tool.steps.every(step => step.title && step.label), tool.name);
    assert.ok(code.includes(address), tool.name);
    assert.match(code, /refund.*shipping.*other/s, tool.name);
    assert.doesNotMatch(code, /sk-|api_key\s*=|apiKey\s*:/, tool.name);
    assert.ok(tool.checked, tool.name);
  }
});

test('a tool whose default call is not collected says so', () => {
  const instructor = tools.find(tool => tool.id === 'instructor');
  assert.match(instructor.note, /default mode/);
  assert.match(instructor.steps.map(step => step.code).join('\n'), /Mode\.JSON_SCHEMA/);
});

test('providers: the gateway passes requests on to OpenAI, Claude, Gemini, Jev, OpenRouter or Vercel AI Gateway', () => {
  const { gatewayProviders } = require('../.private/test-build/gateway-tools.js');
  assert.deepEqual(gatewayProviders.map(provider => [provider.id, provider.name]), [['openai', 'OpenAI'], ['anthropic', 'Claude'], ['gemini', 'Gemini'], ['jev', 'Jev'], ['openrouter', 'OpenRouter'], ['vercel', 'Vercel AI Gateway']]);
});

test('an OpenRouter account keeps its OpenAI-format tools, with OpenRouter model names and key, plus System One', () => {
  const router = gatewayTools(address, 'openrouter');
  // LlamaIndex's OpenAI class refuses OpenRouter's model names, and its OpenAI-compatible class asks with a
  // function call, which the gateway does not collect: it has no card for an OpenRouter account.
  assert.deepEqual(router.map(group => [group.label, group.tools.map(tool => tool.name)]), [
    ['SDKs', ['OpenAI Python', 'OpenAI Node', 'cURL', 'System One']],
    ['Frameworks', ['LangChain', 'Vercel AI SDK', 'Instructor', 'LiteLLM', 'LiteLLM Proxy']],
  ]);
  for (const tool of router.flatMap(group => group.tools)) {
    const code = tool.steps.map(step => step.code).join('\n');
    assert.ok(tool.steps.length >= 2 && tool.checked, tool.name);
    assert.ok(code.includes(address), tool.name);
    assert.match(code, /refund.*shipping.*other/s, tool.name);
    // OpenRouter names a model with its maker, and its key is OpenRouter's own.
    assert.doesNotMatch(code, /["']gpt-/, tool.name);
    assert.doesNotMatch(code, /OPENAI_API_KEY|sk-|api_key\s*=|apiKey\s*:/, tool.name);
  }
  const [systemOne] = router[0].tools.filter(tool => tool.name === 'System One');
  assert.match(systemOne.steps[1].code, /\$ZILS_GATEWAY\/systemone/);
  assert.match(systemOne.steps[1].code, /"model": "typesafe\/jev-1\.14"/);
  assert.match(systemOne.steps[1].code, /Bearer \$OPENROUTER_API_KEY/);
  const ids = [...tools, ...router.flatMap(group => group.tools)].map(tool => tool.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('a Claude account gets the Anthropic libraries, pointed at the gateway root, asking for a fixed answer list', () => {
  const root = 'https://training.example/relay/' + 'r'.repeat(40);
  const claude = gatewayTools(root, 'anthropic');
  assert.deepEqual(claude.map(group => [group.label, group.tools.map(tool => tool.name)]), [['SDKs', ['Anthropic Python', 'Anthropic TypeScript', 'cURL']], ['Frameworks', ['LiteLLM', 'LiteLLM Proxy']]]);
  for (const tool of claude.flatMap(group => group.tools)) {
    const code = tool.steps.map(step => step.code).join('\n');
    assert.ok(tool.steps.length >= 2 && tool.checked, tool.name);
    // The Anthropic libraries add /v1 themselves.
    assert.ok(code.includes(root) && !code.includes(root + '/v1"') && !code.includes(root + "/v1'"), tool.name);
    assert.match(code, /refund.*shipping.*other/s, tool.name);
    assert.doesNotMatch(code, /sk-ant|api_key\s*=|apiKey\s*:|gpt-/, tool.name);
  }
  assert.match(claude[0].tools[2].steps[1].code, /\$ZILS_GATEWAY\/v1\/messages/);
  assert.equal(new Set([...tools, ...claude.flatMap(group => group.tools)].map(tool => tool.id)).size, tools.length + 5);
});

test('a Gemini account gets the Google libraries, pointed at the gateway root, asking for a fixed answer list', () => {
  const root = 'https://training.example/relay/' + 'r'.repeat(40);
  const gemini = gatewayTools(root, 'gemini');
  assert.deepEqual(gemini.map(group => [group.label, group.tools.map(tool => tool.name)]), [['SDKs', ['Google Gen AI Python', 'Google Gen AI JavaScript', 'cURL']], ['Frameworks', ['LiteLLM', 'LiteLLM Proxy']]]);
  for (const tool of gemini.flatMap(group => group.tools)) {
    const code = tool.steps.map(step => step.code).join('\n');
    assert.ok(tool.steps.length >= 2 && tool.checked, tool.name);
    // The Google libraries add the API version themselves.
    assert.ok(code.includes(root) && !code.includes(root + '/v1"') && !code.includes(root + "/v1'"), tool.name);
    assert.match(code, /refund.*shipping.*other/s, tool.name);
    // The key stays in the app's environment, and never goes in the address.
    assert.doesNotMatch(code, /AIza|api_key\s*=|apiKey\s*:|\?key=|gpt-|claude-/, tool.name);
    // Google's libraries call API version v1, where the -latest model names do not exist.
    assert.doesNotMatch(code, /-latest/, tool.name);
  }
  assert.match(gemini[0].tools[2].steps[1].code, /\$ZILS_GATEWAY\/v1beta\/models\/[a-z0-9.-]+:generateContent/);
  assert.match(gemini[0].tools[2].steps[1].code, /x-goog-api-key: \$GEMINI_API_KEY/);
  assert.equal(new Set([...tools, ...gemini.flatMap(group => group.tools)].map(tool => tool.id)).size, tools.length + 5);
});

test('a Jev account gets the Jev libraries, pointed at the gateway root and otherwise left alone', () => {
  const root = 'https://training.example/relay/' + 'r'.repeat(40);
  const jev = gatewayTools(root, 'jev');
  assert.deepEqual(jev.map(group => [group.label, group.tools.map(tool => tool.name)]), [['SDKs', ['Jev Python', 'Jev JavaScript', 'cURL']]]);
  for (const tool of jev.flatMap(group => group.tools)) {
    const code = tool.steps.map(step => step.code).join('\n');
    assert.ok(tool.steps.length >= 2 && tool.checked, tool.name);
    assert.ok(code.includes(root) && !code.includes(root + '/v1"') && !code.includes(root + "/v1'"), tool.name);
    assert.match(code, /refund.*shipping.*other/s, tool.name);
    assert.doesNotMatch(code, /apikey_|api_key\s*=|apiKey\s*:/, tool.name);
    // The gateway reads the compressed requests the libraries send by default: nothing else to set.
    assert.doesNotMatch(code, /compression/, tool.name);
    assert.equal(tool.note, undefined, tool.name);
  }
  assert.match(jev[0].tools[2].steps[1].code, /\$ZILS_GATEWAY\/v1\/systemone/);
  assert.equal(new Set([...tools, ...jev.flatMap(group => group.tools)].map(tool => tool.id)).size, tools.length + 3);
});

test('LiteLLM: the SDK and the proxy reach each provider through the gateway with its own model prefix and key', () => {
  const root = 'https://training.example/relay/' + 'r'.repeat(40);
  const expected = {
    openai: { address, base: address, model: 'openai/gpt-', key: 'OPENAI_API_KEY' },
    openrouter: { address, base: address, model: 'openrouter/openai/gpt-', key: 'OPENROUTER_API_KEY' },
    anthropic: { address: root, base: root, model: 'anthropic/claude-', key: 'ANTHROPIC_API_KEY' },
    // LiteLLM adds no API version to a Gemini api_base: the address carries it.
    gemini: { address: root, base: root + '/v1beta', model: 'gemini/gemini-', key: 'GEMINI_API_KEY' },
  };
  for (const [provider, want] of Object.entries(expected)) {
    const all = gatewayTools(want.address, provider).flatMap(group => group.tools);
    const sdk = all.find(tool => tool.name === 'LiteLLM');
    const proxy = all.find(tool => tool.name === 'LiteLLM Proxy');
    assert.ok(sdk && proxy, provider);
    assert.match(sdk.checked, /litellm 1\.113/, provider);
    assert.match(proxy.checked, /litellm 1\.113/, provider);
    const code = sdk.steps.map(step => step.code).join('\n');
    assert.ok(code.includes(`api_base="${want.base}"`), provider);
    assert.ok(code.includes(`model="${want.model}`), provider);
    assert.match(code, /response_format=Ticket/, provider);
    assert.match(code, /refund.*shipping.*other/s, provider);
    assert.doesNotMatch(code, /api_key\s*=|sk-/, provider);
    // The proxy config names the gateway as the model's api_base, and its key comes from the proxy's environment.
    const [config, ask] = proxy.steps;
    assert.equal(config.language, 'yaml', provider);
    assert.ok(config.code.includes(`api_base: ${want.base}`), provider);
    assert.ok(config.code.includes(`model: ${want.model}`), provider);
    assert.ok(config.code.includes(`api_key: os.environ/${want.key}`), provider);
    assert.equal(ask.language, 'bash', provider);
    assert.match(ask.code, /\/v1\/chat\/completions/, provider);
    assert.match(ask.code, /"json_schema"/, provider);
    assert.match(ask.code, /refund.*shipping.*other/s, provider);
    assert.doesNotMatch(ask.code, /sk-/, provider);
  }
  assert.equal(gatewayTools(root, 'jev').flatMap(group => group.tools).filter(tool => /LiteLLM/.test(tool.name)).length, 0);
});

test('a Vercel AI Gateway account gets OpenAI- and Anthropic-format tools with AI Gateway model names and key, plus System One', () => {
  const root = 'https://training.example/relay/' + 'r'.repeat(40);
  const vercel = gatewayTools(address, 'vercel');
  assert.deepEqual(vercel.map(group => [group.label, group.tools.map(tool => tool.name)]), [
    ['SDKs', ['OpenAI Python', 'OpenAI Node', 'cURL', 'Anthropic Python', 'Anthropic TypeScript', 'System One']],
    ['Frameworks', ['LangChain', 'Vercel AI SDK', 'Instructor']],
  ]);
  for (const tool of vercel.flatMap(group => group.tools)) {
    const code = tool.steps.map(step => step.code).join('\n');
    assert.ok(tool.steps.length >= 2 && tool.checked, tool.name);
    assert.ok(code.includes(root), tool.name);
    assert.match(code, /refund.*shipping.*other/s, tool.name);
    // AI Gateway names a model with its maker, and its key is AI Gateway's own.
    assert.doesNotMatch(code, /["'](gpt-|claude-)/, tool.name);
    assert.doesNotMatch(code, /OPENAI_API_KEY|ANTHROPIC_API_KEY|sk-|api_key\s*=|apiKey\s*:/, tool.name);
    // A library that reads its own provider's key variable says which key to put there.
    if (!/cURL|System One/.test(tool.name)) assert.match(tool.note, /AI Gateway key/, tool.name);
  }
  const named = name => vercel.flatMap(group => group.tools).find(tool => tool.name === name);
  // The Anthropic libraries add /v1 themselves; OpenAI's are given the /v1 address.
  const claude = named('Anthropic Python').steps.map(step => step.code).join('\n');
  // AI Gateway's names are its own: Claude's version is written with a dot.
  assert.ok(claude.includes(`"${root}"`) && claude.includes('anthropic/claude-opus-5.5'));
  assert.ok(named('OpenAI Python').steps[0].code.includes(`"${address}"`));
  // Jev's System One is passed on by AI Gateway under /typesafe.
  const [where, ask] = named('System One').steps;
  assert.equal(where.code, `export ZILS_GATEWAY="${root}"`);
  assert.match(ask.code, /\$ZILS_GATEWAY\/typesafe\/v1\/systemone/);
  assert.match(ask.code, /"model": "jev-1\.14\.0"/);
  assert.match(ask.code, /Bearer \$AI_GATEWAY_API_KEY/);
  const ids = [...tools, ...vercel.flatMap(group => group.tools)].map(tool => tool.id);
  assert.equal(new Set(ids).size, ids.length);
});
