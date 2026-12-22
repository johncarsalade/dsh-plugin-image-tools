/**
 * dsh-plugin-image-tools 服务端集成冒烟：
 * 用假 ctx 挂载插件（apply），完整验证：
 *   1. 工具以 ask_user_choice / show_images 注册，schema 含 image 字段；
 *   2. ask_user_choice.execute 归一化图片 → ask 请求的 detail 带标记、
 *      选项只剩 label/description；
 *   3. 图片路由能按 /dsh-plugin-image-tools/<pickId>/<index> 与
 *      /dsh-plugin-image-tools/show/<showId>/<index> 出字节和 content-type；
 *   4. 回答映射与清理（pick 条目在答案返回后被删除）；
 *   5. show_images.execute 把图片落盘到系统临时缓存并返回引用绝对文件路径
 *      的 markdown 片段（核心渲染器经 /api/file 文件通道显示），图片注册表
 *      存活（回复渲染需要），路由可访问。
 *
 * 运行：node scripts/smoke-server.mjs
 */
import { strict as assert } from 'node:assert'
import { mkdtempSync, readFileSync, existsSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { apply, IMAGE_CACHE_CONTROL, ROUTE_PREFIX, SHOW_CACHE_DIR } from '../lib/index.js'

const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])

// --- 假 ctx ---
let toolDefs = []
let route = null
let capturedAsk = null
let resolveAsk = null
let preStepHandler = null
const askPromise = new Promise((resolve) => { resolveAsk = resolve })
const storedAttachments = new Map([['att-abc123def456', pngBytes]])
/** 内容寻址附件：注册表里没有它，路由应回退到宿主对象路径。 */
const durableAttachmentId = `sha256:${'ab'.repeat(32)}`
let durableAttachmentPath = null

const ctx = {
  effect(fn) {
    const result = fn()
    return () => { if (typeof result === 'function') result() }
  },
  webServer: {
    host: '127.0.0.1',
    port: 3080,
    register(r) { route = r; return () => {} },
  },
  tools: {
    register(def) { toolDefs.push(def); return () => {} },
  },
  userQuestions: {
    ask(request) {
      capturedAsk = request
      return askPromise
    },
  },
  on(event, handler) {
    if (event === 'agent/pre-step') preStepHandler = handler
    return () => { if (preStepHandler === handler) preStepHandler = null }
  },
  attachments: {
    async readImage(ref) {
      const data = storedAttachments.get(ref.attachmentId)
      if (data === undefined) throw new Error(`attachment not found: ${ref.attachmentId}`)
      return { ref, data }
    },
    /** 内容寻址对象的宿主路径：只有 durableAttachmentBytes 会调用它。 */
    imageHostPath(ref) {
      return ref.attachmentId === durableAttachmentId ? durableAttachmentPath : undefined
    },
  },
  llm: {
    async resolveModelInfo(provider, model) {
      // glm-4.6v 模拟一个自己声明了 image 输入的可视模型。
      return { provider, id: model, name: model, inputModalities: model === 'glm-4.6v' ? ['text', 'image'] : ['text'] }
    },
  },
}

apply(ctx)

const defByName = (name) => toolDefs.find((def) => def.name === name)
const choiceDef = defByName('ask_user_choice')
const showDef = defByName('show_images')
const saveDef = defByName('save_received_images')

// --- 1) 工具定义 ---
assert.ok(choiceDef, 'ask_user_choice 未注册')
assert.ok(choiceDef.parameters.properties.questions.items.properties.options.items.properties.image, '选项 schema 缺少 image 字段')
assert.ok(choiceDef.parameters.properties.questions.items.properties.options.items.properties.label, '选项 schema 缺少 label')
assert.equal(typeof choiceDef.execute, 'function')
assert.ok(showDef, 'show_images 未注册')
assert.ok(showDef.parameters.properties.images.items.properties.image, 'show_images schema 缺少 image 字段')
assert.ok(saveDef, 'save_received_images 未注册')
assert.ok(saveDef.parameters.properties.images.items.properties.attachmentId, 'save_received_images schema 缺少 attachmentId')
assert.equal(typeof preStepHandler, 'function', 'agent/pre-step 监听器未注册')
assert.equal(typeof showDef.execute, 'function')

// --- 2) ask_user_choice 执行：data URI 图片 + 纯文字选项混排 ---
const dataUri = `data:image/png;base64,${pngBytes.toString('base64')}`
const exec = { agent: { session: { header: { cwd: process.cwd() } } }, signal: undefined }
const runPromise = choiceDef.execute({
  questions: [
    {
      id: 'q1',
      question: '选一张图',
      header: '选图',
      multi_select: true,
      options: [
        { label: '方案A (推荐)', description: '第一张', image: { data: dataUri } },
        { label: '方案B' },
        { label: '方案C', image: { data: dataUri } },
      ],
    },
    { id: 'q2', question: '纯文字题', options: [{ label: '是' }, { label: '否' }] },
  ],
}, exec)

// 等 execute 把 ask 请求送出去（假 ask 挂起，等待我们手动回答）
await new Promise((r) => setTimeout(r, 0))
assert.ok(capturedAsk !== null, 'execute 未调用 userQuestions.ask')
assert.equal(capturedAsk.questions.length, 2)
assert.equal(capturedAsk.questions[0].id, 'q1')
assert.equal(capturedAsk.questions[0].multiSelect, true)

// detail 带标记，标记 JSON 为 ASCII
const detail = capturedAsk.questions[0].detail
assert.ok(detail.startsWith('<!--dsh-pick:v1:'), 'detail 缺少标记')
const markerBody = detail.slice('<!--dsh-pick:v1:'.length, detail.indexOf('-->'))
assert.ok(/^[A-Za-z0-9_-]+$/.test(markerBody), '标记 JSON 应为 ASCII base64url')
const marker = JSON.parse(Buffer.from(markerBody, 'base64url').toString('utf8'))
assert.deepEqual(marker, { pickId: marker.pickId, images: [0, 2] })
const pickId = marker.pickId

// 选项只含 label/description（标准字段）
assert.deepEqual(Object.keys(capturedAsk.questions[0].options[0]).sort(), ['description', 'label'])
assert.deepEqual(capturedAsk.questions[0].options[1], { label: '方案B' })
assert.equal(capturedAsk.questions[1].detail, undefined, '纯文字题不应带标记')

// --- 3) 图片路由出图（选择卡） ---
assert.equal(route.kind, 'prefix')
assert.equal(route.path, ROUTE_PREFIX)
let served = null
route.handler(
  { url: `${ROUTE_PREFIX}/${pickId}/0` },
  {
    writeHead(status, headers) { served = { status, headers } },
    end(body) { served.body = body },
  },
)
assert.equal(served.status, 200)
assert.equal(served.headers['content-type'], 'image/png')
assert.equal(served.headers['cache-control'], IMAGE_CACHE_CONTROL, '选择卡图片应下发长缓存')
assert.deepEqual(served.body, pngBytes)
// 越界下标 → 404
let notFound = null
route.handler(
  { url: `${ROUTE_PREFIX}/${pickId}/9` },
  { writeHead(status, headers) { notFound = { status } }, end() {} },
)
assert.equal(notFound.status, 404)

// --- 4) 回答映射 + 清理 ---
resolveAsk({
  answers: [
    { id: 'q1', selected: ['方案A (推荐)', '方案C'] },
    { id: 'q2', selected: [], custom: '自定义' },
  ],
})
const result = await runPromise
assert.deepEqual(result, {
  answers: [
    { id: 'q1', selected: ['方案A (推荐)', '方案C'] },
    { id: 'q2', selected: [], custom: '自定义' },
  ],
})
// finally 已清理：路由再访问应 404
let afterCleanup = null
route.handler(
  { url: `${ROUTE_PREFIX}/${pickId}/0` },
  { writeHead(status) { afterCleanup = { status } }, end() {} },
)
assert.equal(afterCleanup.status, 404, '回答后图片注册表应清理')

// --- 5) show_images：注册 + markdown 片段 + 路由出图（条目存活供渲染） ---
const showResult = await showDef.execute({
  images: [
    { image: { data: dataUri }, caption: '深海鲸鱼封面' },
    { image: { data: dataUri } },
  ],
}, exec)
assert.ok(Array.isArray(showResult.markdown), 'show_images 应返回 markdown 数组')
assert.equal(showResult.markdown.length, 2)
const target0 = showResult.markdown[0].match(/\]\(([^)]+)\)/)?.[1]
assert.ok(target0 && !/^https?:\/\//u.test(target0) && isAbsolute(target0), `目标应为绝对文件路径：${target0}`)
const file0 = decodeURIComponent(target0)
const cacheRoot = SHOW_CACHE_DIR.replace(/\\/gu, '/')
assert.ok(file0.startsWith(`${cacheRoot}/`), `落盘文件应在缓存根目录下：${file0}`)
assert.ok(existsSync(file0), `markdown 引用的文件应已写入：${file0}`)
assert.deepEqual(readFileSync(file0), pngBytes, '落盘字节应与图片一致')
assert.ok(showResult.markdown[0].includes('![深海鲸鱼封面]'), '第一张应带 caption alt')
assert.ok(showResult.markdown[1].includes('![Image]'), '无 caption 时 alt 用默认文案')
const target1 = decodeURIComponent(showResult.markdown[1].match(/\]\(([^)]+)\)/)?.[1] ?? '')
assert.ok(target1.endsWith('/1.png') && existsSync(target1), `第二张应落盘为 1.png：${target1}`)
const showId = file0.match(/\/show\/([^/]+)\//)?.[1]
assert.ok(showId, '无法从落盘路径提取 showId')

// 回复渲染期条目应存活：两张都能出图
let showServed = []
for (const index of [0, 1]) {
  route.handler(
    { url: `${ROUTE_PREFIX}/show/${showId}/${index}` },
    {
      writeHead(status, headers) { showServed.push({ status, headers }) },
      end(body) { showServed[showServed.length - 1].body = body },
    },
  )
}
assert.equal(showServed[0].status, 200)
assert.equal(showServed[0].headers['content-type'], 'image/png')
assert.equal(showServed[0].headers['cache-control'], IMAGE_CACHE_CONTROL, '内嵌图片应下发长缓存')
assert.deepEqual(showServed[0].body, pngBytes)
assert.equal(showServed[1].status, 200)
// 越界 → 404
let showNotFound = null
route.handler(
  { url: `${ROUTE_PREFIX}/show/${showId}/9` },
  { writeHead(status) { showNotFound = { status } }, end() {} },
)
assert.equal(showNotFound.status, 404)
rmSync(join(SHOW_CACHE_DIR, showId), { recursive: true, force: true })
assert.ok(!existsSync(join(SHOW_CACHE_DIR, showId)), '测试收尾应删除落盘缓存')

// show_images 参数校验
await assert.rejects(() => showDef.execute({ images: [] }, exec), /不能为空/)
await assert.rejects(() => showDef.execute({ images: [{ caption: '没有图' }] }, exec), /image 字段/)
await assert.rejects(() => showDef.execute({ images: [{ image: {} }] }, exec), /path \/ url \/ data/)

// --- 6) 盲模型收图：pre-step 重写 → 附件路由 → save_received_images ---
const imgRef = { attachmentId: 'att-abc123def456', mediaType: 'image/png', bytes: pngBytes.byteLength, width: 12, height: 12, name: 'shot.png' }
const userMsg = {
  id: 'm-img-1',
  role: 'user',
  source: { kind: 'direct' },
  content: [
    { type: 'text', text: '看看这张截图' },
    { type: 'image', attachment: imgRef },
  ],
}
const decision = await preStepHandler(
  { agent: { id: 'a1' }, messages: [userMsg], turn: 1, step: 1, signal: undefined },
  async () => ({ kind: 'enter', messages: [userMsg] }),
)
assert.equal(decision.kind, 'enter', 'pre-step 应返回 enter')
assert.equal(decision.messages.length, 1)
const rewritten = decision.messages[0]
assert.equal(rewritten.id, 'm-img-1', '重写后消息 id 保留')
assert.equal(rewritten.content[1].type, 'text', 'image 块应被重写为 text')
assert.ok(rewritten.content[1].text.includes('dshimg:att-abc123def456'), '占位符应含 token')
assert.equal(userMsg.content[1].type, 'image', '原消息不被修改')

// 附件路由：重写登记的 ref 可出字节
let attServed = null
await route.handler(
  { url: `${ROUTE_PREFIX}/attachment/att-abc123def456` },
  {
    writeHead(status, headers) { attServed = { status, headers } },
    end(body) { attServed.body = body },
  },
)
assert.equal(attServed.status, 200)
assert.equal(attServed.headers['content-type'], 'image/png')
assert.equal(attServed.headers['cache-control'], IMAGE_CACHE_CONTROL, '附件回显应下发长缓存')
assert.deepEqual(attServed.body, pngBytes)
// 未知附件 → 404
let attNotFound = null
await route.handler(
  { url: `${ROUTE_PREFIX}/attachment/att-nope000000` },
  { writeHead(status) { attNotFound = { status } }, end() {} },
)
assert.equal(attNotFound.status, 404)

// 内容寻址 id：注册表为空（历史消息 / 重启后）也要能出字节
const durableDir = mkdtempSync(join(tmpdir(), 'dsh-img-durable-'))
durableAttachmentPath = join(durableDir, 'object')
writeFileSync(durableAttachmentPath, pngBytes)
let durableServed = null
await route.handler(
  { url: `${ROUTE_PREFIX}/attachment/${durableAttachmentId}` },
  {
    writeHead(status, headers) { durableServed = { status, headers } },
    end(body) { durableServed.body = body },
  },
)
assert.equal(durableServed.status, 200)
assert.equal(durableServed.headers['content-type'], 'image/png')
assert.equal(durableServed.headers['cache-control'], IMAGE_CACHE_CONTROL)
assert.deepEqual(durableServed.body, pngBytes)
// 形状合法但对象不存在 → 404，不会泄漏宿主路径
let durableMissing = null
await route.handler(
  { url: `${ROUTE_PREFIX}/attachment/sha256:${'0'.repeat(64)}` },
  { writeHead(status) { durableMissing = { status } }, end() {} },
)
assert.equal(durableMissing.status, 404)

// save_received_images：保存到临时 cwd
const tmpCwd = mkdtempSync(join(tmpdir(), 'dsh-img-tools-'))
const saveExec = { agent: { session: { header: { cwd: tmpCwd } } }, signal: undefined }
const saveResult = await saveDef.execute({
  images: [{ attachmentId: 'att-abc123def456' }],
}, saveExec)
assert.equal(saveResult.saved.length, 1)
assert.equal(saveResult.saved[0].error, undefined, `保存不应出错：${saveResult.saved[0].error ?? ''}`)
assert.ok(saveResult.saved[0].path.startsWith(tmpCwd), '应保存到工作区')
assert.ok(existsSync(saveResult.saved[0].path), '文件应落盘')
assert.deepEqual(readFileSync(saveResult.saved[0].path), pngBytes, '文件内容应为附件字节')
assert.equal(saveResult.saved[0].mediaType, 'image/png')
// 未知附件 → 返回 error 字段而非抛错
const badSave = await saveDef.execute({ images: [{ attachmentId: 'att-nope000000' }] }, saveExec)
assert.ok(badSave.saved[0].error, '未知附件应返回 error')
// 参数校验
await assert.rejects(() => saveDef.execute({ images: [] }, saveExec), /不能为空/)

// --- 7) 模型能力补丁（放行盲模型收图） ---
const patchedInfo = await ctx.llm.resolveModelInfo('deepseek', 'deepseek-v4-flash')
assert.ok(Array.isArray(patchedInfo.inputModalities), '补丁后 inputModalities 应为数组')
assert.ok(patchedInfo.inputModalities.includes('image'), '补丁后应声称支持 image 输入')
assert.equal(patchedInfo.id, 'deepseek-v4-flash', '其余元数据应保留')

// --- 8) userImages 模式（默认 auto） ---
// auto + 模型自己声明了 image 输入：图片块原样保留 → 气泡走官方附件样式，原图进模型。
const visionDecision = await preStepHandler(
  { agent: { id: 'a1' }, messages: [userMsg], turn: 1, step: 1, modelSelection: { provider: 'zai', model: 'glm-4.6v' }, signal: undefined },
  async () => ({ kind: 'enter', messages: [userMsg] }),
)
assert.equal(visionDecision.messages[0].content[1].type, 'image', '可视模型不应被重写')
assert.equal(visionDecision.messages[0], userMsg, '可视模型应原样返回消息对象')
// auto + 文本模型（modelSelection 缺失/非可视）：仍重写为占位符（盲模型收图不退化）
const blindDecision = await preStepHandler(
  { agent: { id: 'a1' }, messages: [userMsg], turn: 1, step: 1, modelSelection: { provider: 'deepseek', model: 'deepseek-v4-flash' }, signal: undefined },
  async () => ({ kind: 'enter', messages: [userMsg] }),
)
assert.equal(blindDecision.messages[0].content[1].type, 'text', '文本模型应重写为占位符')

// 迷你 ctx 工厂：验证 always / native 两个非默认模式
function miniCtx() {
  const state = { preStep: null, tools: [], patched: null }
  const ctx = {
    effect(fn) {
      const disposed = fn()
      return typeof disposed === 'function' ? disposed : () => {}
    },
    webServer: { register() { return () => {} } },
    tools: { register(def) { state.tools.push(def); return () => {} } },
    userQuestions: { ask() { throw new Error('unused') } },
    on(event, handler) {
      if (event === 'agent/pre-step') state.preStep = handler
      return () => { if (state.preStep === handler) state.preStep = null }
    },
    attachments: {
      async readImage(ref) { throw new Error(`unused: ${ref.attachmentId}`) },
      imageHostPath() { return undefined },
    },
    llm: {
      async resolveModelInfo(provider, model) {
        return { provider, id: model, name: model, inputModalities: ['text'] }
      },
    },
  }
  return { ctx, state }
}

// always：可视模型也被重写（0.7.1 行为），模型能力补丁仍然生效
{
  const { ctx: alwaysCtx, state } = miniCtx()
  apply(alwaysCtx, { userImages: 'always' })
  const decisionAlways = await state.preStep(
    { agent: { id: 'a2' }, messages: [userMsg], turn: 1, step: 1, modelSelection: { provider: 'zai', model: 'glm-4.6v' }, signal: undefined },
    async () => ({ kind: 'enter', messages: [userMsg] }),
  )
  assert.equal(decisionAlways.messages[0].content[1].type, 'text', 'always 模式应重写')
  const info = await alwaysCtx.llm.resolveModelInfo('deepseek', 'deepseek-v4-flash')
  assert.ok(info.inputModalities.includes('image'), 'always 模式应保留能力补丁')
}

// native：不重写、不打补丁——用户图片完全交回核心
{
  const { ctx: nativeCtx, state } = miniCtx()
  apply(nativeCtx, { userImages: 'native' })
  const decisionNative = await state.preStep(
    { agent: { id: 'a3' }, messages: [userMsg], turn: 1, step: 1, modelSelection: { provider: 'deepseek', model: 'deepseek-v4-flash' }, signal: undefined },
    async () => ({ kind: 'enter', messages: [userMsg] }),
  )
  assert.equal(decisionNative.messages[0], userMsg, 'native 模式不应重写')
  const info = await nativeCtx.llm.resolveModelInfo('deepseek', 'deepseek-v4-flash')
  assert.equal(info.inputModalities.includes('image'), false, 'native 模式不应打能力补丁')
}

// native：不重写、不打补丁——用户图片完全交回核心
{
  const { ctx: nativeCtx, state } = miniCtx()
  apply(nativeCtx, { userImages: 'native' })
  const decisionNative = await state.preStep(
    { agent: { id: 'a3' }, messages: [userMsg], turn: 1, step: 1, modelSelection: { provider: 'deepseek', model: 'deepseek-v4-flash' }, signal: undefined },
    async () => ({ kind: 'enter', messages: [userMsg] }),
  )
  assert.equal(decisionNative.messages[0], userMsg, 'native 模式不应重写')
  const info = await nativeCtx.llm.resolveModelInfo('deepseek', 'deepseek-v4-flash')
  assert.equal(info.inputModalities.includes('image'), false, 'native 模式不应打能力补丁')
}

// --- 9) offload 模式：消息内容一字不动，交给核心的 image/offload 投影 ---
function fakeSession(seq) {
  const appends = []
  return {
    appends,
    ownEvents() { return [{ seq, type: 'user/message', data: userMsg }] },
    deriveEventMessage(event) { return event.data },
    append(type, data) { appends.push({ type, data }); return {} },
  }
}
{
  const { ctx: offCtx, state } = miniCtx()
  apply(offCtx, { userImages: 'offload' })
  const session = fakeSession(244)
  const decisionOff = await state.preStep(
    { agent: { id: 'a4', session }, messages: [userMsg], turn: 1, step: 1, modelSelection: { provider: 'deepseek', model: 'deepseek-v4-flash' }, signal: undefined },
    async () => ({ kind: 'enter', messages: [userMsg] }),
  )
  assert.equal(decisionOff.messages[0], userMsg, 'offload 模式不应改消息内容（气泡由核心渲染官方样式）')
  assert.equal(session.appends.length, 1, '应写入一次 image/offload 决策')
  assert.equal(session.appends[0].type, 'image/offload')
  assert.deepEqual(session.appends[0].data.targets, [{ seq: 244, imageIndexes: [0] }], '应按事件 seq + 图片下标标记')

  // 已标记过的图片不再重复追加
  const session2 = fakeSession(245)
  const markedMsg = { ...userMsg, content: [{ type: 'text', text: '看看这张截图' }, { type: 'image', attachment: imgRef, offloaded: true }] }
  session2.deriveEventMessage = () => markedMsg
  const decisionAgain = await state.preStep(
    { agent: { id: 'a4', session: session2 }, messages: [markedMsg], turn: 1, step: 1, modelSelection: { provider: 'deepseek', model: 'deepseek-v4-flash' }, signal: undefined },
    async () => ({ kind: 'enter', messages: [markedMsg] }),
  )
  assert.equal(decisionAgain.messages[0], markedMsg, '已投影过的消息应原样返回')
  assert.equal(session2.appends.length, 0, '已 offload 的图片不应重复追加')

  // 拿不到 session：回退到文本重写，盲模型收图不退化
  const { ctx: offCtx2, state: state2 } = miniCtx()
  apply(offCtx2, { userImages: 'offload' })
  const decisionFallback = await state2.preStep(
    { agent: { id: 'a5' }, messages: [userMsg], turn: 1, step: 1, modelSelection: { provider: 'deepseek', model: 'deepseek-v4-flash' }, signal: undefined },
    async () => ({ kind: 'enter', messages: [userMsg] }),
  )
  assert.equal(decisionFallback.messages[0].content[1].type, 'text', '无 session 时应回退到文本重写')
  assert.ok(decisionFallback.messages[0].content[1].text.includes('dshimg:att-abc123def456'), '回退路径仍应带 token')
}

console.log('[dsh-plugin-image-tools] server smoke passed')
