// Loopback design fixture. All conversations, evidence, and task execution are synthetic.
import { statSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createStaticResponder } from '../static-assets.mjs';
import presentation from '../chat-presentation.cjs';

const checkout = fileURLToPath(new URL('../', import.meta.url));
const root = resolve(process.argv[3] || process.env.PREVIEW_ROOT || checkout);
const registry = pathToFileURL(resolve(root, 'public-static-files.mjs'));
const conversations = new Map();
const tasks = new Map();
const jobs = new Map();
const counters = { submissions: 0, subscriptions: 0, resumptions: 0, disconnects: 0, cancellations: 0, queued: 0 };
const terminal = new Set(['succeeded', 'failed', 'cancelled']);
let speed = 1;
let active;
let nextConversation = 0;

const models = [
  // The official picker's built-in models, in its order. Every real one offers both modes and web search.
  ['Hy4.1 flash', true], ['Hy4'], ['DeepSeek-V4.1-Flash'], ['GLM-5.3-Flash'],
].map(([name, isNew = false], index) => ({ name, isNew, modelRef: String(index + 1).repeat(64),
  modes: { quick: { webSearch: true }, deep: { webSearch: true } } }));
const defaultSelection = { modelRef: models[2].modelRef, mode: 'quick' };
const capabilities = { enabled: true, legacy: false, models, defaultSelection };
const suggestions = ['如何用相机轨迹定位重影？', '反光和透明材质该怎么拍？', '怎么比较两个 3DGS 训练版本？'];
const knowledge = { type: 'knowledge', title: '模拟采集与验收手册' };
const page = (site, title, snippet) => ({ type: 'web', title: `模拟网页 · ${title}`, url: `https://${site}/3dgs/${encodeURIComponent(title)}`, snippet });
const web = page('example.com', '多视角重建检查表', '检查相机覆盖、曝光一致性、边缘漂浮与新视角闪烁。');
const webMore = [page('capture.example.org', '室内环拍路线', '先平视一圈，再俯拍一圈，转角处加密。'), page('docs.example.net', '曝光与白平衡锁定', '拍摄途中保持同一组参数。'),
  page('lab.example.edu', '透明边缘的闪烁记录', ''), page('render.example.io', '播放预算与裁剪', '以实际播放设备为准。'), page('forum.example.info', '栏杆与细线讨论', '')];
const answer = `> 模拟内容 · 3D Gaussian Splatting（3DGS）采集与诊断示例

## 先让相机轨迹可靠

重影和漂浮点往往从采集阶段就埋下了。先沿物体走一圈拍摄平视图，再补一圈俯视图。每走一小步，让画面里保留上一张的大部分特征，同时把遮挡边缘逐步露出来。锁定曝光和白平衡，有助于避免模型把同一面墙学成几种颜色。[1](@context-ref?id=101)[2](@context-ref?id=102)

- **补视角。** 门框、桌腿和细栏杆容易被挡住，分别从两侧斜拍。平面墙要带上角点、踢脚线或邻近纹理，让相机位姿有足够约束。[3](@context-ref?id=103)
- **查原片。** 删除有明显拖影的照片前，先确认删掉它不会切断相邻视角[1](@context-ref?id=101)。玻璃、镜面和移动的人先标记为高风险区域，比较遮罩前后的结果。
- **留测试视角。** 将几个侧后方机位保留到验收，尽量让训练图和验收图覆盖同一片空间。只看训练视角容易漏掉沿视线拉长的高斯点。[4](@context-ref?id=104)

## 用症状缩小排查范围

| 画面症状 | 优先检查 | 下一步 |
| --- | --- | --- |
| 边缘有双线 | 相机轨迹是否跳变 | 补过渡机位，重跑位姿 |
| 背景有浮点 | 遮挡、反光与远景覆盖 | 屏蔽干扰区域后对照 |
| 转场时纹理闪烁 | 曝光差异和视角跨度 | 固定曝光并加密机位 [1](@context-ref?id=101) |

将诊断步骤固定下来，便于比较两次重建。下面的伪代码以留出的机位生成预览，把轮廓与漂浮区域另存为验收图。

\`\`\`python
for view in holdout_views:
    frame = render(scene, view)
    flags = inspect(frame, checks=["silhouette", "floaters"])
    save_review(view.id, frame, flags)
\`\`\`

最后顺着留出的轨迹看一次连续视频，再对照静帧。记录问题第一次出现的机位和方向，每次只改一个采集或训练变量。这样，下一轮就能判断改善来自补拍、遮罩调整还是位姿修正。`;
const webAppendix = '\n\n### 联网交叉检查\n\n模拟网页的检查表建议用横向移动的相机轨迹复看细线和透明边缘，记录闪烁开始与结束的位置。[5](@index-ref?id=202) 拍摄途中保持同一组曝光参数[6](@index-ref?id=203)，转角处加密机位[7](@index-ref?id=204)。最后以实际播放设备为准调整点数。[5](@index-ref?id=202)';
const shortAnswer = '模拟内容：拍摄 3DGS 素材时，固定曝光并让相邻机位保留充分重叠。';
const checks = [
  ['原片清晰度', '选取画面边缘和中心的纹理作对照，检查拖影方向是否一致', '保留相邻机位后再移除模糊图'],
  ['相机位姿', '沿时间查看相机中心，逐帧核对突然折返和跨层的轨迹', '在断点附近补拍带有共同特征的过渡帧'],
  ['表面反光', '在转角前后比较高亮位置，把随视角移动的亮斑标成单独区域', '以固定遮罩和无掩膜两组配置对照'],
  ['远景漂浮', '沿平行于背景的路径横移，记录浮点和实际墙面产生的视差', '增加斜向覆盖并检查背景遮罩'],
  ['细部轮廓', '沿栏杆走过不同遮挡关系的两个机位，逐帧看边缘有无双层', '在边缘外侧补角度跨度较小的照片'],
  ['色彩一致性', '挑同一块漫反射表面，对照不同环采高度下的颜色和亮度', '检查自动曝光和白平衡是否在拍摄途中改变'],
  ['空白墙面', '查看这面墙是否从多个机位与墙角或地脚线同时入镜', '补带稳定纹理的斜视角并复查位姿'],
  ['近裁剪', '按交付路径接近物体，检查边缘是否在固定距离突然消失', '分别核对相机裁剪面和场景范围'],
  ['播放预算', '在目标分辨率下录制轨迹，记录最慢的转角和最大显存占用', '以实际播放设备为准调整点数和分辨率'],
  ['导出复验', '用相同相机和色彩设置加载导出前后的结果，比较轮廓和亮度', '将两个版本的验收图和配置写入同一记录'],
];
const longAppendix = `\n\n## 逐项验收手册

同一条验收轨迹分别输出静帧、低速视频和诊断数据。室内场景先选靠近遮挡的路径，室外场景先选从近景切到远景的路径。以下每一项都配一组对照机位，便于下一轮复拍重做相同检查。

${checks.map(([title, observe, action], index) => `### ${index + 1}. ${title}

${observe}。固定分辨率和视场角，把问题区域裁成相同大小，记录异常出现的机位及持续范围。

**处置。** ${action}。用原机位重放，把异常最明显的一帧和修正结果并排保存，再沿第二段轨迹复验。`).join('\n\n')}

## 宽表交付记录

| 检查项目 | 验收机位与移动方向 | 输入原片的观察情况 | 渲染结果的定位方法 | 首轮修正操作 | 候选版本复验通过条件 | 需保留的证据 | 负责人交接说明 |
| --- | --- | --- | --- | --- | --- | --- | --- |
${checks.map(([title, observe, action], index) => `| ${title} | 路径 ${index + 1}，从遮挡侧向开阔侧横移 | ${observe} | 并排比较连续三帧中的轮廓位置 | ${action} | 固定测试机位上连续播放，异常区域稳定 | 原片、轨迹、问题截图及训练配置 | 保存复测机位与两次构建编号 |`).join('\n')}

## 导出验收清单

\`\`\`python
from dataclasses import dataclass, asdict
from pathlib import Path
import json


@dataclass
class Review:
    camera: str
    checks: dict[str, float]
    frames: list[str]
    followup: bool


def review_sequence(scene, cameras, output: Path, thresholds):
    output.mkdir(parents=True, exist_ok=True)
    reviews = []
    for camera in cameras:
        sample_dir = output / camera.id
        sample_dir.mkdir(exist_ok=True)
        frames = []
        for offset in (-1, 0, 1):
            pose = offset_camera(camera, lateral_steps=offset)
            frame = render(scene, pose, color_space="linear", resolution=(1920, 1080))
            path = sample_dir / f"view_{offset:+d}.png"
            save_image(path, frame)
            frames.append(str(path.relative_to(output)))
        scores = measure_consistency(output, frames, camera.roi)
        followup = any(scores[name] > limit for name, limit in thresholds.items())
        reviews.append(Review(camera.id, scores, frames, followup))
    report = [asdict(row) for row in reviews]
    destination = output / "review.json"
    destination.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return report
\`\`\`

验收时先看标记为复核的路径，再抽查未触发阈值的路径。对镜面等难以稳定重建的区域单独记录使用限制。`;

const send = (res, data, code = 200) => {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
};
const pack = ({ id, event, data }) => `${id ? `id: ${id}\n` : ''}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
const projected = row => ({ ...row, data: presentation.projectData(row.event, row.data) });
const beginStream = res => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
  res.write(': preview\n\n');
};
function follow(subscribers, res, project = row => row) {
  const write = row => res.write(pack(project(row)));
  write.end = () => res.end();
  subscribers.add(write);
  res.on('close', () => subscribers.delete(write));
  return write;
}
function endStreams(subscribers) {
  for (const write of subscribers) write.end();
  subscribers.clear();
}
const emit = (row, event, data) => {
  const packet = { id: ++row.task.lastEventId, event, data };
  row.events.push(packet);
  for (const write of row.subscribers) write(packet);
  for (const write of row.job?.subscribers || []) write(packet);
};
const queueStatus = job => ({ event: 'queue.status', data: { status: job.info.status,
  ...(job.info.status === 'running' ? { taskId: job.info.taskId, question: job.info.question } : {}) } });
const phase = (row, name, status) => {
  row.phase = status === 'running' ? name : null;
  emit(row, 'process', presentation.processStep({ phase: name, status }));
};
function settle(row, status) {
  if (terminal.has(row.task.status)) return;
  row.controller.abort();
  if (row.phase) phase(row, row.phase, status === 'succeeded' ? 'completed' : status);
  row.task.status = status;
  row.task.trace = { ...row.task.trace, terminalAt: Date.now() };
  emit(row, 'task.status', { status });
  endStreams(row.subscribers);
  if (row.job) {
    row.job.info.status = status === 'succeeded' ? 'complete' : status;
    endStreams(row.job.subscribers);
  }
  if (active === row) active = null;
  startNext();
}

async function rotateStream(row, wait) {
  if (!row.subscribers.size) return;
  counters.disconnects++;
  endStreams(row.subscribers);
  // Give the real client's snapshot-first retry time to reopen before producing the next burst.
  const resumed = new Promise(resolveResume => { row.resume = resolveResume; });
  try { await Promise.race([resumed, wait(12000)]); }
  finally { row.resume = null; }
}

async function run(row) {
  const { task } = row;
  const scenario = ['慢', '联网', '长文', '短', '失败', '断线'].find(word => task.question.includes(word)) || 'normal';
  const useWeb = task.sourceIntent === 'web' || scenario === '联网';
  if (useWeb) task.sourceIntent = 'web';
  const isShort = scenario === '短';
  const wait = ms => sleep(ms / speed, undefined, { signal: row.controller.signal });
  await wait(scenario === '慢' ? 3000 : 1200);
  task.status = 'running';
  task.startedAt = Date.now();
  task.trace = { dispatchedAt: task.startedAt };
  if (row.job) {
    row.job.info.status = 'running';
    row.job.info.taskId = task.id;
    for (const write of row.job.subscribers) write(queueStatus(row.job));
  }
  emit(row, 'task.status', { status: 'running' });
  // Like the real service: nothing announces a search in progress. A phase appears,
  // already completed, with its first batch of sources; later batches only grow the totals.
  await wait(scenario === '慢' ? 8000 : 3600);
  const sources = [];
  const citationMap = {};
  const arrive = (items, map) => { sources.push(...items); Object.assign(citationMap, map); emit(row, 'sources', { sources: [...sources], sourceCount: sources.length, citationMap: { ...citationMap } }); };
  const known = numbers => Object.fromEntries(numbers.map(number => [`context:10${number}`, { type: 'knowledge', displayNumbers: [String(number)] }]));
  const linked = (id, number, source) => ({ [`index:${id}`]: { type: 'web', displayNumbers: [String(number)], sources: [source] } });
  if (!isShort) { arrive(Array(6).fill(knowledge), known([1, 2])); emit(row, 'process', presentation.processStep({ phase: 'knowledge', status: 'completed' })); await wait(500); arrive(Array(3).fill(knowledge), known([3, 4])); }
  if (useWeb) {
    await wait(700);
    arrive([web, webMore[0]], { ...linked(202, 5, web), ...linked(204, 7, webMore[0]) });
    emit(row, 'process', presentation.processStep({ phase: 'web', status: 'completed' }));
    await wait(700);
    arrive(webMore.slice(1), { ...linked(203, 6, webMore[1]), ...linked(205, 8, webMore[2]), ...linked(206, 9, webMore[3]), ...linked(207, 10, webMore[4]) });
  }
  await wait(scenario === '慢' ? 3000 : 1100);
  phase(row, 'answer', 'running');
  const content = (isShort ? (useWeb ? shortAnswer.replace('。', '[1](@index-ref?id=202)。') : shortAnswer) : answer) + (useWeb && !isShort ? webAppendix : '')
    + (scenario === '长文' ? longAppendix : '');
  const sizes = scenario === '长文' ? [48, 125, 72, 200, 91, 149, 59] : [22, 8, 48, 13, 60, 35, 9, 53, 28, 42];
  const gaps = [85, 140, 40, 260, 95, 600, 65, 130, 320, 75];
  for (let offset = 0, burst = 0; offset < content.length; burst++) {
    const text = content.slice(offset, offset + (isShort ? content.length : sizes[burst % sizes.length]));
    emit(row, 'delta', { text });
    offset += text.length;
    if (scenario === '断线' && [2, 7].includes(burst)) await rotateStream(row, wait);
    if (scenario === '失败' && burst === 5) {
      emit(row, 'error', { error: '模拟中断：本轮回答未完整生成。', code: 'preview_failure' });
      settle(row, 'failed');
      return;
    }
    if (offset < content.length) await wait(gaps[burst % gaps.length]);
  }
  phase(row, 'answer', 'completed');
  const done = {
    conversationId: task.conversationId, requestId: task.requestId, complete: true,
    source_count: sources.length, knowledge_source_count: isShort ? 0 : 9, web_source_count: useWeb ? 6 : 0,
    answer_basis: useWeb ? (isShort ? 'web' : 'mixed') : isShort ? 'agent_general' : 'knowledge',
    ...(useWeb ? { source_intent: 'web_requested', webEvidenceStatus: 'verified', webEvidence: true } : {}),
    citationMap, suggestions, modelSelection: task.modelSelection,
    timing: { elapsed_ms: Date.now() - task.startedAt, queue_wait_ms: task.startedAt - task.createdAt },
  };
  emit(row, 'suggestions', { suggestions });
  emit(row, 'done', done);
  const conversation = conversations.get(task.conversationId);
  conversation.updatedAt = Date.now();
  conversation.messages.push(
    { role: 'user', content: task.question, taskId: task.id, createdAt: task.createdAt },
    { role: 'assistant', content, taskId: task.id, createdAt: conversation.updatedAt, ...done, sources,
      sourceCount: sources.length, process: row.events.filter(event => event.event === 'process').map(event => event.data) },
  );
  settle(row, 'succeeded');
}

function startNext() {
  if (active) return;
  const row = [...tasks.values()].find(({ task }) => task.status === 'queued');
  if (!row) return;
  active = row;
  void run(row).catch(error => {
    if (error.name === 'AbortError') return;
    console.error(error);
    emit(row, 'error', { error: '模拟任务运行失败。' });
    settle(row, 'failed');
  });
}

function newConversation(title = '新对话', updatedAt = Date.now()) {
  const conversation = { conversationId: `preview-conversation-${++nextConversation}`, title, updatedAt, messages: [] };
  conversations.set(conversation.conversationId, conversation);
  return conversation;
}
const summary = ({ messages, ...conversation }) => conversation;
const seed = [
  ['雨后街巷的反光怎么处理？', '选阴天复拍一组作对照，再用玻璃和积水的遮罩试训，比较同一路径上的漂浮点。', 0],
  ['手机环拍一张书桌', '先绕桌面拍一圈平视，再抬高补拍桌面。桌脚至少保留两侧连续机位。', 1],
  ['走廊重建出现双层门框', '检查转角的位姿有没有跳变，再补上门框两侧都能看到的过渡照片。', 3],
  ['保留视角的验收办法', '留出斜向经过遮挡边缘的机位，交替看静帧和连续轨迹。', 7],
  ['移动端场景如何控制体积？', '先测目标设备的帧率和显存峰值，再逐步减少远景点数，每轮都复验近景轮廓。', 12],
  ['展厅漫游第一轮交付', '输出相同视场角的对照视频，并把采集轨迹、导出配置和复测图放在同一份记录里。', 25],
];
for (const [question, content, days] of seed) {
  const conversation = newConversation(question, Date.now() - days * 86400000);
  conversation.messages.push({ role: 'user', content: question, createdAt: conversation.updatedAt - 8500 },
    { role: 'assistant', content: (days === 7 ? answer : `模拟内容：${content}`), createdAt: conversation.updatedAt,
      complete: true, modelSelection: { ...defaultSelection, name: models[2].name },
      ...(days === 7 ? { sourceCount: 9, citationMap: Object.fromEntries([1, 2, 3, 4].map(number => [`context:10${number}`, { type: 'knowledge', displayNumbers: [String(number)] }])), suggestions } : {}) });
  if (days === 3) conversation.messages.push(
    { role: 'user', content: '如果房间不能补拍呢？', createdAt: conversation.updatedAt - 3500 },
    { role: 'assistant', content: '模拟内容：先筛除低置信度位姿，再分别对照删帧前后的覆盖范围。',
      complete: true, createdAt: conversation.updatedAt });
}

async function readInput(req) {
  let body = '';
  for await (const chunk of req.setEncoding('utf8')) {
    body += chunk;
    if (body.length > 16000) return null;
  }
  try { return JSON.parse(body); } catch { return null; }
}
const validQuestion = value => typeof value === 'string' && Boolean(value.trim()) && value.length <= 2000;
const jobVisible = job => ['queued', 'running'].includes(job.info.status);
async function submit(req, res, queue) {
  const input = await readInput(req);
  if (!validQuestion(input?.question) || typeof input.requestId !== 'string' || !input.requestId) return send(res, {}, 400);
  const conversation = conversations.get(input.conversationId);
  if (!conversation) return send(res, {}, 404);
  const existing = [...tasks.values()].find(({ task }) => task.requestId === input.requestId);
  if (existing) {
    if (existing.task.conversationId !== input.conversationId || existing.task.question !== input.question.trim()
      || Boolean(existing.job) !== queue) return send(res, {}, 409);
    return send(res, queue ? { job: existing.job.info, repeated: true } : { task: existing.task }, 202);
  }
  const selection = input.modelSelection ?? defaultSelection;
  const model = models.find(item => item.modelRef === selection.modelRef);
  if (!model?.modes[selection.mode] || (input.sourceIntent === 'web' && !model.modes[selection.mode].webSearch)) return send(res, {}, 400);
  const task = { id: `preview-task-${++counters.submissions}`, requestId: input.requestId, conversationId: input.conversationId,
    question: input.question.trim(), sourceIntent: input.sourceIntent === 'web' || input.question.includes('联网') ? 'web' : '',
    modelSelection: { modelRef: model.modelRef, mode: selection.mode, name: model.name, kernelVersion: 'imapy_chat_v1', reported: null },
    status: 'queued', lastEventId: 0, createdAt: Date.now() };
  const row = { task, events: [], subscribers: new Set(), controller: new AbortController() };
  if (!conversation.messages.length && conversation.title === '新对话') conversation.title = task.question.slice(0, 48);
  if (active) counters.queued++;
  if (queue) {
    const { id, question, conversationId, requestId, sourceIntent, status, createdAt } = task;
    row.job = { info: { id: `preview-job-${id}`, question, conversationId, requestId, sourceIntent, status, createdAt,
      ...(input.modelSelection ? { modelSelection: selection } : {}) }, row, subscribers: new Set() };
    jobs.set(row.job.info.id, row.job);
  }
  tasks.set(task.id, row);
  startNext();
  return send(res, row.job ? { job: row.job.info, repeated: false } : { task }, 202);
}

function cancel(row) {
  if (!terminal.has(row.task.status)) counters.cancellations++;
  settle(row, 'cancelled');
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    const { pathname: path, searchParams: params } = url;
    const { method } = req;
    const chat = params.get('presentation') === 'chat_v1';
    if (method === 'GET' && path === '/__preview/speed') {
      const value = Number(params.get('speed'));
      if (params.has('speed') && !(value >= 0.25 && value <= 10)) return send(res, { speed }, 400);
      if (params.has('speed')) speed = value;
      return send(res, { speed });
    }
    if (method === 'GET' && path === '/__preview/status') return send(res, { ...counters, speed,
      running: Number(active?.task.status === 'running'), pending: [...tasks.values()].filter(row => row !== active && row.task.status === 'queued').length });
    const route = path.match(/^\/api\/qa\/(tasks|queue|conversations|archive\/conversations|health|chat-capabilities|source-preview)(?:\/([^/]+))?(\/events)?$/u);
    if (route) {
      const [, resource, id, events] = route;
      const conversationId = params.get('conversationId');
      const requestId = params.get('requestId');
      if (resource === 'health' && method === 'GET') return send(res, { websiteRelease: 'preview', connected: true,
        authenticated: true, contractSupported: true, durableTasksSupported: true, webIntentSupported: true, ready: true, capacity: 1 });
      if (resource === 'chat-capabilities' && method === 'GET') return send(res, capabilities);
      if (resource === 'source-preview' && method === 'GET') return id ? send(res, {}, 404) : send(res, { status: 'unavailable' });
      if (resource === 'archive/conversations' && !id && method === 'GET') return send(res, { conversations: [] });
      if (resource === 'conversations') {
        const conversation = conversations.get(id);
        if (!id && method === 'GET') return send(res, { conversations: [...conversations.values()].map(summary) });
        if (!id && method === 'POST') return send(res, { conversation: summary(newConversation()) }, 201);
        if (conversation && method === 'GET') {
          const data = { conversation: summary(conversation), messages: conversation.messages };
          return send(res, chat ? presentation.projectHistory(data) : data);
        }
        if (conversation && method === 'DELETE') {
          if ([...tasks.values()].some(({ task }) => task.conversationId === id && !terminal.has(task.status))) return send(res, {}, 409);
          conversations.delete(id);
          return send(res, { deleted: true });
        }
      }
      if (resource === 'tasks') {
        if (!id && method === 'POST') return await submit(req, res, false);
        if (!id && method === 'GET') {
          const matching = [...tasks.values()].filter(({ task }) => (!conversationId || task.conversationId === conversationId)
            && (!requestId || task.requestId === requestId) && conversations.has(task.conversationId));
          const job = requestId && matching[0]?.job;
          if (job && jobVisible(job)) return send(res, { tasks: [], job: job.info });
          if (job?.info.status === 'deleted') return send(res, { tasks: [], receipt: { requestId,
            conversationId: job.info.conversationId, status: 'cancelled' } });
          return send(res, { tasks: matching.filter(row => !row.job || row.job.info.taskId).map(row => row.task).reverse() });
        }
        const row = tasks.get(id);
        if (row && conversations.has(row.task.conversationId)) {
          if (events && method === 'GET') {
            const after = Number(params.get('after') ?? 0);
            if (!Number.isSafeInteger(after) || after < 0 || after > row.task.lastEventId) return send(res, {}, 400);
            counters.subscriptions++;
            if (after) counters.resumptions++;
            beginStream(res);
            const write = follow(row.subscribers, res, chat ? projected : undefined);
            for (const packet of row.events.slice(after)) write(packet);
            if (terminal.has(row.task.status)) write.end();
            else row.resume?.();
            return;
          }
          if (!events && method === 'DELETE') { cancel(row); return send(res, { task: row.task }); }
          if (!events && method === 'GET') return send(res, { task: row.task,
            snapshot: { events: chat ? row.events.map(projected) : row.events } });
        }
      }
      if (resource === 'queue') {
        if (!id && method === 'POST') return await submit(req, res, true);
        if (!id && method === 'GET') return send(res, { queue: [...jobs.values()].filter(job => jobVisible(job)
          && (!conversationId || job.info.conversationId === conversationId)).map(job => job.info) });
        const job = jobs.get(id);
        if (job && events && method === 'GET') {
          beginStream(res);
          const write = follow(job.subscribers, res, chat ? projected : undefined);
          write(queueStatus(job));
          for (const packet of job.row.events) write(packet);
          if (!jobVisible(job)) write.end();
          return;
        }
        if (job && !events && method === 'PATCH') {
          const input = await readInput(req);
          if (!validQuestion(input?.question)) return send(res, {}, 400);
          if (job.info.status !== 'queued' || active === job.row) return send(res, {}, 409);
          job.info.question = job.row.task.question = input.question.trim();
          job.info.sourceIntent = job.row.task.sourceIntent = input.sourceIntent === 'web' ? 'web' : '';
          return send(res, { job: job.info });
        }
        if (job && !events && method === 'DELETE') {
          if (!jobVisible(job)) return send(res, {}, 409);
          const running = job.info.status === 'running';
          if (!running) for (const write of job.subscribers) write({ event: 'queue.status', data: { status: 'deleted' } });
          cancel(job.row);
          if (!running) job.info.status = 'deleted';
          return send(res, running ? { removed: false, cancelPending: true } : { removed: true }, running ? 202 : 200);
        }
      }
      return send(res, {}, 404);
    }
    if (method === 'GET' || method === 'HEAD') {
      registry.search = `?version=${statSync(registry, { bigint: true }).mtimeNs}`;
      const { publicStaticFiles } = await import(registry.href);
      const file = publicStaticFiles(root).get(path);
      // Use a fresh responder so even binary assets are read from disk on every request.
      if (file) return createStaticResponder(root)(req, res, ...file);
    }
    return send(res, {}, 404);
  } catch (error) {
    if (res.headersSent) res.end();
    else send(res, {}, error.code === 'ENOENT' ? 404 : 500);
  }
});

server.listen(Number(process.argv[2] ?? 4390), '127.0.0.1', () => {
  console.log(`Synthetic chat preview: http://127.0.0.1:${server.address().port}`);
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {
  for (const row of tasks.values()) row.controller.abort();
  server.closeAllConnections();
  server.close();
});
