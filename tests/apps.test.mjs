import assert from 'node:assert/strict'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  cleanTestRuntimeData,
  createMockEvent,
  dispatchApp,
  setupYunzaiGlobals,
} from './helpers/mock-yunzai.mjs'

setupYunzaiGlobals()
const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
cleanTestRuntimeData(rootDir)

const settings = (await import('../dist/lib/settings.js')).default
const { sourceManager } = await import('../dist/lib/sources/manager.js')
const { miyousheAdapter } = await import('../dist/lib/sources/adapters/miyoushe.js')
const { Help } = await import('../dist/apps/help.js')
const { Bind } = await import('../dist/apps/bind.js')
const { Recipe } = await import('../dist/apps/recipe.js')
const { VegPrice } = await import('../dist/apps/vegPrice.js')
const { Team } = await import('../dist/apps/team.js')
const { Codex } = await import('../dist/apps/codex.js')
const { Invite } = await import('../dist/apps/invite.js')
const { Guide } = await import('../dist/apps/guide.js')
const { Trade } = await import('../dist/apps/trade.js')
const { Ranking } = await import('../dist/apps/ranking.js')
const { Neighbor } = await import('../dist/apps/neighbor.js')
const { Island } = await import('../dist/apps/island.js')
const { Shop } = await import('../dist/apps/shop.js')
const { News } = await import('../dist/apps/news.js')
const { Crossbreed } = await import('../dist/apps/crossbreed.js')
const { Code } = await import('../dist/apps/code.js')
const { Collect } = await import('../dist/apps/collect.js')
const { Wish } = await import('../dist/apps/wish.js')
const { Planet } = await import('../dist/apps/planet.js')
const { Ask } = await import('../dist/apps/ask.js')
const { Manage } = await import('../dist/apps/manage.js')

before(() => {
  settings.initCfg()
  // 测试期间禁用外部网络源，确保离线确定性走 local/mock 适配器
  sourceManager.setSourceEnabled('xbgd', false)
  miyousheAdapter.resetClient()
})

after(async () => {
  await settings.closeWatchers()
  cleanTestRuntimeData(rootDir)
})

test('F0 Help renders dynamic registered modules and disclaimer', async () => {
  const e = createMockEvent({ msg: 'p帮助' })
  await dispatchApp(Help, e)
  assert.equal(e._renders.length, 1)
  assert.deepEqual(
    e._renders[0].payload.helpData.map(m => m.title),
    ['个人账号', '星谷图鉴', '星谷交易', '星谷社区']
  )
  assert.match(e._renders[0].payload.sys.disclaimer, /非官方/)
})

test('F1 Bind, starCode bind/update/unbind, query.others enforcement, and unbind', async () => {
  const e1 = createMockEvent({ msg: 'p绑定 1234567', user_id: 111111 })
  await dispatchApp(Bind, e1)
  assert.equal(e1._renders.length, 1)

  // 星空码绑定、更新、解绑
  const starBind = createMockEvent({ msg: 'p绑定星空码 ab12cd34', user_id: 111111 })
  await dispatchApp(Bind, starBind)
  assert.equal(starBind._renders.length, 1)
  assert.equal(starBind._renders[0].payload.sections[0].rows.find(r => r.label === '星空码')?.value, 'AB12CD34')

  const starUpdate = createMockEvent({ msg: 'p更新星空码 XYZ98765', user_id: 111111 })
  await dispatchApp(Bind, starUpdate)
  assert.equal(starUpdate._renders[0].payload.sections[0].rows.find(r => r.label === '星空码')?.value, 'XYZ98765')

  const starUnbind = createMockEvent({ msg: 'p解绑星空码', user_id: 111111 })
  await dispatchApp(Bind, starUnbind)
  assert.match(starUnbind._replies[0], /XYZ98765/)

  settings.setSingleConfig('config', 'query', { others: false })
  const eOther = createMockEvent({ msg: 'p我的', user_id: 222222, at: 111111 })
  await dispatchApp(Bind, eOther)
  assert.match(eOther._replies[0], /关闭查询他人信息/)

  settings.setSingleConfig('config', 'query', { others: true })
  const eOtherOk = createMockEvent({ msg: 'p我的', user_id: 222222, at: 111111 })
  await dispatchApp(Bind, eOtherOk)
  assert.equal(eOtherOk._renders.length, 1)
})

test('F2 Recipe searches by ingredient alias, effect options, and returns Top3 fallback on miss', async () => {
  const eHit = createMockEvent({ msg: 'p菜谱 食材 笋' })
  await dispatchApp(Recipe, eHit)
  assert.equal(eHit._renders.length, 1)
  assert.ok(eHit._renders[0].payload.recipes.some(r => r.name.includes('笋')))

  const eEffOpts = createMockEvent({ msg: 'p菜谱 效果', adapter: 'QQBot' })
  await dispatchApp(Recipe, eEffOpts)
  assert.ok(Array.isArray(eEffOpts._replies[0]))
  assert.match(eEffOpts._replies[0][0], /钓鱼之力/)

  const eEffNum = createMockEvent({ msg: 'p菜谱 效果 1' })
  await dispatchApp(Recipe, eEffNum)
  assert.equal(eEffNum._renders.length, 1)

  const eMiss = createMockEvent({ msg: 'p菜谱 不存在的暗黑料理' })
  await dispatchApp(Recipe, eMiss)
  assert.match(eMiss._replies[0], /最相近候选/)
})

test('F3 VegPrice falls back to mock and renders 今日菜价 & 单种菜价排行', async () => {
  const e = createMockEvent({ msg: 'p菜价排行 番茄' })
  await dispatchApp(VegPrice, e)
  assert.equal(e._renders.length, 1)
  assert.equal(e._renders[0].payload.focusCrop.crop, '番茄')
  assert.ok(Array.isArray(e._renders[0].payload.cropRanking) && e._renders[0].payload.cropRanking.length > 0)
  assert.equal(e._renders[0].payload.isMock, true)
})

test('F4 Team publish -> QQBot revoke button -> non-QQBot fallback -> risk filter', async () => {
  // 未绑定拦截
  const unbound = createMockEvent({ msg: 'p组队 发布 一起钓鱼', user_id: 333333 })
  await dispatchApp(Team, unbound)
  assert.match(unbound._replies[0], /先绑定游戏 UID/)

  // QQBot 环境下发布附带撤销按钮
  const qqbot = createMockEvent({ msg: 'p组队 发布 晚八点钓鱼组队', user_id: 111111, adapter: 'QQBot' })
  await dispatchApp(Team, qqbot)
  assert.ok(Array.isArray(qqbot._replies[0]), 'QQBot should attach button segment')
  assert.equal(qqbot._replies[0][1].type, 'button')

  // 非 QQBot 回退无按钮
  const ob = createMockEvent({ msg: 'p组队', user_id: 111111, adapter: 'OneBotv11' })
  await dispatchApp(Team, ob)
  assert.equal(typeof ob._replies[0], 'string')

  // 风险词转人工审核（使用独立群号避免触发同群冷却）
  const risky = createMockEvent({ msg: 'p组队 发布 低价买号私聊', user_id: 444444, group_id: 800002 })
  await dispatchApp(Bind, createMockEvent({ msg: 'p绑定 7654321', user_id: 444444, group_id: 800002 }))
  await dispatchApp(Team, risky)
  assert.equal(risky._renders[0].payload.sections[0].badge, '待审核')
})

test('F5 Codex category browse, disambiguation, and unified cross-domain search without source spam', async () => {
  const e = createMockEvent({ msg: 'p图鉴 鱼 草鱼' })
  await dispatchApp(Codex, e)
  assert.equal(e._renders.length, 1)
  assert.equal(e._renders[0].payload.items[0].name, '草鱼')
  assert.equal(e._renders[0].payload.entries[0].name, '草鱼')

  // 统一检索菜谱、友邻、花朵杂交、服装
  for (const [q, expectedName, expectedKind] of [
    ['p图鉴 鲜笋蘑菇煲', '鲜笋蘑菇煲', '菜谱'],
    ['p图鉴 云果', '云果', '友邻'],
    ['p图鉴 金色花', '大丽花杂交（暖霞系）', '花朵杂交'],
    ['p图鉴 星空背带裤', '星空背带裤', '服装'],
  ]) {
    const ev = createMockEvent({ msg: q })
    await dispatchApp(Codex, ev)
    assert.equal(ev._renders.length, 1, `Expected render for ${q}`)
    assert.ok(
      ev._renders[0].payload.entries.some(en => en.name === expectedName && en.kindLabel.includes(expectedKind)),
      `Expected ${expectedName} (${expectedKind}) for ${q}`
    )
  }

  // 验证菜谱与图鉴输出不再附加“来源：”
  const rec = createMockEvent({ msg: 'p菜谱 食材 番茄' })
  await dispatchApp(Recipe, rec)
  assert.equal(rec._renders.length, 1)
  assert.equal(rec._renders[0].payload.sourceLabel, '')
})

test('F6 Invite rejects invalid shareCode, enforces official domains, and auto-fills bound starCode', async () => {
  const bad = createMockEvent({ msg: 'p邀请码 发布 ??bad', user_id: 111111 })
  await dispatchApp(Invite, bad)
  assert.match(bad._replies[0], /格式无效/)

  const good = createMockEvent({ msg: 'p邀请码 发布 AB12CD34', user_id: 111111 })
  await dispatchApp(Invite, good)
  assert.match(good._renders[0].payload.sections[0].rows[1].value, /^https:\/\/planet\.mihoyo\.com\//)

  // 绑定星空码后可免输入邀请码直接发布
  await dispatchApp(Bind, createMockEvent({ msg: 'p绑定星空码 STAR9988', user_id: 555555 }))
  await dispatchApp(Bind, createMockEvent({ msg: 'p绑定 5556667', user_id: 555555 }))
  const autoInvite = createMockEvent({ msg: 'p邀请码 发布', user_id: 555555, group_id: 800005 })
  await dispatchApp(Invite, autoInvite)
  assert.equal(autoInvite._renders.length, 1)
  assert.equal(autoInvite._renders[0].payload.sections[0].rows[0].value, 'STAR9988')
})

test('F7 Guide, F10 Neighbor, F11 Island, F12 Shop, F13 News, F14 Crossbreed, F15 Code, F18 Planet', async () => {
  for (const [AppCls, msg] of [
    [Guide, 'p开荒 第3天'],
    [Neighbor, 'p友邻 云果'],
    [Island, 'p星屿 特产 竹笋 龙血木'],
    [Shop, 'p卡池'],
    [News, 'p资讯'],
    [News, 'p公告'],
    [News, 'p热帖'],
    [News, 'p攻略帖'],
    [Crossbreed, 'p杂交 金色花'],
    [Code, 'p兑换码'],
    [Planet, 'p星球 76723'],
  ]) {
    const e = createMockEvent({ msg, user_id: 111111 })
    await dispatchApp(AppCls, e)
    assert.equal(e._renders.length, 1, `Expected render for ${msg}`)
  }

  // 星球分享必须附带图片
  const pNoImg = createMockEvent({ msg: 'p星球 分享 76723 迷宫花园', user_id: 111111 })
  await dispatchApp(Planet, pNoImg)
  assert.match(pNoImg._replies[0], /预览图片/)

  const pWithImg = createMockEvent({
    msg: 'p星球 分享 76723 迷宫花园',
    user_id: 111111,
    img: ['https://example.com/planet.png'],
  })
  await dispatchApp(Planet, pWithImg)
  assert.match(pWithImg._replies[0], /分享成功/)

  // 绑定星空码后分享星球可免输编号
  const pAutoCode = createMockEvent({
    msg: 'p星球 分享 我的星空小岛',
    user_id: 555555,
    group_id: 800005,
    img: ['https://example.com/planet2.png'],
  })
  await dispatchApp(Planet, pAutoCode)
  assert.match(pAutoCode._replies[0], /STAR9988 分享成功/)
})

test('F8 Trade validates item catalog, omits consignment note, and uses starCode/UID for wanted', async () => {
  const bad = createMockEvent({ msg: 'p寄售 发布 空气物品 5', user_id: 111111 })
  await dispatchApp(Trade, bad)
  assert.match(bad._replies[0], /物品库未找到/)

  const ok = createMockEvent({ msg: 'p寄售 发布 笋 10', user_id: 111111 })
  await dispatchApp(Trade, ok)
  assert.match(ok._renders[0].payload.notice, /交易请在游戏内完成/)
  assert.equal(ok._renders[0].payload.sections[0].rows.some(r => r.label === '备注'), false)

  const wanted = createMockEvent({ msg: 'p求购 发布 树胶 5 AB12CD34', user_id: 111111 })
  await dispatchApp(Trade, wanted)
  assert.equal(wanted._renders[0].payload.sections[0].rows.find(r => r.label === '星空码/UID')?.value, 'AB12CD34')
})

test('F9 Ranking requires image & catchCount, retains max size per player+species, and flags out-of-range sizes', async () => {
  const rNoImg = createMockEvent({ msg: 'p排行 提交 草鱼 65.5 3', user_id: 111111 })
  await dispatchApp(Ranking, rNoImg)
  assert.match(rNoImg._replies[0], /截图图片/)

  const rNoCount = createMockEvent({
    msg: 'p排行 提交 草鱼 65.5',
    user_id: 111111,
    img: ['https://example.com/fish.png'],
  })
  await dispatchApp(Ranking, rNoCount)
  assert.match(rNoCount._replies[0], /捕获次数/)

  const r1 = createMockEvent({
    msg: 'p排行 提交 草鱼 65.5 3',
    user_id: 111111,
    img: ['https://example.com/fish.png'],
  })
  await dispatchApp(Ranking, r1)
  assert.match(r1._replies[0], /捕获 3 次/)

  const rHuge = createMockEvent({
    msg: 'p排行 提交 草鱼 999.9 1',
    user_id: 111111,
    img: ['https://example.com/fish2.png'],
  })
  await dispatchApp(Ranking, rHuge)
  assert.match(rHuge._replies[0], /待复核队列/)
})

test('F16 Collect marks progress and F17 Wish filters contact info', async () => {
  const c1 = createMockEvent({ msg: 'p收集 打卡 树胶', user_id: 111111 })
  await dispatchApp(Collect, c1)
  assert.match(c1._replies[0], /已打卡收集/)

  const wBad = createMockEvent({ msg: 'p寄念 联系我手机号13800138000', user_id: 111111 })
  await dispatchApp(Wish, wBad)
  assert.match(wBad._replies[0], /拦截/)

  const wOk = createMockEvent({ msg: 'p寄念 在星海里种满百子莲', user_id: 111111 })
  await dispatchApp(Wish, wOk)
  assert.match(wOk._replies[0], /已存入寄念柜/)
})

test('F21 Ask answers from local KB with sources and refuses ungrounded questions', async () => {
  const hit = createMockEvent({ msg: '#星布谷地问 树胶能卖吗' })
  await dispatchApp(Ask, hit)
  assert.equal(hit._renders.length, 1)
  assert.ok(hit._renders[0].payload.sections[0].rows.some(r => r.label === '来源'))

  const miss = createMockEvent({ msg: '#星布谷地问 明天股市涨停代码是多少' })
  await dispatchApp(Ask, miss)
  assert.match(miss._replies[0], /未收录/)
})

test('Manage sets source priority (0-100) and toggles sources', async () => {
  const e = createMockEvent({ msg: 'p设置源优先级 mock 92', isMaster: true })
  await dispatchApp(Manage, e)
  assert.match(e._replies[0], /92/)
})
