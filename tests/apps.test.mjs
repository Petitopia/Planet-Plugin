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
const { Account } = await import('../dist/apps/account.js')
const { Activity } = await import('../dist/apps/activity.js')
const { Recipe } = await import('../dist/apps/recipe.js')
const { VegPrice } = await import('../dist/apps/vegPrice.js')
const { Team } = await import('../dist/apps/team.js')
const { Codex } = await import('../dist/apps/codex.js')
const { Flower } = await import('../dist/apps/flower.js')
const { Lists } = await import('../dist/apps/lists.js')
const { Invite } = await import('../dist/apps/invite.js')
const { Trade } = await import('../dist/apps/trade.js')
const { Ranking } = await import('../dist/apps/ranking.js')
const { Neighbor } = await import('../dist/apps/neighbor.js')
const { Island } = await import('../dist/apps/island.js')
const { Shop } = await import('../dist/apps/shop.js')
const { News } = await import('../dist/apps/news.js')
const { Code } = await import('../dist/apps/code.js')
const { PlanetShare } = await import('../dist/apps/planet.js')
const { Reminder } = await import('../dist/apps/reminder.js')
const { Ask } = await import('../dist/apps/ask.js')

const origFetch = globalThis.fetch
const mockJson = (data, status = 200) =>
  new Response(JSON.stringify({ success: true, data }), {
    status,
    headers: { 'content-type': 'application/json' },
  })

before(() => {
  settings.initCfg()
  // 测试期间禁用外部网络源，确保离线确定性走 local/mock 适配器
  sourceManager.setSourceEnabled('xbgd', false)
  miyousheAdapter.resetClient()

  // 为 siteApi 请求提供离线确定性 mock
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url)
    const method = (init.method || 'GET').toUpperCase()
    if (method === 'POST') {
      if (u.includes('/ai/chat') || u.includes('/qa')) {
        return mockJson({ answer: '树胶属于基础建造材料，前期不建议出售。' })
      }
      return mockJson({ id: 'mock-created-1', ok: true })
    }
    if (u.includes('/tickets?type=vegetable_price')) {
      return mockJson({
        tickets: [
          { id: 'v1', title: '番茄 168 碎星币', content: '番茄高价', author_name: '云果' },
        ],
      })
    }
    if (u.includes('/vegetable-preset') || u.includes('/veg-preset')) {
      return mockJson({ crops: ['番茄', '土豆', '胡萝卜'] })
    }
    if (u.includes('/team')) {
      return mockJson({
        items: [
          { id: 't1', title: '晚八点钓鱼', game: '啊咪啦牌', max_players: 4, member_count: 1, author_name: '云果' },
        ],
      })
    }
    if (u.includes('/invites')) {
      return mockJson({
        activities: [{ key: 'star_gift', label: '星礼互助' }],
        items: [{ id: 'i1', activity: 'star_gift', code: 'AB12CD34', pinned: true, url: 'https://planet.mihoyo.com/?shareCode=AB12CD34' }],
      })
    }
    if (u.includes('/shop/shop/items')) {
      return mockJson({
        items: [{ id: 's1', item_name: '竹笋', author_name: '云果', star_code: 'XBGD1234', likes: 3 }],
      })
    }
    if (u.includes('/shop/consignment/items')) {
      return mockJson({
        items: [{ id: 'c1', item_name: '笋', price: 50, item_count: 10, author_name: '云果', star_code: 'XBGD1234' }],
      })
    }
    if (u.includes('/shop/wanted/items')) {
      return mockJson({
        items: [{ id: 'w1', item_name: '树胶', item_count: 5, author_name: '云果', star_code: 'XBGD1234' }],
      })
    }
    if (u.includes('/featured-flowers')) {
      return mockJson({ items: [{ id: 'f1', flower: '向日葵', star_code: 'XBGD1234', author_uid: '1000001' }] })
    }
    if (u.includes('/activities')) {
      return mockJson({
        items: [{ id: 'a1', title: '公测前瞻活动', start_time: '2026-12-04 10:00', end_time: '2026-12-10 23:59' }],
      })
    }
    if (u.includes('/planet-share')) {
      return mockJson({
        items: [{ id: 'p1', title: '迷宫花园', uploaderName: '云果', originalUrl: 'https://example.com/p1.png' }],
      })
    }
    return mockJson({ items: [] })
  }
})

after(async () => {
  globalThis.fetch = origFetch
  await settings.closeWatchers()
  cleanTestRuntimeData(rootDir)
})

test('F0 Help renders dynamic registered modules and disclaimer', async () => {
  const e = createMockEvent({ msg: 'p帮助' })
  await dispatchApp(Help, e)
  assert.equal(e._renders.length, 1)
  const titles = e._renders[0].payload.helpData.map(m => m.title)
  for (const expected of ['个人账号', '星谷图鉴', '星谷交易', '星谷社区']) {
    assert.ok(titles.includes(expected), `Expected help module ${expected}`)
  }
  assert.match(e._renders[0].payload.sys.disclaimer, /非官方/)
})

test('F1 Account bind, update, switch, myInfo, query.others enforcement, and unbind', async () => {
  const e1 = createMockEvent({ msg: 'p绑定 云果 1000001 ab12cd34', user_id: 111111 })
  await dispatchApp(Account, e1)
  assert.equal(e1._renders.length, 1)
  assert.equal(e1._renders[0].payload.sections[0].rows.find(r => r.label === '星空码')?.value, 'AB12CD34')

  const eUpd = createMockEvent({ msg: 'p更新 云果 1000001 XYZ98765', user_id: 111111 })
  await dispatchApp(Account, eUpd)
  assert.equal(eUpd._renders.length, 1)
  assert.equal(eUpd._renders[0].payload.sections[0].rows.find(r => r.label === '星空码')?.value, 'XYZ98765')

  const eSw = createMockEvent({ msg: 'p切换 1000001', user_id: 111111 })
  await dispatchApp(Account, eSw)
  assert.match(eSw._replies[0], /已切换到/)

  settings.setSingleConfig('config', 'query', { others: false })
  const eOther = createMockEvent({ msg: 'p我的', user_id: 222222, at: 111111 })
  await dispatchApp(Account, eOther)
  assert.match(eOther._replies[0], /关闭查询他人信息/)

  settings.setSingleConfig('config', 'query', { others: true })
  const eOtherOk = createMockEvent({ msg: 'p我的', user_id: 222222, at: 111111 })
  await dispatchApp(Account, eOtherOk)
  assert.equal(eOtherOk._renders.length, 1)

  // 额外绑定一个账号并解绑测试
  await dispatchApp(Account, createMockEvent({ msg: 'p绑定 绵朵莉 1000002 STAR2222', user_id: 111111 }))
  const eUnbind = createMockEvent({ msg: 'p解绑 1000002', user_id: 111111 })
  await dispatchApp(Account, eUnbind)
  assert.match(eUnbind._replies[0], /已解绑/)
})

test('F2 Recipe searches by dish name, ingredient reverse lookup, and handles miss', async () => {
  const eName = createMockEvent({ msg: 'p菜谱 和煦花果茶' })
  await dispatchApp(Recipe, eName)
  assert.equal(eName._renders.length, 1)
  assert.equal(eName._renders[0].payload.title, '和煦花果茶')

  const eIng = createMockEvent({ msg: 'p菜谱 笋' })
  await dispatchApp(Recipe, eIng)
  assert.equal(eIng._renders.length, 1)

  const eMiss = createMockEvent({ msg: 'p菜谱 不存在的暗黑料理' })
  await dispatchApp(Recipe, eMiss)
  assert.match(eMiss._replies[0], /菜谱未找到/)
})

test('F3 VegPrice lists tickets and publishes with bound account', async () => {
  const e = createMockEvent({ msg: 'p菜价' })
  await dispatchApp(VegPrice, e)
  assert.equal(e._replies.length, 1)
  assert.match(e._replies[0], /今日菜价/)

  const eImg = createMockEvent({ msg: 'p菜价 图片' })
  await dispatchApp(VegPrice, eImg)
  assert.equal(eImg._renders.length, 1)

  const ePub = createMockEvent({ msg: 'p菜价 发布 120 150 180', user_id: 111111 })
  await dispatchApp(VegPrice, ePub)
  assert.match(ePub._replies[0], /已发布今日菜价到星光小站/)
})

test('F4 Team lists, requires bind for publish, and publishes valid team post', async () => {
  const unbound = createMockEvent({ msg: 'p组队 发布 啊咪啦牌 一起钓鱼 4 12/31 20:00', user_id: 333333 })
  await dispatchApp(Team, unbound)
  assert.match(unbound._replies[0], /先绑定账号/)

  const bound = createMockEvent({ msg: 'p组队 发布 啊咪啦牌 晚八点钓鱼 4 12/31 20:00', user_id: 111111 })
  await dispatchApp(Team, bound)
  assert.match(bound._replies[0], /联机组队已发布/)

  const listEv = createMockEvent({ msg: 'p组队', user_id: 111111 })
  await dispatchApp(Team, listEv)
  assert.equal(listEv._renders.length, 1)
})

test('F5 Codex, Flower, and Lists render details and category lists', async () => {
  for (const [q, expectedTitle] of [
    ['p图鉴 草鱼', '草鱼'],
    ['p图鉴 和煦花果茶', '和煦花果茶'],
    ['p图鉴 白冰凌花', '白冰凌花'],
    ['p图鉴 瘦小土豆', '瘦小土豆'],
    ['p图鉴 菱纹双纽毛衣', '菱纹双纽毛衣'],
  ]) {
    const ev = createMockEvent({ msg: q })
    await dispatchApp(Codex, ev)
    assert.equal(ev._renders.length, 1, `Expected render for ${q}`)
    assert.equal(ev._renders[0].payload.title, expectedTitle)
  }

  const fl = createMockEvent({ msg: 'p花卉 太阳菊' })
  await dispatchApp(Flower, fl)
  assert.ok(fl._renders.length === 1 || fl._replies.length === 1)

  const ls = createMockEvent({ msg: 'p海洋生物列表' })
  await dispatchApp(Lists, ls)
  assert.equal(ls._renders.length, 1)
})

test('F6 Invite lists codes and shares code to siteApi', async () => {
  const listEv = createMockEvent({ msg: 'p邀请码', user_id: 111111 })
  await dispatchApp(Invite, listEv)
  assert.equal(listEv._replies.length, 1)
  assert.match(listEv._replies[0], /AB12CD34/)

  const shareEv = createMockEvent({ msg: 'p邀请码 AB12CD34', user_id: 111111 })
  await dispatchApp(Invite, shareEv)
  assert.match(shareEv._replies[0], /邀请码已分享到星光小站：AB12CD34/)
})

test('F10 Neighbor, F11 Island, F12 Shop, F13 News, F15 Code, F18 PlanetShare, Activity, Reminder', async () => {
  for (const [AppCls, msg] of [
    [Neighbor, 'p友邻 云果'],
    [Island, 'p星屿列表'],
    [Island, 'p星屿特产 笋'],
    [Shop, 'p商店'],
    [News, 'p资讯'],
    [News, 'p公告'],
    [News, 'p热帖'],
    [News, 'p攻略帖'],
    [Code, 'p兑换码'],
    [PlanetShare, 'p谷地工坊'],
    [Activity, 'p社区活动'],
    [Reminder, 'p提醒'],
  ]) {
    const e = createMockEvent({ msg, user_id: 111111 })
    await dispatchApp(AppCls, e)
    assert.ok(e._renders.length >= 1 || e._replies.length >= 1, `Expected output for ${msg}`)
  }
})

test('F8 Trade requires bind for publish and lists consignment/wanted', async () => {
  const unbound = createMockEvent({ msg: 'p寄售 发布 笋 10 50', user_id: 333333 })
  await dispatchApp(Trade, unbound)
  assert.match(unbound._replies[0], /先绑定账号/)

  const ok = createMockEvent({ msg: 'p寄售 发布 笋 10 50', user_id: 111111 })
  await dispatchApp(Trade, ok)
  assert.match(ok._replies[0], /寄售已发布到星光小站/)

  const wanted = createMockEvent({ msg: 'p求购 发布 树胶 5', user_id: 111111 })
  await dispatchApp(Trade, wanted)
  assert.match(wanted._replies[0], /求购已发布到星光小站/)

  const listEv = createMockEvent({ msg: 'p寄售', user_id: 111111 })
  await dispatchApp(Trade, listEv)
  assert.equal(listEv._replies.length, 1)
  assert.match(listEv._replies[0], /XBGD1234/)
})

test('F9 Ranking requires bind, image, and catchCount before submitting', async () => {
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
})

test('F21 Ask queries siteApi QA helper', async () => {
  const hit = createMockEvent({ msg: 'p智能问答 树胶能卖吗' })
  await dispatchApp(Ask, hit)
  assert.ok(hit._replies.length >= 2)
  assert.match(hit._replies[1], /星光小站 · 星谷互助问答/)
})
