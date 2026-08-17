const test = require('node:test');
const assert = require('node:assert/strict');
const { publish } = require('../lib');

function baseEnv(overrides = {}) {
  return {
    INPUT_API_KEY: 'nz_test_token',
    INPUT_PROJECT_ID: '42',
    INPUT_TITLE: 'Dark mode support',
    INPUT_CONTENT: "We've added dark mode across the app.",
    ...overrides,
  };
}

function fakeFetch(status, body) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return {
      ok: status >= 200 && status < 300,
      status,
      text: async () => JSON.stringify(body),
    };
  };
  fetchImpl.calls = calls;
  return fetchImpl;
}

test('publishes with defaults (published, category=new) and returns entry-id', async () => {
  const fetchImpl = fakeFetch(201, { data: { id: 7, title: 'Dark mode support' } });

  const outputs = await publish(baseEnv(), fetchImpl);

  assert.equal(outputs['entry-id'], '7');
  assert.equal(outputs['changelog-url'], '');
  assert.equal(fetchImpl.calls.length, 1);
  const { url, options } = fetchImpl.calls[0];
  assert.equal(url, 'https://nitrozen.io/api/v1/projects/42/entries');
  assert.equal(options.headers.Authorization, 'Bearer nz_test_token');
  const payload = JSON.parse(options.body);
  assert.deepEqual(payload, {
    title: 'Dark mode support',
    content: "We've added dark mode across the app.",
    category: 'new',
    is_published: true,
  });
});

test('builds changelog-url when project-slug is provided', async () => {
  const fetchImpl = fakeFetch(201, { data: { id: 9 } });

  const outputs = await publish(baseEnv({ INPUT_PROJECT_SLUG: 'payments-api' }), fetchImpl);

  assert.equal(outputs['changelog-url'], 'https://nitrozen.io/c/payments-api/9');
});

test('omits published_at unless is-published is true', async () => {
  const fetchImpl = fakeFetch(201, { data: { id: 1 } });

  await publish(baseEnv({ INPUT_IS_PUBLISHED: 'false', INPUT_PUBLISHED_AT: '2026-01-01T00:00:00Z' }), fetchImpl);

  const payload = JSON.parse(fetchImpl.calls[0].options.body);
  assert.equal(payload.is_published, false);
  assert.equal('published_at' in payload, false);
});

test('includes published_at when set and is-published is true', async () => {
  const fetchImpl = fakeFetch(201, { data: { id: 1 } });

  await publish(baseEnv({ INPUT_PUBLISHED_AT: '2026-01-01T00:00:00Z' }), fetchImpl);

  const payload = JSON.parse(fetchImpl.calls[0].options.body);
  assert.equal(payload.published_at, '2026-01-01T00:00:00Z');
});

test('respects a custom api-base-url', async () => {
  const fetchImpl = fakeFetch(201, { data: { id: 1 } });

  await publish(baseEnv({ INPUT_API_BASE_URL: 'https://staging.nitrozen.io/api/v1/' }), fetchImpl);

  assert.equal(fetchImpl.calls[0].url, 'https://staging.nitrozen.io/api/v1/projects/42/entries');
});

test('rejects on a missing required input', async () => {
  const env = baseEnv();
  delete env.INPUT_TITLE;

  await assert.rejects(() => publish(env, fakeFetch(201, {})), /Missing required input: title/);
});

test('throws with the API error message on a non-2xx response', async () => {
  const fetchImpl = fakeFetch(422, { message: 'The category field is required.' });

  await assert.rejects(
    () => publish(baseEnv(), fetchImpl),
    /Nitrozen API returned 422: The category field is required\./
  );
});

test('falls back to a generic message when the error body has no message', async () => {
  const fetchImpl = fakeFetch(500, {});

  await assert.rejects(() => publish(baseEnv(), fetchImpl), /Nitrozen API returned 500/);
});
