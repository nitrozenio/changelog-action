// Pure logic, kept separate from publish.js so it can be unit-tested without
// touching process.env / process.exit / the filesystem.

class InputError extends Error {}

function readInput(env, name, { required = false, fallback = '' } = {}) {
  const value = env[`INPUT_${name}`];
  if (value === undefined || value === '') {
    if (required) {
      throw new InputError(`Missing required input: ${name.toLowerCase().replace(/_/g, '-')}`);
    }
    return fallback;
  }
  return value;
}

function buildRequest(env) {
  const apiKey = readInput(env, 'API_KEY', { required: true });
  const projectId = readInput(env, 'PROJECT_ID', { required: true });
  const title = readInput(env, 'TITLE', { required: true });
  const content = readInput(env, 'CONTENT', { required: true });
  const category = readInput(env, 'CATEGORY', { fallback: 'new' });
  const isPublished = readInput(env, 'IS_PUBLISHED', { fallback: 'true' }) === 'true';
  const publishedAt = readInput(env, 'PUBLISHED_AT');
  const projectSlug = readInput(env, 'PROJECT_SLUG');
  const apiBaseUrl = readInput(env, 'API_BASE_URL', { fallback: 'https://nitrozen.io/api/v1' }).replace(/\/+$/, '');

  const payload = { title, content, category, is_published: isPublished };
  if (isPublished && publishedAt) {
    payload.published_at = publishedAt;
  }

  return {
    url: `${apiBaseUrl}/projects/${encodeURIComponent(projectId)}/entries`,
    apiKey,
    payload,
    apiBaseUrl,
    projectSlug,
  };
}

function buildOutputs({ entry, apiBaseUrl, projectSlug }) {
  const outputs = { 'entry-id': String(entry.id), 'changelog-url': '' };
  if (projectSlug) {
    const appOrigin = new URL(apiBaseUrl).origin;
    outputs['changelog-url'] = `${appOrigin}/c/${projectSlug}/${entry.id}`;
  }
  return outputs;
}

async function publish(env, fetchImpl) {
  const { url, apiKey, payload, apiBaseUrl, projectSlug } = buildRequest(env);

  const response = await fetchImpl(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const bodyText = await response.text();
  let body;
  try {
    body = bodyText ? JSON.parse(bodyText) : {};
  } catch {
    body = {};
  }

  if (!response.ok) {
    const message = body.message || bodyText || `HTTP ${response.status}`;
    throw new Error(`Nitrozen API returned ${response.status}: ${message}`);
  }

  return buildOutputs({ entry: body.data, apiBaseUrl, projectSlug });
}

module.exports = { InputError, readInput, buildRequest, buildOutputs, publish };
