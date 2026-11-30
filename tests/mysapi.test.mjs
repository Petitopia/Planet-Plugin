import assert from 'node:assert/strict'
import path from 'node:path'
import { after, beforeEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { cleanTestRuntimeData, setupYunzaiGlobals } from './helpers/mock-yunzai.mjs'

setupYunzaiGlobals()
const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
cleanTestRuntimeData(rootDir)

const settings = (await import('../dist/lib/settings.js')).default
const { default: MysHygApi } = await import('../dist/lib/mysapi.js')
const { MysError } = await import('../dist/lib/mysapi/error.js')
const { HYG_GAME_BIZ_CN, HYG_GAME_BIZ_OS, HYG_SERVER_CN } = await import('../dist/lib/mysapi/api.js')
const { HygMiyousheClient, miyousheAdapter } = await import('../dist/lib/sources/adapters/miyoushe.js')

beforeEach(() => {
  settings.initCfg()
})

after(async () => {
  await settings.closeWatchers()
  cleanTestRuntimeData(rootDir)
})

test('MysHygApi defaults to hyg_cn and prod_gf_cn for 7-digit UIDs and maps OS UIDs to hyg_global', () => {
  const cnApi = new MysHygApi('1000001', 'ltuid_v2=123456; cookie_token_v2=abc')
  assert.equal(cnApi.server, HYG_SERVER_CN)
  assert.equal(cnApi.gameBiz, HYG_GAME_BIZ_CN)
  assert.equal(MysHygApi.getLtuid(cnApi.cookie), '123456')

  const osApi = new MysHygApi('1300000001', 'ltuid=999')
  assert.equal(osApi.server, 'prod_gf_jp')
  assert.equal(osApi.gameBiz, HYG_GAME_BIZ_OS)
})

test('MysHygApi builds hygUser, getFp, hygAuthKey, and reserved endpoint requests', () => {
  const api = new MysHygApi('1000001', 'ltuid_v2=123456; cookie_token_v2=abc', {
    device: 'test-device-uuid',
  })

  const userReq = api.getUrl('hygUser')
  assert.ok(userReq)
  assert.equal(userReq.method, 'GET')
  assert.equal(userReq.reserved, false)
  assert.match(userReq.url, /getUserGameRolesByCookie\?game_biz=hyg_cn&region=prod_gf_cn&game_uid=1000001/)
  assert.ok(userReq.headers.DS)
  assert.equal(userReq.headers['x-rpc-device_id'], 'test-device-uuid')
  assert.equal(userReq.headers.cookie, 'ltuid_v2=123456; cookie_token_v2=abc')

  const fpReq = api.getUrl('getFp')
  assert.ok(fpReq)
  assert.equal(fpReq.method, 'POST')
  assert.equal(fpReq.headers.DS, undefined)
  const fpBody = JSON.parse(fpReq.body)
  assert.equal(fpBody.device_id, 'test-device-uuid')
  assert.equal(fpBody.app_name, 'bbs_cn')

  const authReq = api.getUrl('hygAuthKey')
  assert.ok(authReq)
  assert.equal(authReq.method, 'POST')
  assert.equal(authReq.headers.Host, 'api-takumi.mihoyo.com')
  assert.ok(authReq.headers.DS)

  const noteReq = api.getUrl('hygNote')
  assert.ok(noteReq)
  assert.equal(noteReq.reserved, true)
  assert.match(noteReq.url, /event\/game_record_hyg\/api\/hyg\/note/)
})

test('MysHygApi supports endpointOverrides for future hyg_cn real endpoints', () => {
  const api = new MysHygApi('1000001', 'ltuid_v2=123456', {
    endpointOverrides: {
      hygNote: {
        url: 'https://api-takumi-record.mihoyo.com/event/hyg_real/note',
        reserved: false,
      },
    },
  })

  const req = api.getUrl('hygNote')
  assert.ok(req)
  assert.equal(req.reserved, false)
  assert.match(req.url, /^https:\/\/api-takumi-record\.mihoyo\.com\/event\/hyg_real\/note\?/)
})

test('MysHygApi checkCode invokes mys.req.err handler on 1034 and throws MysError on failure', async () => {
  let handlerCalled = false
  const api = new MysHygApi('1000001', 'ltuid_v2=123456', {
    handler: {
      has: name => name === 'mys.req.err',
      call: async () => {
        handlerCalled = true
        return { retcode: 0, message: 'OK', data: { recovered: true } }
      },
    },
  })

  const recovered = await api.checkCode({ retcode: 1034, message: 'Verification required' }, 'hygNote')
  assert.equal(handlerCalled, true)
  assert.equal(recovered.retcode, 0)

  await assert.rejects(
    () => api.checkCode({ retcode: 10102, message: 'Data is not public for the user' }, 'hygNote'),
    err => err instanceof MysError && err.code === 10102 && /数据未公开/.test(err.message)
  )
})

test('HygMiyousheClient integrates with MiyousheAdapter via custom fetcher', async () => {
  const client = new HygMiyousheClient({
    uid: '1000001',
    cookie: 'ltuid_v2=123456',
    forumId: 101,
    gids: 99,
    enableReservedEndpoints: true,
    fetcher: async url => {
      if (url.includes('getForumPostList')) {
        return {
          retcode: 0,
          message: 'OK',
          data: {
            list: [
              {
                is_official: true,
                post: {
                  post_id: '888001',
                  subject: '星布谷地 hyg_cn 公告测试',
                  content: '测试摘要内容',
                  created_at: 1764400000,
                },
              },
            ],
          },
        }
      }
      if (url.includes('/note')) {
        return {
          retcode: 0,
          message: 'OK',
          data: { current_stamina: 140, max_stamina: 160, daily_done: 2, daily_max: 4 },
        }
      }
      return { retcode: 0, message: 'OK', data: { list: [] } }
    },
  })

  miyousheAdapter.setClient(client)
  const news = await miyousheAdapter.getNews({
    config: {
      id: 'miyoushe',
      name: '米游社',
      enabled: true,
      priority: 50,
      domains: ['news', 'account'],
      reserved: true,
    },
  })
  assert.ok(Array.isArray(news))
  assert.equal(news[0].id, 'mys-hyg-888001')
  assert.equal(news[0].isMock, false)

  const note = await miyousheAdapter.getAccountNote('1000001')
  assert.ok(note)
  assert.equal(note.staminaCurrent, 140)
  assert.equal(note.isMock, false)

  miyousheAdapter.resetClient()
})
