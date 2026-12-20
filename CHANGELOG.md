# Changelog

## [0.7.4-ours.2] - 2026-12-05

- Theme: the choice card is now aligned with the native `ask_user_question` card — card
  chrome (elevation stroke, panel shadow, radius, size cap), option rows (radius, border,
  selected state), 20px number chips, the 14px checkbox (20px seat, `label-primary`
  checked fill with a visible foreground check), the "Recommended" badge tokens, the
  footer buttons (native base/outline/primary fills, `.4` disabled), and the custom-answer
  row/textarea (focus-within states, business-primary caret/focus). Hover rules follow the
  native `@media (hover: hover)` convention.
- Fix: the custom-answer row's left edge and its checkbox/text alignment now match the
  option rows (8px left padding, flex-start, 24px input line-height).
- Fix: restored a 70vh/620px card height cap so typical pages (4 image cards + options)
  fit without a scrollbar.
- Fix: the checked checkbox now shows its check glyph (layered above the fill instead of
  underneath it), and the 14px box is centered in the 20px indicator seat.
- Behavior: the custom-answer row now mirrors native — highlighted while focused (only
  when no single-select option is chosen) and kept highlighted after text is typed; an
  option stays selected until typing actually clears it.
- Behavior: on image cards, the "Recommended" badge sits on its own left-aligned line
  under the image name (pill shrinks to the text width); in single-select questions the
  recommended image is preselected when exactly one option carries the `(Recommended)`
  marker.

## [0.7.4-ours.1] - 2026-12-05

- Fix: the **choice-card Lightbox was clipped to the bottom half of the window under
  DSH 0.2.2-rc.3** — that version's composer seat carries `will-change: transform`, which
  makes it the containing block for `position: fixed` descendants. The Lightbox now
  renders via `createPortal(…, document.body)` (matching the imperative `openImageZoom`),
  so the enlarged image displays fully and zoom/pan work again.
- Fix: wheel/double-click zoom now anchors the cursor to the image's actual layout
  top-left (`getBoundingClientRect`); overlay padding, the caption, and the zoom bar no
  longer skew the zoom.
- Docs: README/README.en compatibility sections updated to the tested DSH `0.2.2-rc.3`.

## [0.7.6] - 2026-12-19

- 修复：`show_images` 回复内嵌图片在 **DSH Desktop 原生窗口无法显示**
  （GitHub issue #6）。根因有两层：① 旧版 markdown 拼绝对回环 URL
  （`http://127.0.0.1:<port>/...`），Desktop 渲染页面对它的请求按跨站处理且
  不携带凭据，被宿主信任栅栏/认证层拒绝（403/401；桌面壳只对
  `dsh-app://app/...` 转发附加凭据）；② 改回站点相对路径也不行——核心 markdown
  渲染器会把 `/` 开头的目标当作**工作区文件路径**改写为 `/api/file?path=...`
  按磁盘文件读取（404），且对加载失败的图片一次性替换为「图片无法预览」文本，
  客户端事后无法补救。
- 修复方案：`show_images` 把图片字节落盘到系统临时缓存
  （`<os.tmpdir()>/dsh-plugin-image-tools/show/<showId>/<index>.<ext>`），返回
  引用**绝对文件路径**的 markdown 片段。核心渲染器把绝对文件路径改写为宿主
  `/api/file` 文件通道（Desktop 下即 `dsh-app://app/api/file`，桌面壳带凭据转发；
  Web GUI 同源直达），两端都能出图，并自动获得核心原生样式、点击放大与大图
  预览；`/api/file` 的版本化 URL 带 1 年 immutable 缓存，「见过就不消失」的
  兜底更强。缓存目录随 30 分钟 TTL 清理同步删除。
- 清理：删除不再使用的 `originOf()` 导出；`showImagesTool` 不再需要 `ctx` 参数；
  新增纯函数 `imageMarkdownTarget`（路径 → markdown 引用目标，正斜杠化 +
  空格/圆括号/#/? 百分号编码）。内存注册表与 `/show/` 路由保留（旧格式历史
  消息仍可出图，客户端增强逻辑不变）。selfcheck / smoke-server 断言与
  README（中英）、`设计说明.md` 同步更新。

## [0.7.5] - 2026-12-17

- 界面文案改为英文（PR #5，感谢 @Grabli666）：选择卡、图片缩放/查看器与错误文案统一英文；
  用户图片占位符改为 `📷 Image sent by the user (name) dshimg:<attachmentId>`；补全图片回显的
  alt/title 与 Lightbox 关闭按钮文案，`show_images` 无 caption 时的 alt 回退改为 `Image`。
- 整理：zh / en 语言环境共用同一套英文文案，去掉两份重复且措辞不一致的字典；
  selfcheck / smoke 同步新占位符与默认 alt 断言；`package.json` 英文描述校对；
  更新 `设计说明.md` 占位符示例与 README 的界面语言/截图说明。
- 修复：适配 DSH `0.3.0-rc.3` 主题 token——选择卡主按钮（Submit / Next）改用
  `--dsw-alias-button-primary-fill` / `--dsw-alias-button-primary-hover` 与
  `--dsw-alias-label-primary-foreground`（此前套用中性的
  `--dsw-alias-interactive-bg-active`，在 0.3.0 里是半透明灰，按钮看起来永远是灰的）；
  选中勾选、多选 checkbox 与卡片选中描边改用 `--dsw-alias-label-primary` 系列；
  卡片阴影改用 `--dsw-elevation-panel`（旧 `--dsw-shadow-lv2` 在 0.3.0 已不存在）。
- 修复：样式注入改为热重载时复用已有 `<style>` 节点并刷新内容（此前只在节点不存在时
  写入 CSS，HMR 换掉 JS 模块后旧 CSS 仍残留，按钮配色修复不生效）。

## [0.7.4] - 2026-11-28

- 清理：删除 `peerDependencies` 里的 `@deepseek-ai/cordis`。本插件源码不 import 任何
  `@deepseek-ai/*` 包（零运行时依赖策略不变），dsh 的安装兼容闸门也只看
  `@deepseek-ai/dsh` 与 `@deepseek-ai/dsh-*` 的 peer，cordis peer 只会在全新 profile
  安装时打印多余的 peer 警告。
- 加固：三个工具的 `execute` 对 `args` 空值兜底（原始 JSON Schema 工具的入参宿主不校验，
  缺帧 / 非法 JSON 会原样进入 `execute`）；`ask_user_choice` 拒绝空 `questions`
  （此前会带着零道题去走 `ctx.userQuestions.ask`）。
- 文档：README 安装命令 `--profile web` 改为 `--profile <你的 profile>`，重启说明改为
  「Desktop 重启应用」（DSH Desktop 时代）；示例图片 URL 去掉固定 3080 端口；README 配置段
  `userImages` 注释补上 `offload`；
  README.en 补齐中文版已有的 `userImages` 配置表（中英对齐）并同步上述措辞；兼容性一节补
  DSH `0.2.2-rc.5` 包树复核结论（全部宿主 API 在位、签名一致）；移除对已弃用
  `dsh-plugin-choice-refresh` 的提及。
- 测试：selfcheck 新增「三个工具对 null / 非对象 args 兜底报错」「ask_user_choice 拒绝空
  questions」用例（34 → 37 项）。

## [0.7.3] - 2026-11-11

> 原计划的 0.7.2（userImages auto/native/always）与 0.7.3（offload）两批改动同属 PR #3
> （2026-11-07 合入），合并为一次发布；0.7.2 跳号未占用。

- 新增：**用户发来的图片不再一律被重写**。`agent/pre-step` 的重写改为按当前步骤的模型
  能力决定（新配置 `userImages`，默认 `auto`）：模型自己声明了 `image` 输入时图片块
  原样保留——原图直接进模型（原生视觉），用户气泡由核心按官方附件样式渲染、点击可放大，
  插件的 `dshimg:` 占位符与自绘图片不再出现；只对看不到图的模型重写为文本占位符
  （`save_received_images` 链路完全不变）。
  - 判断用**打补丁前**的 `resolveModelInfo`：能力补丁会把 `image` 无条件补上，用它判断
    等于永远为真。读不到元数据（或该步没有 `modelSelection`）时按「看不到图」处理，
    仍然重写——宁可给占位符，也不让文本-only 适配器收到图片块抛 `UNSUPPORTED_CONTENT`。
  - `userImages: 'always'` 恢复 0.7.1 的无条件重写；`userImages: 'native'` 连模型能力
    补丁都不打，用户图片完全交回核心。
  - 原因：0.4.0 起「盲模型收图」的重写是无条件的，连声明了 image 输入的模型也拿不到原图，
    视觉模型用户必须先停用插件才能看原生图（Issue #1 第 3 条）。重写只为解决
    `UNSUPPORTED_CONTENT`，对能看图的模型来说是纯副作用。
- 新增：`userImages: 'offload'`——**完全不改消息内容**的可选模式。看不到图的模型改为让核心按
  官方 `image/offload` 决策投影（`session.append('image/offload', { targets })`，与
  `@deepseek-ai/dsh-compaction-image-offload` 同一条路）：消息事件与气泡样式不变，气泡里仍是
  官方的附件缩略图，只有请求投影把图片块换成核心的占位文本（`offloadedImageText`，含完整
  attachmentId，`save_received_images` 可直接用）。
  - 为什么不直接把消息里的图片块标成 `offloaded: true`：核心的会话格式校验对图片块只放行
    `{ type, attachment }` 两个键（`assertReleasedV0Keys(block, ['type','attachment'])`），
    多出的字段一旦随消息落盘，会话会读取失败。标记只能由核心在请求投影阶段生成。
  - 写入失败（旧核心、拿不到 `session`）或无 session 时自动回退到文本重写，盲模型收图不退化。
- 测试：selfcheck 34 项（新增 `normalizeUserImagesMode` / `acceptsImageInput` / `modelSeesImages` /
  `offloadUserImages` / `recordMessageImageRefs` / `hasLiveImageBlocks` 用例）；`smoke-server` 增加
  auto（可视/文本模型两种分支）/ always / native（含「native 不打能力补丁」）/ offload 四组断言
  （不改消息 / targets 形态 / 已投影不重复追加 / 无 session 回退）。

## [0.7.1] - 2026-10-19

- 修复用户上传的图片不显示：DSH 0.2.0-rc.2 起附件 id 改为内容寻址的 `sha256:<64 hex>`，
  `dshimg:` token 正则（`lib/client.js` 与 `lib/index.js` 两处）此前只接受 `[A-Za-z0-9_-]`，
  `sha256` 仅 6 个字符且冒号不在字符类中，导致占位符永远匹配不到、气泡不插入图片。
  现放行 `:`，新旧 UUID/短 id 均兼容（Issue #1 / PR #2，感谢 @LinZap）。
- 修复历史消息 / 重启后 404：`/attachment/<id>` 在内存注册表未命中时，回退到附件存储的
  归一化对象（`ctx.attachments.imageHostPath` + 魔数嗅探），不再依赖 30 分钟 TTL 与进程生命周期。
- 测试：`selfcheck` / `smoke-client` 增加 `sha256:<64 hex>` id 断言；`smoke-server` 增加
  「注册表为空 → 200」与「对象不存在 → 404」。

## [0.7.0] - 2026-09-30

- **移除与原生重复的功能**：聊天栏任意图片点击放大（含滚轮缩放/拖拽平移）自 DSH 0.2.0 起由原生
  `dsh-client-ui-attachment` 的 lightbox 提供，本插件整体移除该增强——非插件来源的图片不再被
  扫描/加光标/拦截点击，全部交还原生；插件自己图片路由（show/attachment）的放大与
  `dshimg:` 占位符回显保留。清理 `isInteractiveContext` / `isContentSized` / `CHAT_FLOW_SELECTOR` 等死代码。
- 适配 dsh 0.2.0 PendingQuestion dismiss 变更：0.2.0 移除 `PendingQuestion.cancel()`（改为
  `dismiss()` + `dismissal: 'hide'|'cancel'`），原鸭子检查 `typeof value.cancel === 'function'`
  恒 false 导致图片选择卡在 0.2.0 下完全不认领、认领后放弃整组问题会 TypeError；现认领守卫只要求
  `answer` + `questions`（兼容两个版本），放弃时优先 `cancel`、缺失回退 `dismiss`，`dismissal === 'hide'`
  （有 callId，dismiss 只收起面板不结束请求）时改为就地提示「让模型重新提问」，不抛错不自动重发。

## [0.6.8] - 2026-09-12

- 加固：`show_images` 工具防漏贴增强。实测部分模型（如 glm 系）调用成功后会把片段忘在工具结果里，
  只在正文写「图在上面」导致用户看不到任何图片。现三重防线：
  - 工具 description 开头显式声明「本工具本身不会把图片显示给用户，不粘贴片段 = 用户什么都看不到」，
    并禁止只说「见上图」而不粘贴；
  - 执行结果的 `note` 升级为醒目警告（⚠️【必做】），并把 markdown 片段直接内嵌进 note 正文，
    模型即使漏看 `markdown` 数组也能从 note 里原样取到片段；
  - 自检 27 项全部通过，行为不变，仅提示文本增强。

## [0.6.7] - 2026-09-11

- 修复：多图消息的加载失败降级提示此前会错误标到最后一张图，现逐图对应；
- 修复：放大层重复打开不再泄漏键盘 / 缩放监听；
- 修复：聊天内图片条改为叠加插入方式，不干扰 React 渲染；
- 安全：`save_received_images` 的 `dir` 参数拒绝绝对路径与 `..`（仅允许工作区内相对路径）；
- 加固：图片服务路由错误处理加固。

## [0.6.6] - 2026-09-04

- 文档：中英 README 新增「兼容性」节——实测于 dsh 0.1.2-rc.1；选择卡 0.6.5 起适配
  `pendingInteraction` / `PendingQuestion` 新协议；聊天图片放大依赖的 `data-chat-flow`
  容器、`dshimg:` 占位符、lightbox 已逐一核验保留；测试基建自带 react/react-dom@19
  devDependencies，`npm run smoke` 不再依赖宿主安装布局。
# Changelog

## [0.6.5] - 2026-09-04

- 适配 dsh 0.1.2-rc.1：conversation.composer 链条目 select 入参由 `{interactions}` 改为 `{pendingInteraction}`（原生 PendingQuestion 单对象），按 questions/answer/cancel 鸭子类型认领带图片标记的问题批，plan-review 放行；
- 待答载体 PendingChoice 改为包装 PendingQuestion（`.answer({answers})` / `.cancel()` 直调，替代旧 `wait.respond` 协议）；
- DOM 增强部分（data-chat-flow 容器、dshimg 占位符、lightbox）经核验在新版 dsh-client-ui-chat 中锚点全部保留，无需改动。
# Changelog

## [0.6.4] - 2026-08-29

- 文档：「实现要点」整节下移到「模型用法示例」之后（访客先看价值再看原理）；
- 元数据：npm description 补齐第三个工具 save_received_images，keywords 12 → 19；
- 新增英文版 README.en.md 与双语切换行；CHANGELOG.md 纳入 npm files。
## [0.6.3] - 2026-08-25

- 相关插件段新增 dsh-plugin-windows-guard（Windows 环境防坑守则 skill 插件，互相引流）。


## [0.6.2] - 2026-08-21

- 修复：**历史消息里的图片"见过就消失"**——图片路由（选择卡 pick / 回复内嵌
  show / 附件回显 attachment）此前只下发 `Cache-Control: private, max-age=300`
  （5 分钟），且图片字节仅存服务端内存注册表（30 分钟 TTL / 重启即失效）。当
  源文件在文件夹里被删除/覆盖、或注册表条目过期后，浏览器刷新/回看历史消息
  会重新向服务端请求图片 → 404，图片加载不出来。
  现在三个路由统一改为 `Cache-Control: private, max-age=2592000, immutable`
  （30 天）。这些 URL 是内容寻址的（pickId/showId 为 UUID、attachmentId 为内容
  哈希），同一 URL 的字节永不变，下发 immutable 长缓存完全安全：图片一旦在
  浏览器里加载成功，字节就留在浏览器本地缓存，此后源文件消失、TTL 清理、
  进程重启都不影响——浏览器直接命中缓存，不再向服务端发请求。
- 测试：smoke-server 增加三处路由的 `cache-control` 长缓存断言。

## [0.6.1] - 2026-08-19

- README：新增「相关插件」互相引用段（列出同系列已发布插件，npm / GitHub 链接 + 一句话说明），互相引流。
- 修复：**放大后拖拽看不到图片右侧/下侧**——此前放大层的基准尺寸（`base`）在
  打开时用 `getBoundingClientRect` 一次性实测，若在图片加载完成前缩放（或之后
  视口变化，如 Ctrl+滚轮页面缩放），基准就失效，平移被钳死在 0，拖不到图片右半
  部分。现改为**从图片自然尺寸 + 当前视口实时推导基准**（新增纯函数
  `fitBaseSize`，与 `.dshpick-lightboxFigure img` 的 CSS 约束一致），每次缩放/
  平移/视口变化（监听 `resize`）都重新钳制，左右/上下边缘均可拖到；图片加载前
  不做任何缩放变换，无闪位。
- 测试：冒烟测试更新 `clampPan`（新基准形状 `{w0,h0}`）并新增 `fitBaseSize`
  用例（宽图/高图/小于约束/小视口）。

## [0.6.0] - 2026-08-19

- 新功能：**放大层内图片缩放**——聊天栏图片点击放大后，可用**滚轮缩放图片**
  （普通滚轮即可，光标中心缩放）、底部的 −/+/重置 按钮、**双击**在 1x 与 2.5x 间
  切换、放大后**拖拽平移**、快捷键 `+`/`-`/`0`/`Esc`。
  命令式放大层（聊天图片）与 React 选择卡 Lightbox（ask_user_choice 选项图）
  共用同一套缩放参数与样式。
- 说明：`Ctrl+滚轮` 是**浏览器级页面缩放**（Chrome/Edge/Firefox 在浏览器进程处理，
  网页无法用 preventDefault 拦截）；事件到达页面时这里也会同步缩放图片并尽力
  阻止，但页面缩放本身拦不住——放大图片请用普通滚轮或 + 按钮。
- 实现：新增纯函数 `clampZoom` / `wheelZoomFactor` / `zoomTranslate`（光标中心缩放）/
  `clampPan`（平移钳制：小于视口回中、超出视口限位保证图像覆盖视口）；放大层
  遮罩加 `overflow:hidden`、控制条与抓取光标样式。
- 测试：客户端冒烟测试新增缩放纯函数用例（范围钳制、滚轮方向、光标中心不动性、
  平移钳制边界）。

## [0.5.0] - 2026-08-19

- 新功能：**聊天栏所有图片点击放大**——不止插件自己的图片，模型回复 markdown
  渲染出的任意 http(s) 图片（聊天消息列 `[data-chat-flow]` 内的内容图）现在都
  支持点击放大查看（复用 Lightbox 样式，Esc / 点遮罩 / 关闭按钮退出）。
  判定规则：插件图片（show/attachment 路由）无条件放大；其他图片要求位于聊天栏、
  不在按钮/链接等交互控件内（附件缩略图等保留各自原生 lightbox）、且达到内容图
  尺寸阈值（渲染宽 ≥ 40px 或自然宽 ≥ 160px，跳过图标/头像）。
- 修复：`show_images` 回复内嵌图片此前**无法放大**——markdown 里是绝对 URL
  （`http://host:port/dsh-plugin-image-tools/show/...`），而增强器观察器用
  `img[src^="/dsh-plugin-image-tools/show/"]` 前缀匹配，绝对 URL 永远扫不到，
  圆角样式与点击放大都不生效。现改为按内容包含匹配（`img[src*="..."]`），
  并新增 document 级点击委托作为统一放大入口（不再逐图挂监听）。
- 增强：盲模型收图回显、选择卡、插件内嵌图片的放大行为保持不变（委托统一处理，
  选择卡内图片仍由卡片自己的放大逻辑负责）。
- 测试：客户端冒烟测试新增 `isPluginImageSrc` / `isZoomableChatImage` 纯函数用例
  （聊天栏内外、小图标、按钮内、选择卡内、插件图无条件放大等）。

## [0.4.1] - 2026-08-19

- 修复：`ask_user_choice` 对必填/类型字段做服务端校验（与浏览器端
  `muxFrameSchema` 的 `askUserQuestionItemSchema` 对齐）。此前模型偶发漏传
  `question`（或 `id`/`label` 等）字段时，服务端原样转发，浏览器 zod 解析把
  `question/requested` 整帧丢弃，选择卡静默不渲染——用户只见模型文字而看不到
  图片卡，最终只能手动停止（`ASK_ABORTED`）。现在缺失/类型错误会在服务端抛
  面向模型的清晰错误，模型自我修正后重新调用即可。
- 修复：选择卡图片注册表按**原始选项下标**存图（此前是只含带图选项的紧凑数组）。
  当带图选项下标不从 0 开始连续（如图片选项前面有文字选项）时，客户端
  `/pickId/<原始下标>` 的图片 URL 会错位或 404；现在一一对应。
- 测试：冒烟测试扩展覆盖必填校验与下标对应。

## [0.4.0] - 2026-08-17

- 新功能：**盲模型收图**（无视觉输入模型接收用户图片，作为文件处理）：
  - `agent/pre-step` 监听器把消息里的 image 内容块重写为文本占位符
    `📷 用户发来的图片 dshimg:<attachmentId>`——文本-only 适配器不再抛
    `UNSUPPORTED_CONTENT`，回合正常进行；
  - `ctx.llm.resolveModelInfo` 能力补丁（保留原方法，`inputModalities` 补 `image`）——
    放行 apiproxy 的 prompt 入队校验（`MODEL_DOES_NOT_SUPPORT_IMAGES`）；卸载时还原；
  - 新工具 `save_received_images`：按 attachmentId 经 `ctx.attachments.readImage`
    取回附件字节并落盘工作区（默认 `received/`），返回路径与元数据；
  - 新路由 `/dsh-plugin-image-tools/attachment/<attachmentId>`：用户气泡回显图片；
  - 客户端增强器识别 `dshimg:` 占位符，在用户气泡里替换为可放大的图片。
- 效果图换为真实 Web GUI 截图（用户提供），删除程序化合成脚本。
- 冒烟测试扩展：pre-step 重写、附件路由、save_received_images 落盘、llm 补丁。

## [0.3.1] - 2026-08-17

- 修复：选择卡与消息列对齐——CSS 变量加缺省回退（防止主题变量缺失时卡片全宽贴左）、
  标题/说明/图片网格/选项行统一 24px 左缩进、顶部留白加大。
- 修复：回复内嵌图片加载失败时的降级样式。
- 文档：README 效果图按修复后布局重新合成（docs/mockup-*.png），docs 纳入发布内容。

## [0.3.0] - 2026-08-17

- 更名：`dsh-plugin-pickimages` → `dsh-plugin-image-tools`（目录/包名/bundle id/
  路由前缀 `/dsh-plugin-image-tools`/客户端模块 id 全量同步，novel 插件引用一并更新）。
- 新功能：`show_images` 工具——在回复正文中展示图片（图片与文字混排），
  返回绝对 URL 的 markdown 片段，客户端对 `/dsh-plugin-image-tools/show/` 图片做
  渐进增强（圆角样式、悬停说明、点击放大查看、加载失败降级）。
- 图片注册表拆分为 picks（选择卡，回答即释放）与 shows（回复内嵌，TTL 清理）；
  路由支持 `/<pickId>/<index>` 与 `/show/<showId>/<index>` 两种形态。
- 冒烟测试扩展：show_images 全链路（注册→markdown→路由出图→存活）、originOf/safeAlt 纯函数。

## [0.2.0] - 2026-08-17

- 图片选择卡新增放大查看（Lightbox）：点击缩略图或放大镜弹出大图，Esc/点遮罩/关闭按钮退出。
- 图片/文字/图文混排选项、多题分页、多选、自定义答案、推荐标注等交互完善。

## [0.1.0] - 2026-08-17

- 首个版本（`dsh-plugin-pickimages`）：`ask_user_choice` 图片/图文混合选项工具，
  detail 不可见标记 + 内存图片注册表 + 自定义图片路由，纯插件实现不改核心包。
