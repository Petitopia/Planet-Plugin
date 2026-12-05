/**
 * 星布谷地（Petit Planet）米游社 / HoYoLAB 官方接口常量定义
 *
 * 假设国服 game_biz 为 `hyg_cn`（国际服暂假定 `hyg_global`）。
 * 除米游社通用基础接口（绑定角色查询、设备指纹、genAuthKey、BBS 帖子列表）外，
 * 星布谷地战绩/便签/抽卡等具体业务路径尚未公开，以下标记 `@reserved` 的路径为预留占位，
 * 实际接口上线后与 ZZZ (`nap_cn`) 不同，需按实测抓包替换。
 */

export const HYG_GAME_BIZ_CN = 'hyg_cn'
export const HYG_GAME_BIZ_OS = 'hyg_global'
export const HYG_SERVER_CN = 'prod_gf_cn'
export const HYG_GAME_ID = 10

export const HYG_SIGN_ACT_ID = 'e202611241658231'
export const HYG_SIGN_ACT_ID_OS = 'e202611201450041'
export const HYG_SIGN_GAME = 'hyg'

export const OLD_URL = 'https://api-takumi.mihoyo.com'
export const NEW_URL = 'https://api-takumi-record.mihoyo.com'
export const BBS_API = 'https://bbs-api.miyoushe.com'
export const PUBLIC_DATA_API = 'https://public-data-api.mihoyo.com'
export const PUBLIC_API = 'https://public-operation-common.mihoyo.com'

export const OS_HOST = 'https://sg-public-api.hoyolab.com'
export const OS_RECORD_HOST = 'https://sg-act-public-api.hoyolab.com'
export const OS_PUBLIC_DATA_API = 'https://sg-public-data-api.hoyoverse.com'
export const OS_ACCOUNT_API = 'https://api-account-os.hoyolab.com'
export const PUBLIC_OS_API = 'https://public-operation-common-sg.hoyoverse.com'

export const HYG_BIND_API = `${OLD_URL}/binding/api`
export const HYG_GAME_INFO_API = `${HYG_BIND_API}/getUserGameRolesByCookie?game_biz=${HYG_GAME_BIZ_CN}`
export const HYG_RECORD_CARD_API = `${NEW_URL}/game_record/app/card/wapi/getGameRecordCard`

export const HYG_LUNA_HOME_API = `${OLD_URL}/event/luna/home`
export const HYG_LUNA_INFO_API = `${OLD_URL}/event/luna/info`
export const HYG_LUNA_SIGN_API = `${OLD_URL}/event/luna/sign`
export const HYG_LUNA_OS_API = `${OS_RECORD_HOST}/event/luna/hyg/os`

/** 星布谷地礼包兑换码接口（国服 hyg-sdk / 国际服 hyg-sdk-os） */
export const HYG_SDK_URL = 'https://hyg-sdk.mihoyo.com'
export const HYG_SDK_OS_URL = 'https://hyg-sdk-os.hoyoverse.com'
export const HYG_EXCHANGE_CDKEY_RISK_API = `${HYG_SDK_URL}/common/apicdkey/api/webExchangeCdkeyRisk`
export const HYG_EXCHANGE_CDKEY_API = `${HYG_SDK_URL}/common/apicdkey/api/webExchangeCdkey`
export const HYG_EXCHANGE_CDKEY_OS_RISK_API = `${HYG_SDK_OS_URL}/common/apicdkey/api/webExchangeCdkeyRisk`
export const HYG_EXCHANGE_CDKEY_OS_API = `${HYG_SDK_OS_URL}/common/apicdkey/api/webExchangeCdkey`

/** 星布谷地战绩接口前缀（实测位于 api-takumi.mihoyo.com/event/game_record_hyg/api/hyg） */
export const HYG_API = `${OLD_URL}/event/game_record_hyg/api/hyg`
/** 星布谷地战绩总览（万象收藏 / 6 栏图鉴 / 成就 / 背景） */
export const HYG_INDEX_API = `${HYG_API}/index`
/** 星布谷地角色基础信息（星系 / 露卡树等级 / 累计登录天数） */
export const HYG_ROLE_BASIC_API = `${HYG_API}/role/basicInfo`
/** 星布谷地友邻基础信息 */
export const HYG_NPC_BASIC_API = `${HYG_API}/npc/basic`
/** @reserved 星布谷地实时便签/体力（预留占位） */
export const HYG_NOTE_API = `${NEW_URL}/event/game_record_hyg/api/hyg/note`
/** @reserved 星布谷地抽卡/祈愿记录 */
export const HYG_GACHA_RECORD_API = `${HYG_API}/gacha_record`
/** @reserved 星布谷地月度/星路札记 */
export const HYG_MONTHLY_API = `${OLD_URL}/event/hyg_ledger/month_info`

export const PUBLIC_GACHA_LOG_API = `${PUBLIC_API}/common/gacha_record/api`
export const HYG_GET_GACHA_LOG_API = `${PUBLIC_GACHA_LOG_API}/getGachaLog`

export const PUBLIC_GACHA_OS_LOG_API = `${PUBLIC_OS_API}/common/gacha_record/api`
export const HYG_GET_GACHA_OS_LOG_API = `${PUBLIC_GACHA_OS_LOG_API}/getGachaLog`

/** 米游社星布谷地（planet）BBS 常量 */
export const HYG_BBS_GIDS = 10
export const HYG_BBS_FORUM_OFFICIAL = 949
export const HYG_BBS_FORUM_MARKET = 950
export const HYG_BBS_FORUM_FRIENDS = 951

/** 米游社星布谷地版区帖子列表、首页聚合与用户资料（通用 BBS 接口） */
export const HYG_BBS_FORUM_POST_LIST_API = `${BBS_API}/post/wapi/getForumPostList`
export const HYG_BBS_HOME_API = `${BBS_API}/apihub/api/home/new`
export const HYG_BBS_USER_FULL_INFO_API = `${BBS_API}/user/wapi/getUserFullInfo`
export const HYG_BBS_SEARCH_USER_API = `${BBS_API}/user/wapi/searchUser`
export const HYG_BBS_POST_FULL_API = `${BBS_API}/post/wapi/getPostFull`
