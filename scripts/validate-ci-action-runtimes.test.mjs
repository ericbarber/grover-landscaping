import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const workflowUrl = new URL('../.github/workflows/ci.yml', import.meta.url);

test('the production image uses the supported Node 24 Docker action majors', async () => {
  const workflow = await readFile(workflowUrl, 'utf8');
  const actions = workflow.matchAll(
    /^\s+(?:- )?uses: (docker\/(?:setup-buildx|build-push)-action@\S+)/gm,
  );
  assert.deepEqual(
    Array.from(actions, ([, action]) => action),
    ['docker/setup-buildx-action@v4', 'docker/build-push-action@v7'],
  );
});

test('all seven CI jobs use the reviewed Ubuntu 24.04 runner image', async () => {
  const workflow = await readFile(workflowUrl, 'utf8');
  const runners = workflow.matchAll(/^    runs-on: (.+)$/gm);
  assert.deepEqual(
    Array.from(runners, ([, image]) => image),
    Array(7).fill('ubuntu-24.04'),
  );
});
