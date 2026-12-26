# IMApy 模型与模式选择

模型选择和快速／深度模式从网站 v0.6.0 起发布。当前稳定配对为网站 v0.6.3 与 Provider v0.8.2。

与 Provider 的 `imapy_chat_v1` 配套；不直接读取账号池或调用 IMA。
`GET /api/qa/chat-capabilities?conversationId=...` 经 BFF 使用内部凭据转发，校验本网站会话归属。
普通浏览器不接触服务凭证。预览网关与 Vercel 代理放行此只读路径和共享控件静态文件。

任务及待发队列增加可选 `modelSelection:{modelRef,mode}`；`sourceIntent=web` 沿原接口传递，
BFF 同时写入明确的 `webSearch` 选择。字段经过白名单校验，纳入请求指纹和队列保存。
编辑待发文字不会悄悄替换此前冻结的模型选择；同键换选择返回冲突。

用一个按钮选模型和快速／深度模式。默认选择由 Provider 配置提供。
提交时固定选择。切换按钮不改变正在生成或排队的任务，也不改写旧回答和草稿文字。联网不兼容时明确阻止提交。
新旧会话通过 Provider 能力响应区分；旧会话保留原行为，新能力提示新建会话使用。

Provider 默认页、嵌入页和网站使用同一套 `model-picker.js` 与 `model-picker.css` 控件。
网站回答详情显示当轮请求的模型和模式，并标明上游模型版本未确认。历史与归档保留这些元数据。

[本地候选验收记录](../reports/imapy-model-controls-acceptance.json)保留了 Node 22 离线回归、配套 Provider 合成测试和模拟触屏结果。当时的本地演示使用合成数据，网站入口为 4591。

[v0.6.1 发布说明](https://github.com/19Chris19/explorer-ai-qa-demo/releases/tag/v0.6.1)记录了公网快速／深度两轮问答通过。v0.6.3 没有单独的真实问答复验记录。iOS／Android 真机触控与原生软键盘仍待验收。
