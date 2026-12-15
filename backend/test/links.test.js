import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createApp } from '../src/app.js';

async function makeTestDirectory(t) {
  const directory = await mkdtemp(join(tmpdir(), 'linkforge-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

async function startApp(t, options) {
  const app = createApp({ frontendDir: null, ...options });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');

  async function close() {
    if (server.listening) {
      await new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
      });
    }
  }

  t.after(close);
  return { origin: `http://127.0.0.1:${server.address().port}`, close };
}

async function setup(t, options = {}) {
  const directory = await makeTestDirectory(t);
  const dataFile = join(directory, 'links.json');
  const server = await startApp(t, { dataFile, ...options });
  return { ...server, dataFile };
}

function createLink(origin, body) {
  return fetch(`${origin}/api/links`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function getLink(origin, code) {
  return fetch(`${origin}/${code}`, { redirect: 'manual' });
}

function deleteLink(origin, code, token) {
  return fetch(`${origin}/api/links/${code}`, {
    method: 'DELETE',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

async function assertError(response, status) {
  assert.equal(response.status, status);
  const { error } = await response.json();
  assert.equal(typeof error, 'string');
  assert.ok(error.trim());
}

test('reports API health', async (t) => {
  const { origin } = await setup(t);
  const response = await fetch(`${origin}/api/health`);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok' });
});

test('creates a short link and redirects to the original destination', async (t) => {
  const { origin } = await setup(t);
  const url = 'https://example.com/articles/url-shortening?source=linkforge#overview';
  const response = await createLink(origin, { url });

  assert.equal(response.status, 201);
  const link = await response.json();
  assert.match(link.code, /^[A-Za-z0-9_-]{3,32}$/);
  assert.equal(link.url, url);
  assert.equal(link.shortUrl, `${origin}/${link.code}`);

  const redirect = await fetch(link.shortUrl, { redirect: 'manual' });
  assert.equal(redirect.status, 302);
  assert.equal(redirect.headers.get('Location'), url);
});

test('uses the configured public origin in short URLs', async (t) => {
  const { origin } = await setup(t, { publicBaseUrl: 'https://short.example/' });
  const url = 'http://example.com/path';
  const response = await createLink(origin, { url, alias: 'Docs_2026-v1' });

  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), {
    code: 'Docs_2026-v1',
    url,
    shortUrl: 'https://short.example/Docs_2026-v1',
  });
  await assertError(await getLink(origin, 'docs_2026-v1'), 404);
});

test('returns a JSON 404 for an unknown short code', async (t) => {
  const { origin } = await setup(t);

  await assertError(await getLink(origin, 'unknown-code'), 404);
});

test('rejects missing URLs, unsupported destinations, and invalid or reserved aliases', async (t) => {
  const { origin } = await setup(t);
  const validUrl = 'https://example.com/path';
  const invalidBodies = [
    {},
    { url: 123 },
    { url: '/relative/path' },
    { url: 'https:example.com' },
    { url: 'ftp://example.com/path' },
    { url: 'javascript:alert(1)' },
    { url: 'https://name:password@example.com/path' },
    { url: validUrl, alias: 'ab' },
    { url: validUrl, alias: 'a'.repeat(33) },
    { url: validUrl, alias: 'my/alias' },
    { url: validUrl, alias: 'my alias' },
    { url: validUrl, alias: 'Api' },
    { url: validUrl, alias: 'ASSETS' },
  ];

  for (const body of invalidBodies) {
    await assertError(await createLink(origin, body), 400);
  }
});

test('returns a JSON 400 for malformed JSON', async (t) => {
  const { origin } = await setup(t);
  const response = await fetch(`${origin}/api/links`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"url":',
  });

  await assertError(response, 400);
});

test('returns a JSON 413 for a request body over the API limit', async (t) => {
  const { origin } = await setup(t);
  const response = await createLink(origin, {
    url: `https://example.com/${'x'.repeat(16 * 1024)}`,
  });

  await assertError(response, 413);
});

test('resolves concurrent claims for an alias without changing its destination', async (t) => {
  const { origin } = await setup(t);
  const alias = 'release-notes';
  const firstUrl = 'https://example.com/first';
  const secondUrl = 'https://example.com/second';
  const responses = await Promise.all([
    createLink(origin, { url: firstUrl, alias }),
    createLink(origin, { url: secondUrl, alias }),
  ]);
  const [created, conflict] = responses.sort((a, b) => a.status - b.status);

  assert.equal(created.status, 201);
  const link = await created.json();
  assert.equal(link.code, alias);
  assert.ok([firstUrl, secondUrl].includes(link.url));
  await assertError(conflict, 409);

  const redirect = await getLink(origin, alias);
  assert.equal(redirect.status, 302);
  assert.equal(redirect.headers.get('Location'), link.url);
});

test('persists concurrent generated links across app restarts', async (t) => {
  const { origin, dataFile, close } = await setup(t);
  const urls = Array.from({ length: 10 }, (_, index) => `https://example.com/page/${index}`);
  const links = await Promise.all(urls.map(async (url) => {
    const response = await createLink(origin, { url });
    assert.equal(response.status, 201);
    const link = await response.json();
    assert.equal(link.url, url);
    return link;
  }));
  assert.equal(new Set(links.map((link) => link.code)).size, links.length);
  await close();

  const restarted = await startApp(t, { dataFile });
  for (const link of links) {
    const redirect = await getLink(restarted.origin, link.code);
    assert.equal(redirect.status, 302);
    assert.equal(redirect.headers.get('Location'), link.url);
  }
});

test('disables link deletion when no operator token is configured', async (t) => {
  const { origin } = await setup(t);
  const created = await createLink(origin, { url: 'https://example.com/keep', alias: 'keep-me' });
  assert.equal(created.status, 201);

  await assertError(await deleteLink(origin, 'keep-me', 'some-token'), 404);
  assert.equal((await getLink(origin, 'keep-me')).status, 302);
});

test('requires a valid deletion token and validates the short code', async (t) => {
  const linkDeleteToken = 'test-operator-token';
  const { origin } = await setup(t, { linkDeleteToken });
  const created = await createLink(origin, { url: 'https://example.com/keep', alias: 'keep-me' });
  assert.equal(created.status, 201);

  for (const token of [undefined, 'incorrect-token']) {
    const response = await deleteLink(origin, 'keep-me', token);
    assert.equal(response.headers.get('WWW-Authenticate'), 'Bearer');
    await assertError(response, 401);
  }
  await assertError(await deleteLink(origin, 'ab', linkDeleteToken), 400);
  assert.equal((await getLink(origin, 'keep-me')).status, 302);
});

test('persistently deletes one saved link while preserving concurrent creations', async (t) => {
  const linkDeleteToken = 'test-operator-token';
  const { origin, dataFile, close } = await setup(t, { linkDeleteToken });
  const retainedUrl = 'https://example.com/keep';
  const newUrl = 'https://example.com/new';
  await writeFile(dataFile, JSON.stringify({
    'remove-me': 'https://example.com/remove',
    'keep-me': retainedUrl,
  }), 'utf8');

  const [first, second, created] = await Promise.all([
    deleteLink(origin, 'remove-me', linkDeleteToken),
    deleteLink(origin, 'remove-me', linkDeleteToken),
    createLink(origin, { url: newUrl, alias: 'new-link' }),
  ]);
  const [deleted, missing] = [first, second].sort((a, b) => a.status - b.status);
  assert.equal(deleted.status, 204);
  assert.equal(await deleted.text(), '');
  await assertError(missing, 404);
  assert.equal(created.status, 201);
  await assertError(await getLink(origin, 'remove-me'), 404);
  await close();

  const restarted = await startApp(t, { dataFile });
  await assertError(await getLink(restarted.origin, 'remove-me'), 404);
  for (const [code, url] of [['keep-me', retainedUrl], ['new-link', newUrl]]) {
    const redirect = await getLink(restarted.origin, code);
    assert.equal(redirect.status, 302);
    assert.equal(redirect.headers.get('Location'), url);
  }
});

test('preserves a malformed data file when creating a link fails', async (t) => {
  const { origin, dataFile } = await setup(t);
  const brokenJson = '{"saved-link":';
  await writeFile(dataFile, brokenJson, 'utf8');
  t.mock.method(console, 'error', () => {});

  const response = await createLink(origin, { url: 'https://example.com/new' });

  await assertError(response, 500);
  assert.equal(await readFile(dataFile, 'utf8'), brokenJson);
});

test('serves the built frontend alongside the API and short links', async (t) => {
  const directory = await makeTestDirectory(t);
  const frontendDir = join(directory, 'dist');
  const dataFile = join(directory, 'links.json');
  await mkdir(join(frontendDir, 'assets'), { recursive: true });
  await writeFile(join(frontendDir, 'index.html'), '<h1>Linkforge</h1>');
  await writeFile(join(frontendDir, 'assets', 'app.css'), 'body { color: navy; }');
  const { origin } = await startApp(t, { dataFile, frontendDir });

  const index = await fetch(origin);
  assert.equal(index.status, 200);
  assert.match(index.headers.get('Content-Type'), /^text\/html/);
  assert.equal(await index.text(), '<h1>Linkforge</h1>');

  const stylesheet = await fetch(`${origin}/assets/app.css`);
  assert.equal(stylesheet.status, 200);
  assert.equal(await stylesheet.text(), 'body { color: navy; }');

  const url = 'https://example.com/reference';
  const created = await createLink(origin, { url, alias: 'reference' });
  assert.equal(created.status, 201);
  const { shortUrl } = await created.json();
  const redirect = await fetch(shortUrl, { redirect: 'manual' });
  assert.equal(redirect.status, 302);
  assert.equal(redirect.headers.get('Location'), url);

  await assertError(await getLink(origin, 'missing'), 404);
});
