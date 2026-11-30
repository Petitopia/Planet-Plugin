import assert from 'node:assert/strict'
import path from 'node:path'
import { after, beforeEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { cleanTestRuntimeData, setupYunzaiGlobals } from './helpers/mock-yunzai.mjs'

setupYunzaiGlobals()
const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
cleanTestRuntimeData(rootDir)

const settings = (await import('../dist/lib/settings.js')).default
const { DataSourceManager } = await import('../dist/lib/sources/manager.js')
const { miyousheAdapter } = await import('../dist/lib/sources/adapters/miyoushe.js')

beforeEach(() => {
  settings.initCfg()
})

after(async () => {
  await settings.closeWatchers()
  cleanTestRuntimeData(rootDir)
})

test('source priorities clamp strictly to 0-100 and sort descending', () => {
  const mgr = new DataSourceManager()
  const over = mgr.setSourcePriority('mock', 180)
  assert.equal(over.ok, true)
  assert.equal(over.priority, 100)

  const under = mgr.setSourcePriority('mock', -25)
  assert.equal(under.ok, true)
  assert.equal(under.priority, 0)

  const list = mgr.listSources('vegPrices')
  for (let i = 1; i < list.length; i++) {
    assert.ok(list[i - 1].priority >= list[i].priority)
  }
})

test('queryFirst falls back from failing high-priority adapter to next priority adapter', async () => {
  const mgr = new DataSourceManager()
  mgr.setSourcePriority('xbgd', 95)
  mgr.setSourcePriority('mock', 40)

  mgr.registerAdapter({
    id: 'xbgd',
    async getVegPrices() {
      throw new Error('simulated xbgd outage')
    },
  })

  const res = await mgr.queryFirst('vegPrices', (adapter, ctx) => adapter.getVegPrices?.(ctx))
  assert.equal(res.ok, true)
  assert.equal(res.meta.sourceId, 'mock')
  assert.equal(res.meta.isMock, true)
  assert.ok(res.data.items.length > 0)
})

test('disabling an adapter skips it cleanly during queryFirst', async () => {
  const mgr = new DataSourceManager()
  mgr.setSourcePriority('xbgd', 99)
  mgr.registerAdapter({
    id: 'xbgd',
    async getVegPrices() {
      return { roundLabel: 'XBGD', nextRefreshAt: '', countdownText: '1h', items: [{ crop: 'TEST', price: 1, prevPrice: 1, changePct: 0, trend: 'flat', updatedAt: '' }] }
    },
  })

  mgr.setSourceEnabled('xbgd', false)
  const res = await mgr.queryFirst('vegPrices', (adapter, ctx) => adapter.getVegPrices?.(ctx))
  assert.equal(res.ok, true)
  assert.notEqual(res.meta.sourceId, 'xbgd')
  mgr.setSourceEnabled('xbgd', true)
})

test('miyoushe reserved adapter defaults to mock and supports custom IMiyousheClient injection', async () => {
  const mgr = new DataSourceManager()
  mgr.setSourcePriority('miyoushe', 90)
  miyousheAdapter.resetClient()

  const mockNews = await mgr.queryFirst('news', (adapter, ctx) => adapter.getNews?.(ctx))
  assert.equal(mockNews.ok, true)
  assert.equal(mockNews.meta.sourceId, 'miyoushe')
  assert.equal(mockNews.data[0].isMock, true)

  miyousheAdapter.setClient({
    async fetchNews() {
      return [
        {
          id: 'real-1',
          title: '正式米游社公告',
          summary: '注入真实客户端后返回',
          url: 'https://www.miyoushe.com/planet/',
          kind: 'official',
          origin: '米游社官方',
          publishedAt: '2026-12-04T10:00:00+08:00',
          isMock: false,
        },
      ]
    },
    async fetchCodes() {
      return []
    },
    async fetchGachaRecords(uid) {
      return { uid, available: false, reserved: true, isMock: false, totalPulls: 0, sinceLastS: 0, pityLimit: 70, distribution: {}, note: 'ok' }
    },
    async fetchAccountNote(uid) {
      return { uid, available: false, reserved: true, isMock: false, staminaCurrent: 160, staminaMax: 160, dailyCommissionsDone: 0, dailyCommissionsMax: 4, note: 'ok' }
    },
  })

  const realNews = await mgr.queryFirst('news', (adapter, ctx) => adapter.getNews?.(ctx))
  assert.equal(realNews.ok, true)
  assert.equal(realNews.data[0].title, '正式米游社公告')
  assert.equal(realNews.data[0].isMock, false)
  miyousheAdapter.resetClient()
})
