/**
 * dsh-plugin-image-tools 自检：对 lib/index.js 导出的纯函数做离线冒烟测试。
 * 运行：node scripts/selfcheck.mjs
 */
import { strict as assert } from 'node:assert'
import {
  sniffMediaType,
  resolveMediaType,
  buildPickMarker,
  parsePickMarker,
  loadOptionImage,
  safeAlt,
  imageMarkdownTarget,
  mediaTypeToExt,
  imagePlaceholderText,
  extractImageTokenIds,
  rewriteMessageImages,
  normalizeUserImagesMode,
  acceptsImageInput,
  modelSeesImages,
  recordMessageImageRefs,
  offloadUserImages,
  choiceTool,
  showImagesTool,
  saveReceivedImagesTool,
  MAX_IMAGE_BYTES,
} from '../lib/index.js'

let passed = 0
async function ok(name, fn) {
  await fn()
  passed += 1
  console.log(`  ok  ${name}`)
}

async function main() {
  console.log('[dsh-plugin-image-tools] selfcheck')

  // --- userImages 模式 ---
  await ok('normalizeUserImagesMode 回落默认 auto', () => {
    assert.equal(normalizeUserImagesMode(undefined), 'auto')
    assert.equal(normalizeUserImagesMode('nope'), 'auto')
    assert.equal(normalizeUserImagesMode('always'), 'always')
    assert.equal(normalizeUserImagesMode('native'), 'native')
  })
  await ok('acceptsImageInput 只认 image 模态', () => {
    assert.equal(acceptsImageInput(['text', 'image']), true)
    assert.equal(acceptsImageInput(['text']), false)
    assert.equal(acceptsImageInput(undefined), false)
    assert.equal(acceptsImageInput('image'), false)
  })
  await ok('normalizeUserImagesMode 支持 offload', () => {
    assert.equal(normalizeUserImagesMode('offload'), 'offload')
  })
  await ok('offloadUserImages 缺 session / 缺能力时返回 false', () => {
    assert.equal(offloadUserImages(undefined), false)
    assert.equal(offloadUserImages({ id: 'a' }), false)
    assert.equal(offloadUserImages({ session: { append() {} } }), false)
    assert.equal(offloadUserImages({ session: { append() {}, ownEvents() { return [] }, deriveEventMessage() { return null } } }), false)
  })
  await ok('offloadUserImages 按 seq + 图片下标生成 targets', () => {
    const appended = []
    const session = {
      append(type, data) { appended.push({ type, data }) },
      ownEvents() {
        return [
          { seq: 7, type: 'user/message' },
          { seq: 8, type: 'assistant/message' },
          { seq: 9, type: 'tool/result' },
        ]
      },
      deriveEventMessage(event) {
        if (event.seq === 7) return { content: [{ type: 'image', attachment: { attachmentId: 'att-a' } }, { type: 'image', attachment: { attachmentId: 'att-b' }, offloaded: true }] }
        if (event.seq === 9) return { content: [{ type: 'text', text: 'no image' }] }
        return { content: [{ type: 'image', attachment: { attachmentId: 'att-c' } }] }
      },
    }
    assert.equal(offloadUserImages({ session }), true)
    assert.deepEqual(appended, [{ type: 'image/offload', data: { targets: [{ seq: 7, imageIndexes: [0] }] } }])
  })
  await ok('recordMessageImageRefs 不改消息', () => {
    const messages = [{ content: [{ type: 'text', text: 'x' }, { type: 'image', attachment: { attachmentId: 'att-d' } }] }]
    const before = JSON.stringify(messages)
    recordMessageImageRefs(messages)
    assert.equal(JSON.stringify(messages), before)
    recordMessageImageRefs(undefined)
    recordMessageImageRefs([null, { content: 'nope' }])
  })
  await ok('modelSeesImages 用原始方法判断、异常按看不到图', async () => {
    const seesText = async () => ({ inputModalities: ['text'] })
    const seesImage = async () => ({ inputModalities: ['text', 'image'] })
    assert.equal(await modelSeesImages(seesImage, null, { provider: 'p', model: 'm' }), true)
    assert.equal(await modelSeesImages(seesText, null, { provider: 'p', model: 'm' }), false)
    assert.equal(await modelSeesImages(seesImage, null, undefined), false)
    assert.equal(await modelSeesImages(seesImage, null, { provider: 'p' }), false)
    assert.equal(await modelSeesImages(async () => { throw new Error('boom') }, null, { provider: 'p', model: 'm' }), false)
  })

  // --- sniffMediaType ---
  await ok('sniff PNG', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])
    assert.equal(sniffMediaType(png), 'image/png')
  })
  await ok('sniff JPEG', () => {
    assert.equal(sniffMediaType(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg')
  })
  await ok('sniff WebP', () => {
    const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP')])
    assert.equal(sniffMediaType(webp), 'image/webp')
  })
  await ok('sniff GIF', () => {
    assert.equal(sniffMediaType(Buffer.from('GIF89a')), 'image/gif')
  })
  await ok('sniff unknown -> undefined', () => {
    assert.equal(sniffMediaType(Buffer.from('hello world')), undefined)
  })

  // --- resolveMediaType ---
  await ok('resolve by magic bytes', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    assert.equal(resolveMediaType(undefined, png), 'image/png')
  })
  await ok('resolve honors declared type', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    assert.equal(resolveMediaType('png', png), 'image/png')
    assert.equal(resolveMediaType('image/png', png), 'image/png')
  })
  await ok('resolve rejects mismatch', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    assert.throws(() => resolveMediaType('jpeg', png), /不符/)
  })
  await ok('resolve rejects unsupported', () => {
    assert.throws(() => resolveMediaType('image/bmp', Buffer.from([0x42, 0x4d])), /不支持/)
    assert.throws(() => resolveMediaType(undefined, Buffer.from('nope')), /无法识别/)
  })

  // --- 标记编解码 round-trip（ASCII JSON，客户端 atob 可直接解析） ---
  await ok('marker round-trip', () => {
    const marker = buildPickMarker('abc-123', [0, 2, 5])
    const parsed = parsePickMarker(marker + '\n\n补充说明')
    assert.deepEqual(parsed, { pickId: 'abc-123', images: [0, 2, 5], human: '\n\n补充说明' })
    assert.ok(/^[A-Za-z0-9_-]+$/.test(marker.slice('<!--dsh-pick:v1:'.length, marker.length - '-->'.length)))
  })
  await ok('marker absent -> null', () => {
    assert.equal(parsePickMarker(undefined), null)
    assert.equal(parsePickMarker('普通 detail'), null)
    assert.equal(parsePickMarker('<!--dsh-pick:v1:broken-->'), null)
  })

  // --- imageMarkdownTarget（落盘路径 → markdown 图片引用目标） ---
  await ok('imageMarkdownTarget normalizes separators and encodes', () => {
    assert.equal(
      imageMarkdownTarget('C:\\Users\\a b\\x(1)#q?.png'),
      'C:/Users/a%20b/x%281%29%23q%3F.png',
    )
    assert.equal(imageMarkdownTarget('D:/纯聊天/图.png'), 'D:/纯聊天/图.png')
  })

  // --- safeAlt（caption → markdown alt 安全文本） ---
  await ok('safeAlt keeps normal caption', () => {
    assert.equal(safeAlt('深海鲸鱼封面'), '深海鲸鱼封面')
  })
  await ok('safeAlt strips markdown-breaking chars', () => {
    assert.equal(safeAlt('A]B\nC\rD'), 'A B C D')
    assert.equal(safeAlt('   '), 'Image')
    assert.equal(safeAlt(undefined), 'Image')
  })

  // --- 盲模型收图：媒体类型/占位符/token 提取/消息重写 ---
  await ok('mediaTypeToExt maps', () => {
    assert.equal(mediaTypeToExt('image/png'), '.png')
    assert.equal(mediaTypeToExt('image/jpeg'), '.jpg')
    assert.equal(mediaTypeToExt('image/webp'), '.webp')
    assert.equal(mediaTypeToExt('image/gif'), '.gif')
    assert.equal(mediaTypeToExt('image/bmp'), '')
  })
  await ok('imagePlaceholderText embeds token', () => {
    const text = imagePlaceholderText({ attachmentId: 'abc123def456', mediaType: 'image/png', width: 10, height: 20 })
    assert.ok(text.includes('dshimg:abc123def456'), '占位符应含 token')
    assert.ok(text.includes('Image sent by the user'), '占位符应说明是图片')
  })
  await ok('extractImageTokenIds finds ids', () => {
    assert.deepEqual(extractImageTokenIds('📷 Image sent by the user dshimg:aaa111bbb222 and dshimg:ccc333ddd444 and dshimg:aaa111bbb222'), ['aaa111bbb222', 'ccc333ddd444'])
    // dsh 0.2.0-rc.2 起附件 id 是内容寻址的 sha256:<64 hex>
    const contentAddressed = `sha256:${'a'.repeat(64)}`
    assert.deepEqual(extractImageTokenIds(`📷 Image sent by the user (p.png) dshimg:${contentAddressed}`), [contentAddressed], '内容寻址 id 应完整保留')
    assert.deepEqual(extractImageTokenIds('没有 token'), [])
    assert.deepEqual(extractImageTokenIds(undefined), [])
  })
  await ok('rewriteMessageImages replaces image block', () => {
    const ref = { attachmentId: 'abc123def456', mediaType: 'image/png', bytes: 4, width: 10, height: 20, name: 'shot.png' }
    const message = { id: 'm1', role: 'user', source: { kind: 'direct' }, content: [
      { type: 'text', text: '看看这张图' },
      { type: 'image', attachment: ref },
    ] }
    const rewritten = rewriteMessageImages(message)
    assert.ok(rewritten !== null, '应返回重写后的消息')
    assert.equal(rewritten.id, 'm1', 'id 保留')
    assert.equal(rewritten.content.length, 2)
    assert.equal(rewritten.content[0].type, 'text')
    assert.equal(rewritten.content[1].type, 'text', 'image 块应变为 text 块')
    assert.ok(rewritten.content[1].text.includes('dshimg:abc123def456'), '占位符应含 token')
    assert.ok(Object.isFrozen(rewritten), '新消息应冻结')
    // 原消息不被修改
    assert.equal(message.content[1].type, 'image')
  })
  await ok('rewriteMessageImages leaves text-only messages alone', () => {
    const message = { id: 'm2', role: 'user', source: { kind: 'direct' }, content: [{ type: 'text', text: 'hi' }] }
    assert.equal(rewriteMessageImages(message), null)
    assert.equal(rewriteMessageImages(null), null)
    assert.equal(rewriteMessageImages({ id: 'x', content: 'not-array' }), null)
  })

  // --- loadOptionImage：data URI / path（url 需要网络，跳过） ---
  await ok('load data URI', async () => {
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const data = `data:image/png;base64,${pngBytes.toString('base64')}`
    const loaded = await loadOptionImage({ data }, process.cwd())
    assert.equal(loaded.mediaType, 'image/png')
    assert.deepEqual(loaded.bytes, pngBytes)
  })
  await ok('load data URI respects declared mediaType', async () => {
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const data = `data:image/png;base64,${pngBytes.toString('base64')}`
    const loaded = await loadOptionImage({ data, mediaType: 'png' }, process.cwd())
    assert.equal(loaded.mediaType, 'image/png')
  })
  await ok('load rejects declared/media mismatch', async () => {
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const data = `data:image/png;base64,${pngBytes.toString('base64')}`
    await assert.rejects(() => loadOptionImage({ data, mediaType: 'webp' }, process.cwd()), /不符/)
  })
  await ok('load rejects bad data URI', async () => {
    await assert.rejects(() => loadOptionImage({ data: 'not-a-uri' }, process.cwd()), /data URI/)
  })
  await ok('load rejects missing sources', async () => {
    await assert.rejects(() => loadOptionImage({}, process.cwd()), /path \/ url \/ data/)
  })
  await ok('load rejects oversized', async () => {
    // 构造一个超过上限的 data URI（只做 base64 展开，不落盘）
    const big = Buffer.alloc(MAX_IMAGE_BYTES + 1, 0x89)
    await assert.rejects(
      () => loadOptionImage({ data: `data:image/png;base64,${big.toString('base64')}` }, process.cwd()),
      /大小上限/,
    )
  })

  // --- 工具入参兜底（原始 JSON Schema 工具，宿主不校验 args）---
  await ok('choice tool rejects null/non-object args and empty questions', async () => {
    const tool = choiceTool({})
    await assert.rejects(() => tool.execute(null, {}), /questions 缺失/)
    await assert.rejects(() => tool.execute('x', {}), /questions 缺失/)
    await assert.rejects(() => tool.execute({}, {}), /questions 不能为空/)
  })
  await ok('show tool rejects null args', async () => {
    await assert.rejects(() => showImagesTool().execute(null, {}), /images 缺失/)
  })
  await ok('save tool rejects null args', async () => {
    await assert.rejects(() => saveReceivedImagesTool({}).execute(null, {}), /images 缺失/)
  })

  console.log(`\n[dsh-plugin-image-tools] ${passed} checks passed`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
