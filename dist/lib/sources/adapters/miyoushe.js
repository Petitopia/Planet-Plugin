import MysHygApi from '../../mysapi.js';
import { BackoffTracker } from '../../../utils/http.js';
const MOCK_NEWS = [
    {
        id: 'mys-mock-1',
        title: '【官方公告】《星布谷地》12 月 4 日全平台公测定档前瞻汇总（Mock 预留数据）',
        summary: '米游社官方暂未开放机器人直连 API，本条为预留适配器输出的模拟资讯：公测新增露卡树成长引导、星空街市联机上限 12 人，兑换码有效期至 2027-01-03。',
        url: 'https://www.miyoushe.com/planet/',
        kind: 'official',
        origin: '米游社 planet 版区（预留Mock）',
        publishedAt: '2026-11-29T12:00:00+08:00',
        extractedCodes: ['PETIT1204', 'STARPLANET2026'],
        isMock: true,
    },
    {
        id: 'mys-mock-2',
        title: '【连接测试回顾】友邻礼物偏好与星海旅行省电技巧整理（Mock 预留数据）',
        summary: '米游社社区热门攻略摘要：前期切勿出售木材、树胶与基础矿石；云果升心可缩短作物生长时间 15%，适合种菜流玩家优先培养。',
        url: 'https://www.miyoushe.com/planet/article/78277365',
        kind: 'guide',
        origin: '米游社 planet 版区（预留Mock）',
        publishedAt: '2026-11-28T18:30:00+08:00',
        isMock: true,
    },
    {
        id: 'mys-mock-3',
        title: '【热帖速递】蔬菜股市早晚轮次与跨星球高价囤货观察（Mock 预留数据）',
        summary: '玩家实测 08:00 与 20:00 行情刷新节点波动规律，建议在 19:50 前核对本轮溢价作物并及时跨星出手。',
        url: 'https://www.miyoushe.com/planet/',
        kind: 'hot',
        origin: '米游社 planet 版区（预留Mock）',
        publishedAt: '2026-11-27T20:10:00+08:00',
        isMock: true,
    },
];
const MOCK_CODES = [
    {
        id: 'mys-code-1',
        name: '星布谷地公测前瞻码',
        aliases: [],
        category: '兑换码',
        code: 'PETIT1204',
        origin: '米游社官方前瞻（预留Mock）',
        validUntil: '2027-01-03',
        reward: '碎星币 x300、普通鱼饵 x5',
        status: 'active',
        source: '米游社（Mock）',
        verified: 'unverified',
        updatedAt: '2026-11-29',
    },
];
class DefaultMockMiyousheClient {
    async fetchNews(limit = 5) {
        return MOCK_NEWS.slice(0, limit);
    }
    async fetchCodes() {
        return MOCK_CODES;
    }
    async fetchGachaRecords(uid) {
        return {
            uid,
            available: false,
            reserved: true,
            isMock: true,
            totalPulls: 42,
            sinceLastS: 12,
            pityLimit: 70,
            distribution: {
                典藏家具: 2,
                精致部件: 11,
                日常摆件: 29,
            },
            note: '米游社/官方抽卡导出接口暂未开放，当前为 F19 预留数据结构 Mock 演示。',
        };
    }
    async fetchAccountNote(uid) {
        return {
            uid,
            available: false,
            reserved: true,
            isMock: true,
            staminaCurrent: 125,
            staminaMax: 160,
            recoverAt: '约 2 小时 55 分钟后回满',
            dailyCommissionsDone: 3,
            dailyCommissionsMax: 4,
            note: '米游社星布谷地战绩/便签官方 API 暂未开放，当前为 F20 预留接口 Mock 演示。',
        };
    }
}
export class HygMiyousheClient {
    api;
    forumId;
    gids;
    enableReservedEndpoints;
    fallback = new DefaultMockMiyousheClient();
    constructor(options = {}) {
        this.api = new MysHygApi(options.uid || '0', options.cookie || '', options);
        this.forumId = options.forumId ?? 0;
        this.gids = options.gids ?? 0;
        this.enableReservedEndpoints = Boolean(options.enableReservedEndpoints);
    }
    getMysApi() {
        return this.api;
    }
    async fetchNews(limit = 5) {
        if (!this.forumId && !this.gids) {
            return this.fallback.fetchNews(limit);
        }
        const res = await this.api.getData('bbsForumPosts', {
            query: {
                forum_id: this.forumId,
                gids: this.gids,
                is_good: false,
                is_hot: false,
                page_size: limit,
                sort_type: 1,
            },
        });
        const list = Array.isArray(res?.data?.list) ? res.data.list : [];
        if (list.length === 0) {
            return [];
        }
        return list.slice(0, limit).map((item, idx) => {
            const post = item?.post || item;
            const postId = String(post?.post_id || idx);
            const createdAt = post?.created_at
                ? new Date(Number(post.created_at) * 1000).toISOString()
                : new Date().toISOString();
            return {
                id: `mys-hyg-${postId}`,
                title: String(post?.subject || '米游社动态'),
                summary: String(post?.content || post?.describe || '').slice(0, 140),
                url: `https://www.miyoushe.com/planet/article/${postId}`,
                kind: item?.is_official ? 'official' : 'hot',
                origin: '米游社 hyg_cn 版区',
                publishedAt: createdAt,
                isMock: false,
            };
        });
    }
    async fetchCodes() {
        return this.fallback.fetchCodes();
    }
    async fetchGachaRecords(uid) {
        if (!this.enableReservedEndpoints) {
            return this.fallback.fetchGachaRecords(uid);
        }
        const api = uid === this.api.uid ? this.api : new MysHygApi(uid, this.api.cookie, { server: this.api.server, gameBiz: this.api.gameBiz });
        const res = await api.getData('hygGachaRecord', { gachaType: 1, endId: 0 });
        const list = Array.isArray(res?.data?.list) ? res.data.list : [];
        return {
            uid,
            available: false,
            reserved: true,
            isMock: false,
            totalPulls: list.length,
            sinceLastS: 0,
            pityLimit: 70,
            distribution: {},
            note: '已通过 hyg_cn 预留接口拉取原始响应（数据结构待按星布谷地正式接口适配）。',
        };
    }
    async fetchAccountNote(uid) {
        if (!this.enableReservedEndpoints) {
            return this.fallback.fetchAccountNote(uid);
        }
        const api = uid === this.api.uid ? this.api : new MysHygApi(uid, this.api.cookie, { server: this.api.server, gameBiz: this.api.gameBiz });
        const res = await api.getData('hygNote');
        const d = res?.data || {};
        return {
            uid,
            available: false,
            reserved: true,
            isMock: false,
            staminaCurrent: Number(d.current_stamina ?? d.stamina ?? 0),
            staminaMax: Number(d.max_stamina ?? 160),
            dailyCommissionsDone: Number(d.daily_done ?? 0),
            dailyCommissionsMax: Number(d.daily_max ?? 4),
            note: '已通过 hyg_cn 预留便签接口拉取原始响应（字段映射待按星布谷地正式接口适配）。',
        };
    }
}
export function createHygMiyousheClient(options = {}) {
    return new HygMiyousheClient(options);
}
export class MiyousheAdapter {
    id = 'miyoushe';
    writable = false;
    client = new DefaultMockMiyousheClient();
    backoff = new BackoffTracker(30 * 60 * 1000, 4 * 60 * 60 * 1000);
    lastNewsCache = [];
    setClient(client) {
        this.client = client;
        this.backoff.reset();
    }
    resetClient() {
        this.client = new DefaultMockMiyousheClient();
        this.backoff.reset();
    }
    async getNews(ctx) {
        const isMockClient = this.client instanceof DefaultMockMiyousheClient;
        if (!isMockClient) {
            const gate = this.backoff.canRun();
            if (!gate.allowed && this.lastNewsCache.length > 0) {
                return this.lastNewsCache;
            }
        }
        try {
            const items = await this.client.fetchNews(10);
            if (!isMockClient) {
                this.backoff.recordSuccess();
            }
            this.lastNewsCache = items;
            return items;
        }
        catch (err) {
            if (!isMockClient) {
                this.backoff.recordFailure();
            }
            if (this.lastNewsCache.length > 0) {
                return this.lastNewsCache;
            }
            if (ctx.config.reserved) {
                return new DefaultMockMiyousheClient().fetchNews(10);
            }
            throw err;
        }
    }
    async getCodes() {
        return this.client.fetchCodes();
    }
    async getGachaSummary(uid) {
        return this.client.fetchGachaRecords(uid);
    }
    async getAccountNote(uid) {
        return this.client.fetchAccountNote(uid);
    }
}
export const miyousheAdapter = new MiyousheAdapter();
//# sourceMappingURL=miyoushe.js.map