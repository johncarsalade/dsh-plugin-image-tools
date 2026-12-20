<p align="center">
  <img src="docs/banner.svg" alt="dsh-plugin-image-tools banner" width="100%">
</p>

# dsh-plugin-image-tools

![npm version](https://img.shields.io/npm/v/dsh-plugin-image-tools)
![npm downloads](https://img.shields.io/npm/dm/dsh-plugin-image-tools)
![License](https://img.shields.io/github/license/Pasumao/dsh-plugin-image-tools)
![Stars](https://img.shields.io/github/stars/Pasumao/dsh-plugin-image-tools?style=social)
![AI Assisted](https://img.shields.io/badge/AI-Assisted-8A2BE2)

[**中文**](./README.md) | [English](./README.en.md)

**dsh 插件市场里唯一支持「图片选择卡」的插件**：给 DeepSeek Harness Web GUI 增加图片能力，
三个工具覆盖三种场景——模型让你在选项里挑图、在回复正文里展示图、你把图发给盲模型。全部零 token 本地渲染：

| 工具 | 场景 | 效果 |
|---|---|---|
| `ask_user_choice` | 模型让用户在**选项**里挑图 | Web GUI 渲染图片选择卡，可放大查看，答案协议与原生一致 |
| `show_images` | 模型在**回复正文**里展示图片 | 图片与文字混排显示在聊天里，点击可放大 |
| `save_received_images` | 用户**发图给盲模型**（无视觉输入的适配器） | 图片以文件形式保存到工作区，模型可下载/分析 |

图片来源统一支持三种：**本地路径**（相对会话工作区或绝对路径，含 ComfyUI 出图产物）、
**http(s) URL**（服务端拉取后转存）、**base64 data URI**。纯插件实现，不改核心包。

## 效果图

### 图片选择卡（ask_user_choice）

![图片选择卡](docs/mockup-choice.png)

模型问「选一张封面」，每个选项带一张图，用户点卡片（或放大镜）即可选择。

### 回复内嵌图片（show_images）

![回复内嵌图片](docs/mockup-inline.png)

模型在回复里调用 `show_images`，把返回的 markdown 片段粘贴进正文，图片就随文字一起显示。

> 两张效果图均为真实 Web GUI 截图（maid-atelier 皮肤）；截图里的中文按钮来自旧版界面文案，0.7.5 起界面统一为英文。

## 功能

- 界面文案统一为英文（zh / en 语言环境共用同一套英文文案）。
- **`ask_user_choice`**（图片 / 图文混合选项）：
  - 每个选项可带一张图片（`path` / `url` / `data`），纯图片、纯文字、图片+文字可同题混排；
  - 支持多题分页、单选/多选、自定义答案、跳过、推荐标注
    （label 末尾 `(Recommended)` / `(推荐)`）；
  - 点击缩略图（或放大镜按钮）弹出 Lightbox 大图，Esc / 点遮罩 / 关闭按钮退出。
- **`show_images`**（回复内嵌图片）：
  - 一次展示 1~9 张图，每张可带 `caption` 说明；
  - 工具把图片字节写入系统临时缓存，返回引用绝对文件路径的 markdown 图片片段，模型原样粘贴进回复正文即随文显示；
  - 客户端插件自动增强这类图片：圆角样式、悬停显示说明、点击放大查看、加载失败降级。
- **`save_received_images`**（盲模型收图 → 文件）：
  - 用户往聊天里发图片时，`agent/pre-step` 监听器把消息里的 image 内容块重写为
    文本占位符（`dshimg:<attachmentId>`）——文本-only 适配器（如 DeepSeek）不再
    因图片块报 `UNSUPPORTED_CONTENT`，回合照常运行；
  - **只对看不到图的模型重写**（默认 `userImages: 'auto'`）：模型自己声明了 image
    输入时图片块原样保留，原图直接进模型，用户气泡仍是 DSH 官方的附件样式；
  - 用户气泡里由客户端增强器把占位符替换为可放大的图片回显（附件经
    `/dsh-plugin-image-tools/attachment/<id>` 路由出字节）；
  - 模型看到占位符后调用 `save_received_images`，把图片按 attachmentId 保存为
    工作区文件（默认 `received/`），之后可用文件/命令工具分析（尺寸、像素、哈希等）；
  - 保存的文件名优先用附件自带的安全文件名，否则按 `image-<n>-<时间戳>.<ext>` 生成；
  - `dir` 参数仅接受**工作区内相对路径**（默认 `received/`），绝对路径与含 `..`
    的路径一律拒绝（安全加固，防止越出工作区写文件）。
- 纯文字问题不带图片时，客户端自动放行给原生 UI，互不影响。

## 目录结构

```
lib/index.js          服务端：三个工具注册 + pre-step 重写 + 图片/附件注册表 + web 路由（零运行时依赖）
lib/client.js         客户端：composer 链条目 + 图片选择 UI + 内嵌/收图图片增强（浏览器模块加载器格式，免构建）
scripts/selfcheck.mjs     纯函数自检（node scripts/selfcheck.mjs）
scripts/smoke-server.mjs  服务端集成冒烟（假 ctx 跑通工具→路由→pre-step 重写→落盘全链路）
scripts/smoke-client.mjs  客户端冒烟（真实 react 渲染选择卡 + 增强纯函数）
cordis.patch.yml      bundle 补丁（挂载行）
docs/                 效果图（README 展示用）
```

## 配置

默认无需任何配置，安装即用。唯一可选配置是「用户发来的图片怎么处理」：

```yaml
# profile 的 cordis.patch.yml（按插件 id 覆盖）
- id: dsh-plugin-image-tools
  config:
    userImages: auto # auto（默认）| offload | always | native
```

| 值 | 行为 |
|---|---|
| `auto`（默认） | 模型声明了 image 输入 → 图片块原样保留（原图进模型、气泡走官方附件样式、可点开放大）；没有声明 → 重写为文本占位符，交给 `save_received_images` |
| `offload` | 看不到图的模型改为走核心的 `image/offload` 决策：**消息内容一字不动**，气泡保持官方附件样式，只有请求投影把图片块换成占位文本（含完整 attachmentId）；模型能看图则完全不碰 |
| `always` | 无条件重写（0.7.1 及更早的行为），任何模型都看不到原图 |
| `native` | 从不重写，也不打模型能力补丁：用户图片完全交回核心（纯文本模型发送时会被核心以 `MODEL_DOES_NOT_SUPPORT_IMAGES` 拒绝） |

其余零配置：

- 不读取环境变量，不需要 API Key / token，不写配置文件；
- 图片来源三种形态（本地路径 / http(s) URL / base64 data URI）直接可用，无白名单配置；
- 图片内联预览走同源字节路由（loopback），无外部服务依赖；
- 包自带 `cordis.patch.yml` 挂载行，经 `dsh.profile.bundles` 自动应用，无需手动改配置。

## 安装

```powershell
# npm（推荐）
dsh plugin --profile <你的 profile> add dsh-plugin-image-tools
# 或 GitHub
dsh plugin --profile <你的 profile> add github:Pasumao/dsh-plugin-image-tools
```

源码安装（本地开发 / 调试）：

```bash
git clone https://github.com/Pasumao/dsh-plugin-image-tools.git
cd dsh-plugin-image-tools
npm install
# 以 link: 方式挂载进 profile
```

装完重启 dsh（Desktop 重启应用）。包自带 `cordis.patch.yml` 挂载行，
经 `dsh.profile.bundles` 自动应用（与 dsh-notify 同机制），无需手动改配置。

## 模型用法示例

### ask_user_choice：看图挑选项

```jsonc
{
  "questions": [
    {
      "id": "cover",
      "question": "选一张封面图",
      "header": "封面选择",
      "options": [
        { "label": "深海鲸鱼 (Recommended)", "image": { "path": "novel/assets/covers/whale.png" } },
        { "label": "星空",
          "image": { "url": "https://example.com/stars.png" } },
        { "label": "手绘风",
          "image": { "data": "data:image/png;base64,iVBORw0KGgo..." } },
        { "label": "都不选，我自己说", "description": "选这个可以在下方输入自定义答案" }
      ],
      "multi_select": false
    }
  ]
}
// 返回：{ "answers": [ { "id": "cover", "selected": ["深海鲸鱼 (Recommended)"] } ] }
```

### show_images：回复里展示图片

```jsonc
// 调用 show_images
{
  "images": [
    { "image": { "path": "novel/assets/covers/whale.png" }, "caption": "深海鲸鱼封面" },
    { "image": { "url": "https://example.com/stars.png" }, "caption": "星空" }
  ]
}
// 返回：{ "markdown": ["![深海鲸鱼封面](<系统临时缓存>/dsh-plugin-image-tools/show/<id>/0.png)", "![星空](<系统临时缓存>/dsh-plugin-image-tools/show/<id>/1.png)"], "note": "..." }
```

模型把 `markdown` 数组里的片段**原样**逐行粘贴进回复正文，图片随文字显示：

```markdown
这是为你生成的封面候选：

![深海鲸鱼封面](<系统临时缓存>/dsh-plugin-image-tools/show/<id>/0.png)

需要调整配色或构图可以告诉我。
```

## 实现要点（为什么是插件而不是改核心）

<details>
<summary><b>展开实现细节</b></summary>

浏览器端消费 `question/requested` 帧时用 zod schema 严格解析，选项对象上的未知
字段会被剥离；助手消息 content 由模型文本生成，也没有携带结构化图片块的通道。
所以图片**不能**塞进 option / content 字段。本插件改为：

1. 服务端把图片字节归一化进内存注册表，通过自定义 web 路由
   `/dsh-plugin-image-tools/<pickId>/<index>`（选择卡）、
   `/dsh-plugin-image-tools/show/<showId>/<index>`（回复内嵌）与
   `/dsh-plugin-image-tools/attachment/<attachmentId>`（盲模型收图回显）
   直接提供字节（同源 `<img src>` 加载）；
2. 选择卡：在问题的 `detail`（标准字符串字段，原样透传）开头写入不可见的
   HTML 注释标记 `<!--dsh-pick:v1:<base64url JSON>-->`，携带 pickId 与带图选项下标；
   客户端插件在 `conversation.composer` slot 链注册条目（priority 更小，优先于原生），
   识别标记后渲染图片选择卡；无标记的问题交给原生 UI；
3. 回复内嵌：`show_images` 把图片字节落盘到系统临时缓存目录
   （`<temp>/dsh-plugin-image-tools/show/<showId>/<index>.<ext>`），返回引用绝对
   文件路径的 markdown 片段；模型粘贴进正文，核心 markdown 渲染器把绝对文件
   路径改写为宿主 `/api/file` 文件通道（Web GUI 同源直达；DSH Desktop 下为
   `dsh-app://app/api/file`，由桌面壳附带桌面凭据转发），两端都能出图，并带
   核心原生样式与点击放大/大图预览；客户端另对 `/dsh-plugin-image-tools/show/`
   前缀的图片（旧格式历史消息，字节由内存注册表的 `/show/` 路由继续提供）做
   渐进增强（MutationObserver 发现 + 单节点样式/事件注入，纯 DOM，不侵入
   React 渲染树）；
4. 盲模型收图：注册 `agent/pre-step` waterfall 监听器（与 agent-instructions /
   time-context 同机制），把进入 LLM 步骤的消息批次里的 image 块重写为文本占位符
   （登记附件 ref 到 TTL 注册表），会话日志/UI 因此保持纯文本安全；客户端增强器
   在用户气泡文本里识别 `dshimg:<id>` 占位符并替换为可放大图片；`save_received_images`
   经 `ctx.attachments.readImage` 取回附件字节落盘。

详见 `设计说明.md`。

</details>

## 安全与限制

- **llm 能力补丁排他性**：为放行盲模型收图，宿主侧会改写 `llmService.resolveModelInfo`
  （给模型能力补上 image 输入模态）。该 patch 是**排他**的——不能与其它同样改写
  `resolveModelInfo` 的插件共存（后装者会覆盖先装者的补丁）；卸载时本插件只在
  当前实现仍是自己的补丁时才还原，不会拆掉其它插件的补丁。
- 选择卡图片随问题回答/取消立即释放（字节仅存于进程内存）；回复内嵌图片额外
  落盘到系统临时缓存（渲染经宿主 `/api/file` 通道读取），与附件回显一样依赖
  30 分钟 TTL 清理（需存活到回复渲染完成），内嵌图片的缓存目录随 TTL 一并删除。
- **浏览器缓存兜底**：图片路由的 URL 是内容寻址的（pickId/showId 为 UUID、
  attachmentId 为内容哈希），字节永不改变，因此响应头下发
  `Cache-Control: private, max-age=2592000, immutable`（30 天）；回复内嵌图片
  走的宿主 `/api/file` 通道对版本化 URL 下发 1 年 immutable 缓存。图片一旦在
  浏览器里加载成功，字节就留在浏览器本地缓存——之后源文件被删除/覆盖、
  服务端 TTL 清理、甚至 dsh 重启，刷新页面 / 回看历史消息时浏览器直接命中
  本地缓存，图片依然可见（不再向服务端发请求）。
- 单张图片上限 20 MiB；仅支持 PNG / JPEG / WebP / GIF（按魔数校验，声明不符会报错）。
- 图片路由为同源普通 HTTP 路由（与 GUI 同信任级别），未加额外鉴权。
- 内嵌图片的 markdown 引用目标是系统临时缓存的绝对路径，由核心渲染器改写为
  宿主 `/api/file` 文件通道显示（认证与缓存都走该通道）。两种备选都不可行：
  绝对 http(s) 回环 URL 在 DSH Desktop 原生窗口下按跨站处理且不携带凭据，会被
  宿主拒绝（403/401，GitHub issue #6）；站点相对路径会被渲染器当作工作区文件
  路径改写后按磁盘文件 404。代价：会话记录里会留下宿主本地缓存路径；临时缓存
  被 TTL 清理或系统清空临时目录后，冷缓存的历史消息不再回显（已显示过的由
  浏览器长缓存覆盖）。

## 兼容性

- **本分支已适配 DSH `0.2.2-rc.3`**：该版本的 composer seat 带 `will-change: transform`，
  使其成为 `position: fixed` 后代的 containing block（宿主注释明确要求 composer 内的固定
  遮罩必须 portal 到 `document.body`）。选择卡 Lightbox 改为 `createPortal(…, document.body)`
  渲染，放大图不再被裁到窗口下半部分；滚轮/双击缩放的光标基准改为图像实际布局左上角
  （遮罩内边距、图注与缩放条不再造成缩放偏移）。
- **视觉与原生对齐**：选择卡主题对齐原生 `ask_user_question`（卡片外框/阴影、选项行、
  序号芯片、复选框、推荐徽章、页脚描边/主色按钮、自定义答案输入），悬停/禁用状态按原生
  惯例处理。图片卡行为：单选题中恰好一项带 `(Recommended)` 标记时默认预选；徽章独立成行
  置于图片名称下方（宽度自适应文字）；自定义答案行仅在聚焦（未选选项）或已输入文字时
  高亮。
- 实测于 DSH `0.2.0-rc.2`（PendingQuestion cancel→dismiss 适配）：0.6.5 起适配 0.1.2-rc.1
  选择卡新协议（`conversation.composer` 链 select 入参为单对象 `pendingInteraction`（原生
  `PendingQuestion`），应答走 `.answer({answers})` / `.cancel()`）；**0.7.0 起 DSH 0.2.0 移除了
  `PendingQuestion.cancel()`（改为 `dismiss()` + `dismissal: 'hide'|'cancel'`），本插件已适配：
  认领守卫不再要求 `cancel`（兼容两个版本），放弃整组问题时优先 `cancel`、缺失回退 `dismiss`；
  `dismissal === 'hide'`（有 callId，dismiss 只收起面板不结束请求）时改为就地提示「让模型重新提问」，
  不抛错不自动重发**；0.6.6 起测试自带 react/react-dom，不再依赖宿主安装布局。
- 聊天图片放大所依赖的 `data-chat-flow` 容器、`dshimg:` 占位符协议、lightbox 已在
  0.1.2-rc.1 的 `dsh-client-ui-chat` 中逐一核验保留；0.7.0 起聊天栏通用图片放大交还原生
  lightbox（DSH 0.2.0 原生 `dsh-client-ui-attachment` 已提供）。
- 0.7.1 起兼容 DSH 0.2.0 的内容寻址附件 id（`sha256:<64 hex>`）：用户气泡的 `dshimg:`
  回显正则放行 `:`；内存注册表为空（历史消息 / 重启后）时，`/attachment/<id>` 按内容寻址
  直接从附件存储读取归一化对象，不再 404。
- 0.7.4 起对 DSH `0.2.2-rc.5` 包树复核（2026-11-28）：插件用到的宿主 API（`ctx.tools.register` /
  `ctx.userQuestions.ask` / `ctx.webServer.register` prefix 路由 / `ctx.attachments.readImage` +
  `imageHostPath` / `ctx.llm.resolveModelInfo` / `agent/pre-step` / session `ownEvents` + `append` +
  `deriveEventMessage` + `image/offload` 事件；客户端 `slots` / `locale` / `conversation.composer`
  slot）全部在位且签名一致。
- 0.7.5 起适配 DSH `0.3.0-rc.3`（2026-12-17）：界面文案与用户图片占位符改为英文
  （`📷 Image sent by the user (name) dshimg:<attachmentId>`）；选择卡主按钮 / 选中态改用
  `--dsw-alias-button-primary-*` 与 `--dsw-alias-label-primary*` 主题 token，卡片阴影改用
  `--dsw-elevation-panel`；热重载时同步刷新注入的 `<style>` 内容。
- 纯文字问题不受本插件影响（放行给原生 UI）。
- 依赖客户端服务：`slots` / `locale`。

## 相关插件

本插件属于 **Pasumao 的 dsh 插件生态**，同系列已发布插件可搭配使用：

| 插件（npm） | GitHub | 说明 |
|---|---|---|
| [dsh-notify](https://www.npmjs.com/package/dsh-notify) | [GitHub 仓库](https://github.com/Pasumao/dsh-plugin-notify) | Windows 原生通知  |
| [dsh-plugin-dev-kb](https://www.npmjs.com/package/dsh-plugin-dev-kb) | [GitHub 仓库](https://github.com/Pasumao/dsh-plugin-dev-kb) | 插件开发知识库（官方文档完整镜像 + 技能） |
| [dsh-plugin-table-zoom](https://www.npmjs.com/package/dsh-plugin-table-zoom) | [GitHub 仓库](https://github.com/Pasumao/dsh-plugin-table-zoom) | 聊天长表格浮窗查看 + 一键复制 Markdown |
| [dsh-plugin-windows-guard](https://www.npmjs.com/package/dsh-plugin-windows-guard) | [GitHub 仓库](https://github.com/Pasumao/dsh-plugin-windows-guard) | Windows 环境防坑：守则技能 + 乱码检测 / 危险写拦截 / 编码诊断修复 |
| [dsh-plugin-context-trim](https://www.npmjs.com/package/dsh-plugin-context-trim) | [GitHub 仓库](https://github.com/Pasumao/dsh-plugin-context-trim) | 会话注入门控：skill / tool / 提示词段落按会话裁剪 |
| [dsh-plugin-future-session](https://www.npmjs.com/package/dsh-plugin-future-session) | [GitHub 仓库](https://github.com/Pasumao/dsh-plugin-future-session) | 现实/未来会话：工具调用由继承全部上下文的未来会话代执行，主上下文只保留「一次调用+一份结论」 |
| [dsh-plugin-agentos](https://www.npmjs.com/package/dsh-plugin-agentos) | [GitHub 仓库](https://github.com/Pasumao/dsh-plugin-agentos) | Agent OS 调度网关：并发/队列/重试/优雅停机 + 混合通道智能调度 |

> 本系列其余插件见 [Pasumao · dsh 插件](https://github.com/Pasumao)；觉得好用欢迎到 GitHub 点 ⭐。

## AI 生成声明

代码与文档由 AI 辅助生成（DeepSeek Harness），均经人工审查与实机验证
（`npm run smoke`：selfcheck + 假 ctx 服务端全链路 + 假客户端渲染）。

## License

[MIT](./LICENSE)
