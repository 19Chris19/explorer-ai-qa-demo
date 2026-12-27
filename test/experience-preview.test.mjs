import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { abortableDelay, createTaskClient } from '../public/task-stream.mjs';

const script = fileURLToPath(new URL('../test-support/experience-preview.mjs', import.meta.url));

test('synthetic experience preview speaks the chat task protocol', { timeout: 16000 }, async t => {
  const proc = spawn(process.execPath, [script, '0', fileURLToPath(new URL('../', import.meta.url))],
    { stdio: ['ignore', 'pipe', 'inherit'] });
  const lines = createInterface({ input: proc.stdout });
  const exited = once(proc, 'exit');
  t.after(async () => { proc.kill(); await exited; });
  const [line] = await Promise.race([once(lines, 'line', { signal: AbortSignal.timeout(1500) }),
    exited.then(([code]) => assert.fail(`Preview exited before listening (${code})`))]);
  const base = line.match(/http:\/\/127\.0\.0\.1:\d+$/u)?.[0];
  assert.ok(base, line);
  const signal = AbortSignal.timeout(15000);
  async function json(path, method = 'GET', body) {
    const response = await fetch(base + path, { method, signal,
      ...(body && { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }) });
    assert.ok(response.ok, `${method} ${path}: ${response.status}`);
    return response.json();
  }
  assert.deepEqual(await json('/__preview/speed?speed=10'), { speed: 10 });
  assert.equal((await json('/api/qa/health')).websiteRelease, 'preview');
  const catalog = await json('/api/qa/chat-capabilities');
  assert.deepEqual(catalog.models.map(model => model.name), ['Hy4.1 flash', 'Hy4', 'DeepSeek-V4.1-Flash', 'GLM-5.3-Flash']);
  assert.ok(catalog.models.every(model => model.modes.quick.webSearch && model.modes.deep.webSearch));
  const { conversations } = await json('/api/qa/conversations');
  assert.equal(conversations.length, 6);
  assert.equal(new Set(conversations.map(item => item.updatedAt)).size, 6);
  for (const item of conversations) {
    const { messages } = await json(`/api/qa/conversations/${item.conversationId}?presentation=chat_v1`);
    assert.equal(messages[0].role, 'user');
    assert.ok(messages.slice(1).some(message => message.complete === true && message.content.includes('模拟内容')));
  }
  const home = await fetch(`${base}/`, { signal });
  assert.match(await home.text(), /<script[^>]+src="\/app\.js"/u);
  await (await fetch(`${base}/task-stream.mjs`, { signal })).body.cancel();

  const sseCursors = new Map();
  const client = createTaskClient({ path: path => base + path, requestTimeoutMs: 1500, heartbeatTimeoutMs: 2000,
    delay: (ms, signal) => abortableDelay(ms / 10, signal),
    fetch(url, options) {
      const parsed = new URL(url);
      const id = parsed.pathname.match(/\/tasks\/([^/]+)\/events$/u)?.[1];
      if (id) {
        if (!sseCursors.has(id)) sseCursors.set(id, []);
        assert.equal(parsed.searchParams.get('presentation'), 'chat_v1');
        sseCursors.get(id).push(Number(parsed.searchParams.get('after')));
      }
      return fetch(url, options);
    } });
  const { conversation: { conversationId } } = await json('/api/qa/conversations', 'POST');
  let id = 0;
  const input = question => ({ question, conversationId, requestId: `request-${++id}` });
  const submit = async (question, extra) => (await client.submit({ ...input(question), ...extra })).task;
  const follow = (task, options) => client.subscribe(task, { ...options, signal });
  const snapshot = async task => (await client.read(task.id, signal)).snapshot.events;
  const phases = view => [...new Set(view.process.map(step => step.phase))];

  let normalText;
  await t.test('normal Markdown and a second turn queued behind it', async () => {
    const task = await submit('3DGS 采集怎么减少重影？', { modelSelection: { modelRef: catalog.models[1].modelRef, mode: 'deep' } });
    let accept;
    const running = new Promise(resolve => { accept = resolve; });
    const completion = follow(task, { onUpdate: view => { if (view.task.status === 'running') accept(); } });
    await Promise.race([running, completion.then(() => assert.fail('Running status was skipped'))]);
    const next = input('短答：怎么固定曝光？');
    const { job } = await client.submit(next, { queue: true });
    assert.equal(job.status, 'queued');
    assert.equal(job.taskId, undefined);
    const queued = `/api/qa/queue/${job.id}`;
    const queueStream = fetch(`${base}${queued}/events?presentation=chat_v1`, { signal }).then(res => res.text());
    assert.equal((await json(`/api/qa/queue?conversationId=${conversationId}`)).queue[0].id, job.id);
    await assert.rejects(client.lookup({ ...next, queue: true }, signal), { code: 'submission_queued' });
    const edited = '短答：怎么设置固定曝光？';
    assert.equal((await json(queued, 'PATCH', { question: edited })).job.question, edited);
    const obsolete = input('要从队列删除的问题');
    const { job: removed } = await client.submit(obsolete, { queue: true });
    assert.equal((await json(`/api/qa/queue/${removed.id}`, 'DELETE')).removed, true);
    await assert.rejects(client.lookup({ ...obsolete, queue: true }, signal), { code: 'submission_cancelled' });
    const view = await completion;
    normalText = view.text;
    assert.equal(view.task.status, 'succeeded');
    assert.ok(normalText.length >= 900 && normalText.length <= 1100, `length ${normalText.length}`);
    for (const marker of ['模拟内容', '## ', '**', '\n- ', '@context-ref', '| --- |', '```python']) assert.ok(normalText.includes(marker), marker);
    assert.deepEqual(phases(view), ['knowledge', 'answer']);
    assert.equal(view.sourceCount, 9);
    assert.equal(view.citationMap['context:101'].type, 'knowledge');
    assert.equal(view.suggestions.length, 3);
    assert.equal(view.done.source_count, 9);
    assert.equal(view.done.knowledge_source_count, 9);
    assert.ok(view.done.timing.elapsed_ms > 0);
    assert.deepEqual([view.done.modelSelection.name, view.done.modelSelection.mode], [catalog.models[1].name, 'deep']);
    const events = await snapshot(task);
    assert.deepEqual(events.filter(row => row.event === 'sources').map(row => row.data.sourceCount), [6, 9]);
    const knowledge = events.findIndex(row => row.event === 'process' && row.data.phase === 'knowledge');
    assert.equal(events[knowledge].data.status, 'completed');
    assert.equal(events[knowledge - 1].event, 'sources');
    assert.ok(knowledge < events.findIndex(row => row.event === 'delta'));
    const normalBursts = events.filter(row => row.event === 'delta').map(row => row.data.text.length);
    assert.ok(normalBursts.length > 10 && Math.max(...normalBursts) <= 60);
    assert.deepEqual(events.slice(-2).map(row => row.event), ['done', 'task.status']);

    assert.match(await queueStream, /event: queue\.status\ndata: \{"status":"running","taskId":"preview-task-\d+"/u);
    const second = await client.lookup({ ...next, queue: true }, signal);
    const short = await follow(second);
    assert.equal(second.question, edited);
    assert.ok(second.startedAt >= (await client.read(task.id, signal)).task.trace.terminalAt);
    assert.equal(short.task.status, 'succeeded');
    assert.equal(short.text, '模拟内容：拍摄 3DGS 素材时，固定曝光并让相邻机位保留充分重叠。');
    assert.equal((await snapshot(second)).filter(row => row.event === 'delta').length, 1);
    assert.deepEqual((await json(`/api/qa/queue?conversationId=${conversationId}`)).queue, []);
    const history = await json(`/api/qa/conversations/${conversationId}?presentation=chat_v1`);
    assert.deepEqual(history.messages.filter(message => message.role === 'assistant').map(message => message.content), [normalText, short.text]);
  });

  await t.test('slow task remains queued before running and delays the first text', async () => {
    const start = performance.now();
    let running, first;
    const task = await submit('慢：按阶段介绍重建');
    assert.equal(task.status, 'queued');
    const view = await follow(task, { onUpdate: value => {
      if (value.task.status === 'running') running ??= performance.now() - start;
      if (value.text) first ??= performance.now() - start;
    } });
    assert.ok(running >= 280 && first >= 1350 && first - running >= 1000, `running at ${running}, first text at ${first}`);
    assert.equal(view.task.status, 'succeeded');
    assert.equal(view.text, normalText);
  });

  await t.test('web evidence round-trips through a chat_v1 citation and the raw source list', async () => {
    const task = await submit('联网：找一份采集检查表');
    const view = await follow(task);
    assert.equal(view.task.status, 'succeeded');
    assert.deepEqual(phases(view), ['knowledge', 'web', 'answer']);
    assert.match(view.text, /@index-ref\?id=202/u);
    const source = view.citationMap['index:202'].sources[0];
    assert.equal(new URL(source.url).hostname, 'example.com');
    assert.match(source.sourceId, /^[a-f0-9]{64}$/u);
    assert.equal(view.done.web_source_count, 6);
    assert.equal(view.sourceCount, 15);
    const raw = await json(`/api/qa/tasks/${task.id}`);
    const batches = raw.snapshot.events.filter(row => row.event === 'sources');
    assert.deepEqual(batches.map(row => row.data.sourceCount), [6, 9, 11, 15]);
    assert.equal(batches[2].data.sources[9].url, source.url);
    const webPhase = raw.snapshot.events.filter(row => row.event === 'process' && row.data.phase === 'web');
    assert.deepEqual(webPhase.map(row => row.data.status), ['completed']);
    assert.equal(webPhase[0].id, batches[2].id + 1);
    assert.notEqual((await json('/api/qa/source-preview')).status, 'ready');
  });

  await t.test('long answer includes wide rows, long code, and larger bursts', async () => {
    const task = await submit('长文：完整验收手册');
    const view = await follow(task);
    assert.equal(view.task.status, 'succeeded');
    assert.ok(view.text.length >= 4500 && view.text.length <= 5600, `length ${view.text.length}`);
    assert.match(view.text, /\| 检查项目.*\| 负责人交接说明 \|/u);
    assert.match(view.text, /def review_sequence/u);
    const bursts = (await snapshot(task)).filter(row => row.event === 'delta').map(row => row.data.text.length);
    assert.equal(Math.max(...bursts), 200);
  });

  await t.test('failure retains partial text and has no done event', async () => {
    const task = await submit('失败：模拟中断');
    const view = await follow(task);
    assert.equal(view.task.status, 'failed');
    assert.ok(view.error && view.text.length && normalText.startsWith(view.text));
    assert.equal(view.done, null);
  });

  await t.test('two socket closures resume with increasing after cursors and exact final text', async () => {
    const task = await submit('断线：恢复正文');
    const connections = [];
    const view = await follow(task, { onConnection: value => connections.push(value) });
    assert.equal(view.task.status, 'succeeded');
    assert.equal(view.text, normalText);
    assert.deepEqual(connections, ['connected', 'reconnecting', 'connected', 'reconnecting', 'connected']);
    const [initial, first, second] = sseCursors.get(task.id);
    assert.equal(initial, 0);
    assert.ok(first > 0 && second > first);
    assert.equal((await json('/__preview/status')).disconnects, 2);
  });

  await t.test('DELETE settles an in-flight answer without any later deltas', async () => {
    const task = await submit('停止：用户取消演示');
    let stopped;
    const view = await follow(task, { onUpdate: current => {
      if (current.text && !stopped) stopped = client.cancel(task.id, signal);
    } });
    assert.equal((await stopped).task.status, 'cancelled');
    assert.equal(view.task.status, 'cancelled');
    assert.ok(view.text.length && normalText.startsWith(view.text));
    assert.equal(view.done, null);
    assert.equal((await snapshot(task)).at(-1).data.status, 'cancelled');
    assert.equal((await json('/__preview/status')).pending, 0);
  });
});
