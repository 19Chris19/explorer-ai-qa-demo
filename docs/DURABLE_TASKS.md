# 长回答与断线续接候选

状态：未发布开发候选，2026-10-09。不是现有线上服务的能力声明。

## 分工

```text
浏览器提交一次 → 同源 BFF → Provider 持久任务 → IMA
浏览器观看    ← 同源订阅 ← 递增事件日志
手机断线     → 仅关闭观看；重连查询/订阅原任务
明确点击停止 → DELETE 原任务 → Provider 中止本地上游接收
```

网站只连接服务端配置的固定 Provider 地址。普通凭证用于历史；任务走内部服务
凭证和固定 knowledge_agent 合同。浏览器不能提交内部检索字段或上游地址。
新 UI 必须检查受保护容量转译出的 `durableTasksSupported`；缺少能力时报不兼容。

## 同源接口

- `POST /api/qa/tasks`：question、conversationId、UUID requestId，可选 sourceIntent=web。
- `GET /api/qa/tasks`：当前访客任务，可按 conversationId 或 requestId 查找。
- `GET /api/qa/tasks/:id`：任务状态与一致事件快照。
- `GET /api/qa/tasks/:id/events?after=N`：只读续订，15 秒传输心跳，最长 240 秒轮换。
- `DELETE /api/qa/tasks/:id`：明确取消，不表示腾讯已确认停止模型生成。

普通会话 Cookie 归属仍适用。创建任务先持久化再确认；未知提交结果先按原 requestId
查询，不自动提交另一问题。事件连接退出绝不发 DELETE。Vercel 及网关精确放行
上述路径，继续拒绝管理、内部及未知路径。公网频率与待发保护保留，不再独占一路。

## 数据与恢复

Provider 是任务/终态/正文的唯一执行依据。网站私有 task-watch.json 仅存任务路由
及观察状态，用于 BFF 重启后重新观察，不存答案或上游凭证。已有待发问题仍可
编辑/删除；派发后保存 taskId，恢复时只观察该任务，不重新问 IMA。

### 换路重答与等待恢复

网站在新建内部持久任务的 Provider 请求中声明 `answerRestart: true`。直接提交
和排队派发使用同一入口。Provider v0.8.2 忽略该字段。已记录的请求编号继续
通过 GET 查回原任务。支持换路的核心对匹配知识库范围并明确选定模型的任务
启用该声明。

`queued` 状态带 `heldAt` 时表示等待恢复，仍可以取消。收到 `restart` 后，网站
保留已显示的半截回答，收到新答案的 `done` 再整体更换正文、来源和过程。
完成快照里的 `superseded` 帧保留事件编号，回放时不参与正文或来源。

### 引用密集回答的回放保护

Provider 的任务记录使用紧凑检查点和增量 JSONL；网站继续以 Provider 为唯一持久
答案来源。网站排队流的临时缓存对大帧使用轻量无损压缩，重连后输出原始 SSE
字节，不改变引用键、编号、内容或事件 ID。单任务保留缓存仍限 2MiB，展开的
传输内容另限 16MiB；整个缓存限 32MiB、最多 500 个临时任务。完成缓存按原有
10 分钟期限清理；含不确定任务身份的待恢复记录不删除。总容量不足时先拒绝新
排队请求，已有请求编号仍按原身份查找。

缓存或阶段状态持久化失败会传递给队列，暂停观察，保留原 taskId 和提交身份；不会冒充普通
断网而在内部无限重试。之后恢复仍只 GET 原任务，并替换旧的部分回放缓存，
避免一遍遍叠加前缀。真实终态以 Provider 为准，停止仍须明确取消。
单个浏览器订阅写入或关闭异常只清理该订阅，不中断任务或其他读者。

会话归属和旧接口请求去重文件补齐文件及父目录 fsync，并在写失败时恢复内存
状态；它们仍为低频原子 JSON，不随答案分片刷盘。重复的 Provider 阶段状态不再
反复重写待发文件。无效存储会报错，不会自动初始化空归属或空去重表。

相关回归：`node --test test/queue-replay-reliability.test.mjs
test/private-routing-durability.test.mjs`。这些修正不替代真实问答、部署和手机验收。
`node --expose-gc scripts/benchmark-queue-replay.mjs` 可复现 30 轮合成缓存与重连
性能检查，不访问 Provider 或真实网页，不读取运行数据。

### BFF recovery contract (FIX-20261009-EXPLORER-TASK-RECOVERY)

- Both submission entry points fsync private request intent before the one-shot
  Provider POST. The record contains the owner routing identity, request ID,
  payload fingerprint, optional queue/task ID and observation state. It contains
  no answer or credentials. Queue drafts retain their existing private storage.
- A dropped response, truncated JSON, 5xx or empty lookup remains `unconfirmed`.
  Restart and duplicate request IDs use GET only, never repeat the POST. An intent
  written just before a process crash may remain unresolved even if no POST left
  the process; this deliberately favors non-duplication over automatic retry.
- Definitive 4xx submit rejection releases the direct lane and retains a rejection
  receipt. RequestId-filtered GET returns an owner/conversation-scoped rejection
  receipt with only requestId, conversationId, status and rejectionStatus. Browser
  response-loss and refresh recovery clear the identity only on this definitive
  receipt, never on an empty Provider lookup. Terminal routing receipts remain
  private to prevent replay after
  restart. Do not remove unresolved records to make a request runnable again.
- The watch store admits at most 20,000 records. A new `/tasks` or `/queue`
  submission at capacity returns HTTP 429 `task_storage_full` before any Provider
  POST; queued dispatch rechecks before writing submission intent. Existing
  records remain updateable for reconciliation/cancellation, even when an older
  file already exceeds the cap. No active, ambiguous or terminal record is evicted.
  Reaching the cap requires operator intervention; no automatic retention policy
  is provided, and any future archival policy must retain the no-replay identity.
- Cancellation before dispatch does not POST. Once dispatched, queued cancellation
  returns HTTP 202 with `{removed:false,cancelPending:true}`; direct cancellation
  returns HTTP 202 with `{cancelPending:true,taskId}` until Provider confirms a
  terminal result. Cancellation intent survives restart and retries DELETE/GET.
  HTTP 200 `{task}` means Provider confirmed terminal, which may be success if
  completion won the race. It is not proof that IMA stopped remote generation.
- Queue snapshots include requestId. RequestId-filtered GET can return
  `{tasks: [], job}` while a local draft is queued, paused or awaiting its task
  receipt. Browser recovery associates jobId without saving question content;
  paused drafts remain editable/deletable after a lost acceptance response.
  Explicit deletion before submission persists a cancelled routing receipt
  before removing the draft. Startup applies that receipt to any stale draft;
  GET returns only requestId, conversationId and status=cancelled. Response-loss
  and refresh recovery clear the matching queue identity without POST or DELETE.
  Submitted-task cancellation still waits for Provider terminal confirmation.
- Preview preserves HTTP 422 with code=task_request_rejected only for known JSON
  errors on POST /api/qa/tasks and POST /api/qa/queue. Browser treats it as a
  definitive rejection, retains the draft and does not enter request lookup.
  Tunnel/HTML/SSE errors, assets and other methods/routes remain generic 503;
  no raw upstream error bodies are forwarded.
- Stream/JSON/snapshot/lookup failures do not terminalize execution. An `error`
  frame is forwarded once; `task.status` or the task snapshot determines failed,
  cancelled or indeterminate. Retained matching history receipts still establish
  success after event expiry. Browser disconnect remains observation-only.
- Public pending capacity is shared across `/tasks`, `/queue`, and legacy ask
  admission. Submitting, unconfirmed and Provider-queued jobs count, even when
  each conversation has its own locally running dispatcher. Only confirmed
  running/terminal tasks release pending capacity. No capacity default is raised.

Synthetic regressions: `node --test test/task-recovery.test.mjs
test/durable-task-bridge.test.mjs test/conversation-turn-queue.test.mjs`.
These short fault-injection tests are not the separate six-minute real-clock proof.

Receipt recovery regression entry point (FIX-20261010-EXPLORER-RECEIPT-RECOVERY):
`node test-support/run-receipt-regressions.mjs`. It runs the 19 affected suites
on a temporary public-source copy with existing dependencies and a minimal child
environment. It does not copy .env files, runtime, artifacts or private history;
BFF fixtures use only their synthetic temporary storage and loopback Provider.
This is not a full-suite/build/image/public-network or real-answer acceptance.

新任务无 180/190 秒总执行截止。观察连接轮换不是任务完成；只有明确上游成功才
显示完成。上游错误、进程退出或缺少终态不会冒充成功。Provider 进程重启不能
恢复已派发的 IMA 生成，只能诚实标记结果不确定，禁止自动重问。

## 隔离验收命令

```sh
npm ci
npm test
npm run build
# 指向已审查的隔离 Provider 源码，不指向运行中账号目录。
SYNTHETIC_PROVIDER_SOURCE=/absolute/path/to/provider-candidate \
  node scripts/verify-durable-chain.mjs
```

默认 370 秒真实时钟合成链路，通过实际 Provider 应用、BFF、预览网关和 Vercel
函数代码；仅将公网隧道跳点替换为本机网关，禁止真实 IMA。结果不能证明实际
Vercel/ngrok 网络、真机软键盘或真实长回答已通过。短测可设置
`SYNTHETIC_DURATION_MS=1500`，但不能替代六分钟验收。

Docker 另用 `deploy/docker/compose.durable-test.yaml`，独立 Compose 项目及独立
合成卷，Provider/BFF 网络禁止外网，只注入假上游，绝不挂载真实运行目录。
先串行构建本候选与 Provider 候选镜像，再显式设置 `PROVIDER_TASK_IMAGE`、
`WEBSITE_TASK_IMAGE` 和 `SYNTHETIC_SCOPE`（synthetic-kb 的 SHA-256）。从
`docker compose -f deploy/docker/compose.durable-test.yaml -p <专用测试项目> port gateway 8080`
取得本机临时端口，用 `SYNTHETIC_WEBSITE_URL=http://127.0.0.1:<端口> node scripts/check-durable-docker.mjs`
验证重连、幂等冲突、归属、表格、历史、停止和管理封锁。不得对现有部署执行此测试配置。

发布前还须整合任务调度分支、Node/Docker 回归、浏览器桌面/手机模拟，记录固定
提交与镜像。4318 接入共享 Provider 前重新确认维护窗口并保留机器人扩展。
真实 IMA 长问题/追问另行授权。4317、机器人和公网入口不会因合并候选自动更新。

回退先关闭新提交并排空 Provider 活动任务；保留任务日志、会话和账号目录。
只切换兼容代码，不用旧备份覆盖新数据，不以关闭浏览器或 BFF 健康检查代替排空。
