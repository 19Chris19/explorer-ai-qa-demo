# 高级部署：Node 与既有 Provider

新用户优先使用 [Agent 统一引导](AGENT_DEPLOYMENT.md)。以下是已明确掌握 Provider 部署和凭证的维护者路径，不会自动准备完整扫码通路。

## 已有服务迁移

Air → M1 Max 的完整恢复及未验收项见[2026-10-12 迁移记录](HOST_MIGRATION_20261012.md)。迁移按包内固定代码和私有清单保留原密钥、网站 Cookie 签名、访客归属、队列、任务与历史；先排空停旧并取得切换授权，再在新机启动。不要执行新安装初始化或因源码可访问而升级既有补丁。跨系统与永久免扫码不作保证。

共享 Provider 尚未开放。私有网络／OpenAI 文本中转也未向同事自助开放。远端网络、专属鉴权、历史身份及真实问答仍需单独验收。

## 手工 Node / 接入已有 Provider

在独立网站仓库根目录，需要 Node 20+，推荐 Node 22。先审查既有 Provider 的合同、权限和容量，再配置网站；不要因为本机 3117 存在就自动接入。

当前稳定配对为网站 v0.6.3 与 Provider v0.8.2，以 `deploy/bundle.env` 为准。
配套要求 `durable_qa_tasks_v1`，不能自动降级到旧版直连 SSE。下面的 Node 命令只启动网站，
接入既有 Provider 前须取得授权。新安装见 README 的[自己部署](../README.md#自己部署)。
网站源码公开。2026-12-25 检查时，Provider v0.8.2 镜像可匿名拉取，
网站镜像的匿名令牌请求返回 401，Docker 安装仍需网站镜像授权。

```sh
npm ci
npm test
npm run build
npm run configure:local -- --provider-env /absolute/private/provider.env
npm start
```

重复配置只替换 Provider 接入字段，保留已有 Cookie 密钥、端口和其他配置行。
维护状态路径、只读归档路径及禁用管理入口等设置不会因更新凭证而丢失。
此命令不启动或重启服务，也不迁移账号或会话数据。

默认网页监听 `127.0.0.1:4317`，默认 Provider 地址 `127.0.0.1:3117`，可通过服务端私有配置调整。配置工具不打印密钥；网站问答只使用普通和服务凭证，管理员凭证不参与业务问答。远程 Provider 需私有网络或 SSH 隧道。完整接口说明见 [网站接入指南](PROVIDER_A_WEB_INTEGRATION.md)。

共享 Provider 会共享账号容量、维护窗口与故障影响。网站不能读取或直接挂载 Provider 账号卷；Cookie 身份和网站队列仍独立。部署者应明确容量和维护责任，不能宣称网页流量不影响机器人。

## 旧版 Docker 路径

v0.2.0 的固定镜像安装和源码构建记录见其 tag 内的 `VERSIONED_RELEASES.md`、`DOCKER_QUICKSTART.md`。当前 `deploy.sh init --kb` 仅为高级数字 ID 兼容入口，不准备扫码工具；候选仍需显式提供镜像。已有目录按其安装记录恢复，不在原目录混跑另一种初始化。

原生 Node/LaunchAgent、源码构建 Docker 和引导 Docker 的维护步骤不同。备份配置和代码指向后再安排迁移；禁止通过删除私有目录、重新生成密钥或覆盖账号卷来“修复”部署。

