import crypto from 'crypto'
import _ from 'lodash'
import settings from '../settings.js'
import {
  BBS_API,
  HYG_BBS_FORUM_OFFICIAL,
  HYG_BBS_GIDS,
  HYG_GAME_BIZ_CN,
  HYG_GAME_BIZ_OS,
  HYG_LUNA_HOME_API,
  HYG_LUNA_INFO_API,
  HYG_LUNA_OS_API,
  HYG_LUNA_SIGN_API,
  HYG_SDK_OS_URL,
  HYG_SDK_URL,
  HYG_SERVER_CN,
  HYG_SIGN_ACT_ID,
  HYG_SIGN_ACT_ID_OS,
  HYG_SIGN_GAME,
  NEW_URL,
  OLD_URL,
  OS_ACCOUNT_API,
  OS_HOST,
  OS_PUBLIC_DATA_API,
  OS_RECORD_HOST,
  PUBLIC_DATA_API,
} from './api.js'

export interface EndpointSpec {
  url: string
  query?: string
  body?: Record<string, any>
  headers?: Record<string, string>
  noDs?: boolean
  dsSalt?: 'web' | ''
  /** 是否为星布谷地专属预留接口（实际路径与参数待官方上线后确认） */
  reserved?: boolean
}

export interface HygToolData {
  deviceId?: string
  deviceFp?: string
  productName?: string
  deviceType?: string
  modelName?: string
  oaid?: string
  osVersion?: string | number
  deviceInfo?: string
  board?: string
  type?: string | number
  endId?: string | number
  forumId?: string | number
  gachaType?: string | number
  pageSize?: number
  ltuid?: string
  mysUid?: string
  keyword?: string
  postId?: string | number
  actId?: string
  cdkey?: string
  query?: Record<string, any> | string
  headers?: Record<string, string>
  endpointOverrides?: Record<string, Partial<EndpointSpec>>
}

function generateSeed(length = 19): string {
  const chars = '0123456789abcdef'
  let out = ''
  for (let i = 0; i < length; i++) {
    out += chars[Math.floor(Math.random() * chars.length)]
  }
  return out
}

export default class HygApiTool {
  uid: string
  isHyg = true
  server: string
  game = 'hyg' as const
  uuid: string
  gameBiz: string
  host: string
  hostRecord: string
  hostPublicData: string
  hostBbs = ''
  accountApi_os = ''
  hygUrlMap: Record<string, EndpointSpec>
  private endpointOverrides: Record<string, Partial<EndpointSpec>>

  constructor(
    uid: string,
    server = HYG_SERVER_CN,
    options?: {
      gameBiz?: string
      endpointOverrides?: Record<string, Partial<EndpointSpec>>
    }
  ) {
    this.uid = String(uid || '')
    this.server = server || HYG_SERVER_CN
    this.uuid = crypto.randomUUID()
    this.endpointOverrides = options?.endpointOverrides || {}

    if (this.isCnServer()) {
      this.gameBiz = options?.gameBiz || HYG_GAME_BIZ_CN
      this.host = `${OLD_URL}/`
      this.hostRecord = `${NEW_URL}/`
      this.hostPublicData = `${PUBLIC_DATA_API}/`
      this.hostBbs = `${BBS_API}/`
    } else {
      this.gameBiz = options?.gameBiz || HYG_GAME_BIZ_OS
      this.host = `${OS_HOST}/`
      this.hostRecord = `${OS_RECORD_HOST}/`
      this.hostPublicData = `${OS_PUBLIC_DATA_API}/`
      this.accountApi_os = `${OS_ACCOUNT_API}/`
    }

    this.hygUrlMap = {
      /** 米游社通用角色绑定查询（按 game_biz=hyg_cn 查询指定 UID） */
      hygUser: {
        url: `${this.host}binding/api/getUserGameRolesByCookie`,
        query: `game_biz=${this.gameBiz}&region=${this.server}&game_uid=${this.uid}`,
      },
      /** 米游社通用角色绑定列表（按 game_biz=hyg_cn 查询 Cookie 下全部角色） */
      hygUserList: {
        url: `${this.host}binding/api/getUserGameRolesByCookie`,
        query: `game_biz=${this.gameBiz}`,
      },
      /** 米游社个人战绩卡片总览（包含 game_id=10 星布谷地名片与基础数据） */
      gameRecordCard: {
        url: `${this.hostRecord}game_record/app/card/wapi/getGameRecordCard`,
      },
      /** 米游社星布谷地版区帖子列表（通用 BBS 接口） */
      bbsForumPosts: {
        url: `${this.hostBbs || `${BBS_API}/`}post/wapi/getForumPostList`,
        query: `forum_id=${HYG_BBS_FORUM_OFFICIAL}&gids=${HYG_BBS_GIDS}&is_good=false&is_hot=false&page_size=10&sort_type=1`,
        noDs: true,
      },
      /** 米游社星布谷地首页聚合（置顶公告/推荐帖） */
      bbsHomeNew: {
        url: `${this.hostBbs || `${BBS_API}/`}apihub/api/home/new`,
        query: `gids=${HYG_BBS_GIDS}&parts=1%2C3%2C4&device=OnePlus%20IN2025&cpu=placeholder&version=3`,
        noDs: true,
      },
      /** 米游社社区用户完整资料（公开接口，含星布谷地社区等级与认证信息） */
      bbsUserFullInfo: {
        url: `${this.hostBbs || `${BBS_API}/`}user/wapi/getUserFullInfo`,
        noDs: true,
        headers: {
          Referer: 'https://www.miyoushe.com/',
          Origin: 'https://www.miyoushe.com',
          'x-rpc-client_type': '4',
        },
      },
      /** 米游社社区用户搜索 */
      bbsSearchUser: {
        url: `${this.hostBbs || `${BBS_API}/`}user/wapi/searchUser`,
        noDs: true,
        headers: {
          Referer: 'https://www.miyoushe.com/',
          Origin: 'https://www.miyoushe.com',
          'x-rpc-client_type': '4',
        },
      },
      /** 米游社帖子详情 */
      bbsPostFull: {
        url: `${this.hostBbs || `${BBS_API}/`}post/wapi/getPostFull`,
        noDs: true,
        headers: {
          Referer: 'https://www.miyoushe.com/',
          Origin: 'https://www.miyoushe.com',
          'x-rpc-client_type': '4',
        },
      },
      /** 星布谷地战绩总览（万象收藏、6 栏图鉴收集、背景） */
      hygIndex: {
        url: `${this.host}event/game_record_hyg/api/hyg/index`,
        query: `uid=${this.uid}&region=${this.server}`,
      },
      /** 星布谷地角色基础信息（星系、露卡树等级、累计登录天数） */
      hygRoleBasicInfo: {
        url: `${this.host}event/game_record_hyg/api/hyg/role/basicInfo`,
        query: `uid=${this.uid}&region=${this.server}`,
      },
      /** 星布谷地友邻基础信息 */
      hygNpcBasic: {
        url: `${this.host}event/game_record_hyg/api/hyg/npc/basic`,
        query: `uid=${this.uid}&region=${this.server}`,
      },
      /** @reserved 星布谷地实时便签/体力（预留占位） */
      hygNote: {
        url: `${this.hostRecord}event/game_record_hyg/api/hyg/note`,
        query: `role_id=${this.uid}&server=${this.server}`,
        reserved: true,
      },
      /** @reserved 星布谷地月度/星路札记（预留占位） */
      hygMonthly: {
        url: `${this.host}event/hyg_ledger/month_info`,
        query: `uid=${this.uid}&region=${this.server}`,
        reserved: true,
      },
      ...this.getSignEndpoints(),
    }
  }

  isCnServer(): boolean {
    return [HYG_SERVER_CN].includes(this.server)
  }

  private getSignEndpoints(actId?: string): Record<string, EndpointSpec> {
    const isCn = this.isCnServer()
    const activity = actId ?? (isCn ? HYG_SIGN_ACT_ID : HYG_SIGN_ACT_ID_OS)
    const query = `lang=zh-cn&act_id=${activity}`
    const headers = { 'x-rpc-signgame': HYG_SIGN_GAME }

    return {
      hygSignHome: {
        url: isCn ? HYG_LUNA_HOME_API : `${HYG_LUNA_OS_API}/home`,
        query,
        noDs: true,
        headers,
      },
      hygSignInfo: {
        url: isCn ? HYG_LUNA_INFO_API : `${HYG_LUNA_OS_API}/info`,
        query: isCn ? `${query}&region=${this.server}&uid=${this.uid}` : query,
        headers,
      },
      hygSign: {
        url: isCn ? HYG_LUNA_SIGN_API : `${HYG_LUNA_OS_API}/sign`,
        body: {
          act_id: activity,
          ...(isCn ? { region: this.server, uid: this.uid } : {}),
          lang: 'zh-cn',
        },
        headers,
      },
    }
  }

  getUrlMap(data: HygToolData = {}): Record<string, EndpointSpec> {
    const deviceCfg = settings.getConfig('device')
    const defDeviceCfg = settings.getdefSet('device')

    const productName =
      data.productName ?? _.get(deviceCfg, 'productName') ?? _.get(defDeviceCfg, 'productName') ?? 'XQ-BC52_EEA'
    const deviceType =
      data.deviceType ?? _.get(deviceCfg, 'productType') ?? _.get(defDeviceCfg, 'productType') ?? 'XQ-BC52'
    const modelName =
      data.modelName ?? _.get(deviceCfg, 'modelName') ?? _.get(defDeviceCfg, 'modelName') ?? 'XQ-BC52'
    const oaid = data.oaid ?? this.uuid
    const osVersion = String(
      data.osVersion ?? _.get(deviceCfg, 'osVersion') ?? _.get(defDeviceCfg, 'osVersion') ?? '13'
    )
    const deviceInfo =
      data.deviceInfo ??
      _.get(deviceCfg, 'deviceInfo') ??
      _.get(defDeviceCfg, 'deviceInfo') ??
      'Sony/XQ-BC52_EEA/XQ-BC52:13/61.2.A.0.472A/061002A0000472A0046651803:user/release-keys'
    const board = data.board ?? _.get(deviceCfg, 'board') ?? _.get(defDeviceCfg, 'board') ?? 'lahaina'

    const parts = String(deviceInfo).split('/')
    const deviceBrand = parts[0] || 'Sony'
    const deviceDisplay = parts[3] || '61.2.A.0.472A'

    const cnDeviceEndpoints: Record<string, EndpointSpec> = {
      getFp: {
        url: `${this.hostPublicData}device-fp/api/getFp`,
        body: {
          app_name: 'bbs_cn',
          bbs_device_id: `${this.uuid}`,
          device_fp: '38d805c20d53d',
          device_id: 'cc57c40f763ae4cc',
          ext_fields: JSON.stringify({
            proxyStatus: 1,
            isRoot: 0,
            romCapacity: '768',
            deviceName: modelName,
            productName,
            romRemain: '657',
            hostname: 'BuildHost',
            screenSize: '1096x2434',
            isTablet: 0,
            aaid: this.uuid,
            model: modelName,
            brand: deviceBrand,
            hardware: 'qcom',
            deviceType,
            devId: 'REL',
            serialNumber: 'unknown',
            sdCapacity: 224845,
            buildTime: '1692775759000',
            buildUser: 'BuildUser',
            simState: 1,
            ramRemain: '115803',
            appUpdateTimeDiff: 1794929333391,
            deviceInfo,
            vaid: this.uuid,
            buildType: 'user',
            sdkVersion: '33',
            ui_mode: 'UI_MODE_TYPE_NORMAL',
            isMockLocation: 0,
            cpuType: 'arm64-v8a',
            isAirMode: 0,
            ringMode: 2,
            chargeStatus: 1,
            manufacturer: deviceBrand,
            emulatorStatus: 0,
            appMemory: '768',
            osVersion,
            vendor: 'unknown',
            accelerometer: '1.8478572x6.262017x7.4356966',
            sdRemain: 115675,
            buildTags: 'release-keys',
            packageName: 'com.mihoyo.hyperion',
            networkType: 'WiFi',
            oaid,
            debugStatus: 1,
            ramCapacity: '224845',
            magnetometer: '-28.593752x2.775x80.7375',
            display: deviceDisplay,
            appInstallTimeDiff: 1740498108042,
            packageVersion: '2.44.0',
            gyroscope: '0.0030543238x-0.004123337x0.007788526',
            batteryStatus: 88,
            hasKeyboard: 0,
            board,
          }),
          platform: '2',
          seed_id: `${this.uuid}`,
          seed_time: String(Date.now()),
        },
        noDs: true,
      },
      hygAuthKey: {
        url: `${this.host}binding/api/genAuthKey`,
        body: {
          auth_appid: 'webview_gacha',
          game_biz: this.gameBiz,
          game_uid: this.uid,
          region: this.server,
        },
        dsSalt: 'web',
      },
      deviceLogin: {
        url: `${this.hostBbs}apihub/api/deviceLogin`,
        body: {
          app_version: '2.118.1',
          device_id: data.deviceId,
          device_name: `${deviceBrand}${modelName}`,
          os_version: '33',
          platform: 'Android',
          registration_id: generateSeed(19),
        },
      },
      saveDevice: {
        url: `${this.hostBbs}apihub/api/saveDevice`,
        body: {
          app_version: '2.118.1',
          device_id: data.deviceId,
          device_name: `${deviceBrand}${modelName}`,
          os_version: '33',
          platform: 'Android',
          registration_id: generateSeed(19),
        },
      },
    }

    const osDeviceEndpoints: Record<string, EndpointSpec> = {
      getFp: {
        url: `${this.hostPublicData}device-fp/api/getFp`,
        body: {
          app_name: 'bbs_oversea',
          device_fp: '38d7f4c72b736',
          device_id: 'cc57c40f763ae4cc',
          ext_fields: JSON.stringify({
            proxyStatus: 1,
            isRoot: 0,
            romCapacity: '768',
            deviceName: modelName,
            productName,
            romRemain: '738',
            hostname: 'BuildHost',
            screenSize: '1096x2434',
            isTablet: 0,
            model: modelName,
            brand: deviceBrand,
            hardware: 'qcom',
            deviceType,
            devId: 'REL',
            serialNumber: 'unknown',
            sdCapacity: 224845,
            buildTime: '1692775759000',
            buildUser: 'BuildUser',
            simState: 1,
            ramRemain: '115710',
            appUpdateTimeDiff: 1794929519098,
            deviceInfo,
            buildType: 'user',
            sdkVersion: '33',
            ui_mode: 'UI_MODE_TYPE_NORMAL',
            isMockLocation: 0,
            cpuType: 'arm64-v8a',
            isAirMode: 0,
            ringMode: 2,
            app_set_id: this.uuid,
            chargeStatus: 3,
            manufacturer: deviceBrand,
            emulatorStatus: 0,
            appMemory: '768',
            osVersion,
            vendor: 'unknown',
            accelerometer: '0.2865405x7.4273214x6.939784',
            sdRemain: 115582,
            buildTags: 'release-keys',
            packageName: 'com.mihoyo.hoyolab',
            networkType: 'WiFi',
            debugStatus: 1,
            ramCapacity: '224845',
            magnetometer: '13.81875x-14.6625x82.443756',
            display: deviceDisplay,
            appInstallTimeDiff: 1740498134990,
            packageVersion: '2.44.0',
            gyroscope: '-0.20586143x-0.11514801x-0.019089524',
            batteryStatus: 88,
            hasKeyboard: 0,
            board,
          }),
          hoyolab_device_id: `${this.uuid}`,
          platform: '2',
          seed_id: `${this.uuid}`,
          seed_time: String(Date.now()),
        },
        noDs: true,
      },
      AuthKeyByCookieToken: {
        url: `${this.accountApi_os}binding/api/genAuthKeyByCookieToken`,
        body: {
          auth_appid: 'webview_gacha',
          game_biz: this.gameBiz,
          game_uid: this.uid,
          region: this.server,
        },
      },
    }

    const baseMap: Record<string, EndpointSpec> = {
      ...(this.isCnServer() ? cnDeviceEndpoints : osDeviceEndpoints),
      /** @reserved 星布谷地抽卡/祈愿记录（预留占位） */
      hygGachaRecord: {
        url: `${this.hostRecord}event/game_record_hyg/api/hyg/gacha_record`,
        query: `lang=zh-cn&uid=${this.uid}&region=${this.server}&gacha_type=${data.gachaType ?? data.type ?? ''}&end_id=${data.endId ?? 0}`,
        reserved: true,
      },
      /** 星布谷地礼包兑换码使用（国服 hyg-sdk / 国际服 hyg-sdk-os，统一走 POST webExchangeCdkeyRisk） */
      hygExchangeCdkey: {
        url: `${this.isCnServer() ? HYG_SDK_URL : HYG_SDK_OS_URL}/common/apicdkey/api/webExchangeCdkeyRisk`,
        body: {
          cdkey: String(data.cdkey || '').trim(),
          game_biz: this.gameBiz,
          region: this.server,
          uid: this.uid,
          lang: 'zh-cn',
        },
        headers: {
          Accept: 'application/json',
          ...(this.isCnServer() ? { 'x-rpc-app_id': 'bll8iq97cem8' } : {}),
          'x-rpc-client_type': '5',
          'x-rpc-game_biz': this.gameBiz,
        },
        noDs: true,
      },
      /** 兑换码兜底 GET 接口（Risk 路由异常时回退） */
      hygExchangeCdkeyFallback: {
        url: `${this.isCnServer() ? HYG_SDK_URL : HYG_SDK_OS_URL}/common/apicdkey/api/webExchangeCdkey`,
        query: `uid=${this.uid}&region=${this.server}&cdkey=${encodeURIComponent(String(data.cdkey || '').trim())}&game_biz=${this.gameBiz}&lang=zh-cn&t=${Date.now()}`,
        headers: {
          Accept: 'application/json',
          ...(this.isCnServer() ? { 'x-rpc-app_id': 'bll8iq97cem8' } : {}),
          'x-rpc-client_type': '5',
          'x-rpc-game_biz': this.gameBiz,
        },
        noDs: true,
      },
      ...this.hygUrlMap,
      ...(data.actId === undefined ? {} : this.getSignEndpoints(data.actId)),
    }

    const mergedOverrides = {
      ...this.endpointOverrides,
      ...(data.endpointOverrides || {}),
    }

    for (const [key, patch] of Object.entries(mergedOverrides)) {
      if (patch && baseMap[key]) {
        baseMap[key] = { ...baseMap[key], ...patch }
      } else if (patch && patch.url) {
        baseMap[key] = patch as EndpointSpec
      }
    }

    return baseMap
  }
}
