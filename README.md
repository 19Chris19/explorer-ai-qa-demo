# 知天下 AI 问答

![知天下 AI 问答：提出 3DGS 问题，得到带引用的回答，然后继续追问](assets/readme/hero.svg)

**把社群持续积累的 3DGS 知识，变成可以连续追问的网页。**

[在线体验](https://explorer-ai-qa-demo.vercel.app/) · [自己部署](#自己部署) · [接入主站](#接入知天下主站) · [最新版本](https://github.com/19Chris19/explorer-ai-qa-demo/releases/latest)

这是一个**示例应用**：展示怎样用 IMApy 和 Provider，把 IMA 知识库做成面向用户的网站。当前版本 **v0.7.1**，配套 **Provider v0.8.2**。

## 和 IMApy、Provider 的关系

| 项目 | 负责什么 |
| --- | --- |
| [IMApy](https://github.com/19Chris19/IMApy) | 底层内核：和 IMA 通信、解析回答与引用 |
| [Provider A](https://github.com/19Chris19/ima-qa-web-agent) | 问答服务：内置固定版本的 IMApy 内核，管理账号、排队和任务，对外提供接口 |
| **本仓库** | 示例网站：问答页面和它的服务端，只调用 Provider 的接口 |

想在自己的代码里直接使用 IMA，看 IMApy；想给自己的网站或机器人接一个问答服务，看 Provider；想看成品长什么样，或照着改一个网站，用这个仓库。

Provider 已并入 IMApy，成为它的[服务版](https://github.com/19Chris19/IMApy/releases)，目前是测试版。线上演示已经换用服务版；自己部署时，安装工具仍固定使用正式发布的 Provider v0.8.2。

## 能做什么

![欢迎页：小星球坐在输入栏上，下面是按主题分好的推荐问题](assets/readme/screenshots/welcome-desktop.png)

- **连续追问**：同一会话保留上下文，输入栏里直接换模型和快速／深度模式。
- **边答边看**：回答平稳地逐字出现，表格一行一行长出来；往上翻时不会被拉回底部。标题、列表和加粗粘在一起时会自动理顺。
- **断了会接着答**：连接中断后先找回原来的答案，找不回才重新回答，并在页面上说明。需要服务版，旧 Provider 会如实提示中断。
- **看得到进度**：小星球跟着真实步骤走，拿放大镜查资料、拿望远镜搜网页、拿铅笔写回答，并显示已找到几条资料。
- **看得到来源**：点引用编号，就在旁边看到它支撑了哪句话；回答末尾列出全部参考资料。
- **提前写下一问**：回答还没结束就能排队，同一会话最多 3 条，成功一条再发下一条。
- **小菜单不打断阅读**：历史、选项和模型都从点的地方弹出来，用完收回去。

![回答页：引用旁边直接显示被支撑的原句](assets/readme/screenshots/answer-desktop.png)

**手机上也按触屏重新排过，** 包括输入栏、引用、表格和菜单。真机还没有逐台验收。

<p align="center">
  <img src="assets/readme/screenshots/welcome-phone.png" width="300" alt="手机首页：小星球、问候语和推荐问题">
  &nbsp;&nbsp;
  <img src="assets/readme/screenshots/answer-phone.png" width="300" alt="手机回答页：正文、引用编号和追问输入栏">
</p>

问候语和小星球的装扮会随时间、季节和节日变化，点它、拖它都有回应。

截图是 2026-12-27 用新界面拍的**合成演示**，不是真实 IMA 回答。来源见[图片说明](assets/readme/ASSETS.md)。

## 它怎么工作

![浏览器访问知天下网站，网站把问题交给 Provider A，再访问腾讯 IMA，回答沿原路返回](assets/readme/workflow.svg)

浏览器只和网站通信，拿不到 IMA 登录凭证。网站数据与 IMA 账号数据分开保存，可以各自升级。

![断线恢复：记下提问，后台继续，重新打开后接回原任务，结果不确定时不自动重发](assets/readme/recovery.svg)

刷新页面或断网后，网站会接回原来的任务，网站自己不会再问一遍。接服务版时，要不要重新回答由服务版判断，一个问题最多发送两次。细节见[持久任务](docs/DURABLE_TASKS.md)。

## 自己部署

先看哪种方式适合你：

| 方式 | 现在能用吗 |
| --- | --- |
| 在线体验 | 可以打开；依赖维护者自己的电脑和网络，不保证全天可用 |
| 完整独立部署 | 镜像公开，无需登录 GHCR。用自己的 IMA 账号扫码 |
| 只部署网站，借用共享 Provider | **共享服务暂未开放** |
| 用 Node 运行，或接已有的 Provider | 适合开发者，见[高级部署](docs/ADVANCED_DEPLOYMENT.md) |

> **镜像权限**：网站和配套 Provider 镜像公开，无需登录 GHCR。

### Docker 安装

**无需先手工部署两个仓库**，安装工具会取得匹配的 Provider。先检出 `v0.7.1`，再在 Mac 或 Linux 上执行：

```sh
sh onboard.sh doctor
sh onboard.sh init --project my-zhitianxia --web-port 4417 --provider-port 3317
sh onboard.sh check
```

Windows 把 `sh onboard.sh` 换成 `.\onboard.ps1`。

装好后还要由人完成：在 Provider 管理页点“接入账号”，用已加入[“3DGS 知识答疑”](https://ima.qq.com/wiki/?shareId=e528d98d028732fcd9b6adcc879db1463a8b3e4c8f8beb82a7519c4b4fdf8e64)的 IMA 账号扫码。接入时会做一次问答验证，通过后账号才会使用。没有账号时网站也能启动，但不能回答问题。

已经装过的，不要重新执行 `init`；用 `sh onboard.sh resume` 继续。Linux 服务器扫码、备份、升级和回退见[部署说明](docs/AGENT_DEPLOYMENT.md)。

### 让 Agent 帮你装

把下面这段连同仓库链接交给能使用终端的 Agent：

> 请先阅读本仓库的 README 和 docs/AGENT_DEPLOYMENT.md，再问我要在线体验、借用共享 Provider，还是完整独立部署。共享服务未开放时不要走那条路线。独立部署使用最新稳定版本和配套 Provider。先检查系统、Docker、端口、已有安装和镜像权限；缺少 Docker 时先告诉我并等我同意。不要输出凭证，不要覆盖已有配置、账号、会话或数据卷，不要对外开放管理接口。需要扫码、手机确认、加入知识库或系统授权时停下来等我。真实提问前先征得我同意。最后分别告诉我安装、连通、账号和问答各自的结果，以及还没验证的部分。

## 接入知天下主站

页面可以嵌入主站，隐藏自己的导航，由主站显示页头和侧栏。默认路由是 `/ai-qa`，资源前缀是 `/qa-app/`。

[主站适配](docs/MAIN_SITE_ADAPTER.md) · [Vue 示例](src/vue/ExplorerQaModule.vue) · [Linux 交接](docs/LINUX_HANDOFF.md) · [Provider 接口](docs/PROVIDER_A_WEB_INTEGRATION.md)

主站那边的最终集成还没有完成，目前提供的是适配层。

## 使用前要知道

- **账号管理在 Provider 的 `/admin.html`**，服务版是 `/console.html`。网站自己的 `/admin` 只是没有登录保护的原型，不能对外开放。
- **公网只放行页面资源和指定的 `/api/qa/` 路径**，不要转发 Provider 的 `/internal/` 或管理接口。
- **没有语音输入和生图功能**。
- **合并到 main 不等于线上已更新**。线上入口和本机服务分别发布，见[在线预览](docs/ONLINE_PREVIEW.md)。

| 已有验证记录 | 还没有验证 |
| --- | --- |
| macOS 上的真实问答与历史恢复 | 新账号从扫码到长期续期的全过程 |
| v0.6.1 公网快速／深度两轮问答 | v0.7.1 的独立真实问答复验 |
| ARM64 / AMD64 容器合成测试 | Windows 真机、Linux 服务器全流程 |
| 桌面与模拟手机的界面测试 | iOS / Android 真机键盘与触控 |

记录见 [v0.6.1 发布说明](https://github.com/19Chris19/explorer-ai-qa-demo/releases/tag/v0.6.1)、[主机迁移](docs/HOST_MIGRATION_20261012.md)和[配套验收](docs/PAIRED_ACCEPTANCE_20261014.md)。

## 开发

需要 Node.js 20 或更高版本，CI 使用 22。

```sh
npm ci
npm test
npm run build
```

测试只用合成数据，不会登录 IMA 或真实提问。不要提交 `.env.local`、`runtime/`、浏览器资料或密钥。

更多文档：[体验与部署指南](docs/EXPERIENCE_AND_DEPLOYMENT_GUIDE.md) · [版本部署](docs/VERSIONED_RELEASES.md) · [维护](docs/MAINTENANCE_DRAIN.md) · [手机交互](docs/MOBILE_INTERACTIONS.md) · [模型选择](docs/IMAPY_MODEL_CONTROLS.md) · [第三方声明](THIRD_PARTY_NOTICES.md)
