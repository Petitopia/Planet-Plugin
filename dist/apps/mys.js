import _ from 'lodash';
import { formatTime, rulePrefix } from '../lib/common.js';
import { registerHelpModule } from '../lib/helpRegistry.js';
import { PlanetPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { clearMysBind, getActive, getMysBind, loadStore, saveStore, setMysBind } from '../lib/accountStore.js';
import MysHygApi from '../lib/mysapi.js';
import { HYG_GAME_ID, HYG_SIGN_ACT_ID } from '../lib/mysapi/api.js';
registerHelpModule({
    id: 'mys',
    title: '米游社查询',
    icon: '🛰️',
    priority: 15,
    items: [
        {
            title: '绑定米游社 Cookie',
            desc: '绑定米游社 CK 并自动同步星布谷地角色 UID（建议私聊发送）',
            commands: ['绑定ck <Cookie>', '解绑ck'],
        },
        {
            title: '米游社资料与战绩',
            desc: '查询本人/@他人已绑定账号或指定米游社 UID/昵称的星布谷地资料',
            commands: ['资料', '米游社资料 <UID/昵称>', '战绩', '名片'],
        },
        {
            title: '米游社每日签到',
            desc: '执行星布谷地米游社每日签到或查看本月签到奖励日历',
            commands: ['签到', '签到奖励'],
        },
    ],
});
let customApiFactory = null;
export function createMysApi(uid, cookie = '', option = {}) {
    if (customApiFactory)
        return customApiFactory(uid, cookie, option);
    return new MysHygApi(uid, cookie, option);
}
function createApi(uid, cookie = '', option = {}) {
    return createMysApi(uid, cookie, option);
}
async function resolveSharedMysCks(e, targetQq) {
    const selfQq = String(e?.user_id || '');
    const out = [];
    const seen = new Set();
    const pushCk = (item) => {
        if (!item?.cookie)
            return;
        const key = item.mysUid || item.cookie;
        if (seen.has(key))
            return;
        seen.add(key);
        out.push(item);
    };
    const collectFromMysUsers = (mysUsers) => {
        if (!mysUsers || typeof mysUsers !== 'object')
            return;
        for (const mys of Object.values(mysUsers)) {
            if (mys?.ck) {
                pushCk({
                    cookie: String(mys.ck),
                    mysUid: String(mys.ltuid || MysHygApi.getLtuid(mys.ck) || ''),
                    ...(mys.device ? { device: String(mys.device) } : {}),
                });
            }
        }
    };
    if (targetQq === selfQq) {
        collectFromMysUsers(e?.user?.mysUsers);
    }
    try {
        const mod = await import('../../../genshin/model/mys/NoteUser.js');
        const NoteUser = mod?.default;
        if (NoteUser?.create) {
            const noteUser = await NoteUser.create(targetQq);
            collectFromMysUsers(noteUser?.mysUsers);
        }
    }
    catch {
    }
    if (!out.length) {
        try {
            const mod = await import('../../../genshin/model/user.js');
            const User = mod?.default;
            if (User) {
                const u = new User({ ...e, user_id: targetQq });
                if (typeof u.getCk === 'function') {
                    const cks = u.getCk();
                    for (const item of Object.values(cks || {})) {
                        if (item?.ck) {
                            pushCk({
                                cookie: String(item.ck),
                                mysUid: String(item.ltuid || MysHygApi.getLtuid(item.ck) || ''),
                                ...(item.device_id ? { device: String(item.device_id) } : {}),
                            });
                        }
                    }
                }
            }
        }
        catch {
        }
    }
    const localBind = getMysBind(targetQq);
    if (localBind?.cookie) {
        pushCk({
            cookie: localBind.cookie,
            mysUid: localBind.mysUid || MysHygApi.getLtuid(localBind.cookie),
        });
    }
    return out;
}
export async function resolveSharedMysCk(e, targetQq) {
    const list = await resolveSharedMysCks(e, targetQq);
    return list[0] || null;
}
export async function resolveHygUserContext(e, qq) {
    const shared = await resolveSharedMysCk(e, qq);
    const cookie = shared?.cookie || '';
    if (!cookie) {
        return {
            ok: false,
            reason: '未检测到米游社 Cookie。请先通过云崽通用绑定（如 #扫码登录 / #绑定cookie），或私聊发送「p绑定ck <Cookie>」。',
        };
    }
    const active = getActive(qq);
    let uid = active?.uid || '';
    let gameName = active?.gameName || '';
    let region = active?.region || '';
    if (!uid) {
        try {
            const rolesRes = await createMysApi('0', cookie, shared?.device ? { device: shared.device } : {}).getUserGameRoles(true);
            const list = Array.isArray(rolesRes?.data?.list) ? rolesRes.data.list : [];
            const chosen = list.find((r) => r?.is_chosen) || list[0];
            if (chosen?.game_uid) {
                uid = String(chosen.game_uid);
                gameName = String(chosen.nickname || '');
                region = String(chosen.region || '');
            }
        }
        catch {
        }
    }
    if (!uid) {
        return {
            ok: false,
            reason: '未检测到已绑定的星布谷地角色 UID，请先发送「p绑定 <游戏名> <UID> <星空码>」或确认米游社已绑定角色。',
        };
    }
    const api = createMysApi(uid, cookie, {
        ...(shared?.device ? { device: shared.device } : {}),
        ...(region ? { server: region } : {}),
    });
    return {
        ok: true,
        uid,
        cookie,
        gameName,
        region: api.server,
        ...(shared?.device ? { device: shared.device } : {}),
        api,
    };
}
export class MysQuery extends PlanetPlugin {
    constructor() {
        super({
            name: '[Planet-Plugin]MysQuery',
            dsc: '星布谷地米游社 Cookie 绑定、资料/战绩名片查询与每日签到',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'mys', 70),
            rule: [
                { reg: `${rulePrefix}\\s*(?:绑定\\s*(?:ck|cookie)|ck\\s*绑定)\\s+([\\s\\S]+)$`, fnc: 'bindCookie' },
                { reg: `${rulePrefix}\\s*(?:解绑|删除)\\s*(?:ck|cookie)$`, fnc: 'unbindCookie' },
                { reg: `${rulePrefix}\\s*(?:米游社资料|资料|战绩|名片)(?:\\s+(.+))?$`, fnc: 'queryProfile' },
                { reg: `${rulePrefix}\\s*(?:米游社)?签到奖励$`, fnc: 'signCalendar' },
                { reg: `${rulePrefix}\\s*(?:米游社)?签到$`, fnc: 'dailySign' },
            ],
        });
    }
    async bindCookie() {
        const raw = this.parseMsgPrefix();
        const m = /^(?:绑定\s*(?:ck|cookie)|ck\s*绑定)\s+([\s\S]+)$/i.exec(raw);
        const cookie = m?.[1]?.trim() || '';
        if (!cookie) {
            await this.reply('用法：p绑定ck <米游社Cookie>（建议私聊发送）');
            return true;
        }
        const ltuid = MysHygApi.getLtuid(cookie);
        if (!ltuid) {
            await this.reply('Cookie 格式无效：未检测到 ltuid / account_id / stuid 字段，请检查后重试。');
            return true;
        }
        const qq = String(this.e.user_id);
        const api = createApi('0', cookie);
        let roles = [];
        let roleErr = '';
        try {
            const res = await api.getUserGameRoles(true);
            roles = Array.isArray(res?.data?.list) ? res.data.list : [];
        }
        catch (err) {
            roleErr = err?.message || String(err);
        }
        const chosen = roles.find((r) => r?.is_chosen) || roles[0];
        setMysBind(qq, {
            cookie,
            mysUid: ltuid,
            ...(chosen?.region ? { region: String(chosen.region) } : {}),
            ...(chosen?.level != null ? { level: Number(chosen.level) } : {}),
        });
        if (roles.length) {
            const store = loadStore();
            const now = new Date().toISOString();
            const entry = store[qq] || { active: '', bindings: {} };
            for (const r of roles) {
                const uid = String(r?.game_uid || '').trim();
                if (!uid)
                    continue;
                const prev = entry.bindings[uid];
                entry.bindings[uid] = {
                    gameName: String(r?.nickname || prev?.gameName || '星布谷地旅人'),
                    uid,
                    starCode: prev?.starCode || '',
                    nickname: prev?.nickname || this.e?.sender?.card || this.e?.sender?.nickname || '',
                    region: String(r?.region || ''),
                    regionName: String(r?.region_name || ''),
                    level: Number(r?.level ?? 0),
                    boundAt: prev?.boundAt || now,
                    updatedAt: now,
                };
                if (!entry.active || r?.is_chosen) {
                    entry.active = uid;
                }
            }
            store[qq] = entry;
            saveStore(store);
        }
        const rows = [
            { label: '米游社 UID', value: ltuid },
            ...(chosen
                ? [
                    { label: '星布谷地角色', value: `${chosen.nickname || '未知'} (UID ${chosen.game_uid})` },
                    { label: '区服 / 等级', value: `${chosen.region_name || chosen.region || '国服'} · Lv.${chosen.level ?? '-'}` },
                ]
                : [
                    {
                        label: '角色同步',
                        value: roleErr ? `暂未获取到角色（${roleErr}）` : '暂未检测到星布谷地角色（可在米游社绑定后再试）',
                    },
                ]),
            { label: '绑定时间', value: formatTime(new Date()) },
        ];
        const notice = this.e?.isGroup
            ? '出于账号安全考虑，建议撤回刚才在群内发送的 Cookie 消息，后续请优先私聊绑定。'
            : 'Cookie 绑定成功！现在可以使用 p资料 / p战绩 / p签到。';
        const fallback = [
            '【米游社 Cookie 绑定成功】',
            ...rows.map(r => `${r.label}：${r.value}`),
            notice,
        ].join('\n');
        return this.replyRender('card/index.html', {
            enTitle: 'MYS ACCOUNT',
            title: '米游社账号绑定成功',
            subtitle: chosen ? `${chosen.nickname} · UID ${chosen.game_uid}` : `米游社 UID ${ltuid}`,
            sourceLabel: '米游社 API',
            sections: [{ title: '绑定详情', badge: '已验证', badgeType: 'mint', rows }],
            notice,
        }, fallback);
    }
    async unbindCookie() {
        const qq = String(this.e.user_id);
        const ok = clearMysBind(qq);
        await this.reply(ok ? '已解除当前 QQ 的米游社 Cookie 绑定。' : '你当前未绑定米游社 Cookie。');
        return true;
    }
    async queryProfile() {
        const raw = this.parseMsgPrefix();
        const m = /^(?:米游社资料|资料|战绩|名片)(?:\s+(.+))?$/.exec(raw);
        const arg = m?.[1]?.trim() || '';
        let mysUid = '';
        let cookie = '';
        let device = '';
        let gameUid = '';
        let isOther = false;
        let hygCard = null;
        let hygRole = null;
        let userInfo = null;
        let firstErrMsg = '';
        if (arg) {
            if (/^\d{5,12}$/.test(arg)) {
                mysUid = arg;
            }
            else {
                const pubApi = createApi('0');
                try {
                    const searchRes = await pubApi.searchBbsUser(arg);
                    const users = Array.isArray(searchRes?.data?.users) ? searchRes.data.users : [];
                    const first = users[0];
                    if (!first?.uid) {
                        await this.reply(`未在米游社搜索到昵称为「${arg}」的用户。`);
                        return true;
                    }
                    mysUid = String(first.uid);
                }
                catch (err) {
                    await this.reply(`搜索米游社用户失败：${err?.message || err}`);
                    return true;
                }
            }
            const pubRes = await createApi('0').getBbsUserFullInfo(mysUid).catch((err) => {
                firstErrMsg = err?.message || String(err);
                return null;
            });
            userInfo = pubRes?.data?.user_info || null;
        }
        else {
            const target = await this.resolveTargetQq();
            if (!target.ok)
                return true;
            isOther = target.isOther;
            const cks = await resolveSharedMysCks(this.e, target.qq);
            const active = getActive(target.qq);
            gameUid = active?.uid || '';
            if (!cks.length) {
                await this.reply(isOther
                    ? `对方（${target.qq}）尚未在云崽绑定米游社 Cookie，可使用「p资料 <米游社UID>」直接查询公开资料。`
                    : '未检测到米游社 Cookie。请先使用云崽通用绑定（如 #扫码登录 / #绑定cookie），或私聊发送「p绑定ck <Cookie>」，也可直接发送「p资料 <米游社UID/昵称>」查询公开资料。');
                return true;
            }
            for (const candidate of cks) {
                const candApi = createApi(gameUid || '0', candidate.cookie, candidate.device ? { device: candidate.device } : {});
                const [cardRes, rolesRes] = await Promise.allSettled([
                    candApi.getGameRecordCard(candidate.mysUid),
                    candApi.getUserGameRoles(true),
                ]);
                const cardList = cardRes.status === 'fulfilled' && Array.isArray(cardRes.value?.data?.list) ? cardRes.value.data.list : [];
                const foundCard = cardList.find((c) => Number(c?.game_id) === HYG_GAME_ID) || null;
                const roleList = rolesRes.status === 'fulfilled' && Array.isArray(rolesRes.value?.data?.list) ? rolesRes.value.data.list : [];
                const foundRole = roleList.find((r) => r?.is_chosen) || roleList[0] || null;
                if (!firstErrMsg) {
                    if (cardRes.status === 'rejected')
                        firstErrMsg = cardRes.reason?.message || '';
                    else if (rolesRes.status === 'rejected')
                        firstErrMsg = rolesRes.reason?.message || '';
                }
                if (!cookie) {
                    cookie = candidate.cookie;
                    mysUid = candidate.mysUid;
                    device = candidate.device || '';
                }
                if (foundCard || foundRole) {
                    cookie = candidate.cookie;
                    mysUid = candidate.mysUid;
                    device = candidate.device || '';
                    hygCard = foundCard;
                    hygRole = foundRole;
                    if (foundCard)
                        break;
                }
            }
        }
        const resolvedUid = String(hygRole?.game_uid || hygCard?.game_role_id || gameUid || '');
        const resolvedRegion = String(hygRole?.region || hygCard?.region || '');
        let hygIndexData = null;
        let hygBasicData = null;
        if (cookie && resolvedUid) {
            const api = createApi(resolvedUid, cookie, {
                ...(resolvedRegion ? { server: resolvedRegion } : {}),
                ...(device ? { device } : {}),
            });
            const [idxRes, basicRes] = await Promise.allSettled([
                api.getHygIndex(),
                api.getHygRoleBasicInfo(),
            ]);
            if (idxRes.status === 'fulfilled')
                hygIndexData = idxRes.value?.data || null;
            if (basicRes.status === 'fulfilled')
                hygBasicData = basicRes.value?.data || null;
        }
        if (!userInfo && !hygCard && !hygRole && !hygIndexData && !hygBasicData) {
            await this.reply(`查询米游社资料失败：${firstErrMsg || '未获取到米游社资料'}`);
            return true;
        }
        const rawCardStats = Array.isArray(hygCard?.data)
            ? hygCard.data.map((item) => ({
                name: String(item?.name || '-').trim(),
                value: String(item?.value ?? '-').trim(),
            }))
            : [];
        const findCardVal = (re) => rawCardStats.find((s) => re.test(s.name))?.value;
        const loginDays = findCardVal(/入住天数|已入住/) ?? (hygBasicData?.cumulative_login_days != null ? String(hygBasicData.cumulative_login_days) : '-');
        const neighborCnt = findCardVal(/友邻/) ?? (Array.isArray(hygIndexData?.npc_list) ? String(hygIndexData.npc_list.length) : '-');
        const treeLevel = hygBasicData?.planet_tree_level ?? hygRole?.level ?? hygCard?.level;
        const houseScore = findCardVal(/房屋评分/) ?? '-';
        const cardStats = hygCard || hygBasicData
            ? [
                { name: '已入住', value: `${loginDays}天`.replace(/天天$/, '天') },
                { name: '入住友邻数', value: String(neighborCnt) },
                { name: '露卡树', value: treeLevel != null ? `${treeLevel}级` : '-' },
                { name: '房屋评分', value: String(houseScore) },
            ]
            : [];
        const rawGalaxy = String(hygBasicData?.galaxy_name || '').trim();
        const galaxyName = rawGalaxy ? (rawGalaxy.endsWith('星系') ? rawGalaxy : `${rawGalaxy}星系`) : '';
        const codex = hygIndexData?.codex || null;
        const codexTotal = codex?.total_progress || {};
        const collectionSummary = codex
            ? {
                title: '万象收藏',
                score: codex.codex_score != null ? String(codex.codex_score) : '',
                collected: codexTotal.cur != null && codexTotal.total != null ? `${codexTotal.cur}/${codexTotal.total}` : '',
                rate: codexTotal.percent != null ? `${codexTotal.percent}%` : '',
            }
            : null;
        const categoryStats = Array.isArray(codex?.list)
            ? codex.list.map((item) => ({
                name: String(item?.name || '-').trim(),
                value: `${item?.cur ?? 0}/${item?.total ?? 0}`,
            }))
            : [];
        const displayName = hygBasicData?.nickname || hygRole?.nickname || hygCard?.nickname || userInfo?.nickname || '星布谷地旅人';
        const displayUid = resolvedUid;
        const displayRegion = hygRole?.region_name || hygCard?.region_name || (hygBasicData?.galaxy_name ? `${hygBasicData.galaxy_name}星系` : '');
        const displayLevel = hygRole?.level ?? hygCard?.level ?? hygBasicData?.planet_tree_level ?? null;
        const hasAnyCardData = Boolean(cardStats.length || collectionSummary || categoryStats.length);
        const profileData = {
            enTitle: 'MYS PLANET PROFILE',
            title: `${displayName} · 星布谷地名片`,
            subtitle: displayUid
                ? `UID ${displayUid}${displayRegion ? ` · ${displayRegion}` : ''}${displayLevel != null ? ` · Lv.${displayLevel}` : ''}`
                : `米游社 UID ${mysUid}`,
            sourceLabel: cookie ? '米游社战绩名片' : '米游社公开资料',
            nickname: displayName,
            galaxyName,
            role: displayUid
                ? {
                    nickname: displayName,
                    uid: displayUid,
                    region: displayRegion || '国服',
                    level: displayLevel,
                    isPublic: hygCard?.is_public,
                }
                : null,
            collectionSummary,
            categoryStats,
            cardStats,
            notice: !cookie
                ? '提示：当前未检测到米游社 Cookie，绑定后可查看游戏战绩名片。'
                : !hasAnyCardData
                    ? '提示：暂未获取到战绩名片数据，可能是米游社未公开战绩展示。'
                    : undefined,
        };
        const fbLines = [
            `【${profileData.title}】`,
            ...(galaxyName ? [`当前星系：${galaxyName}`] : []),
            ...(profileData.role
                ? [
                    `角色：${profileData.role.nickname} (UID ${profileData.role.uid} · ${profileData.role.region}${profileData.role.level != null ? ` · Lv.${profileData.role.level}` : ''})`,
                ]
                : []),
            ...cardStats.map((s) => `  · ${s.name}：${s.value}`),
            ...(collectionSummary
                ? [
                    `万象收藏：${collectionSummary.score ? `收藏值 ${collectionSummary.score} · ` : ''}${collectionSummary.collected ? `已收集 ${collectionSummary.collected}` : ''}${collectionSummary.rate ? ` · 收集度 ${collectionSummary.rate}` : ''}`,
                ]
                : []),
            ...categoryStats.map((s) => `  · ${s.name}：${s.value}`),
        ];
        return this.replyRender('mysProfile/index.html', profileData, fbLines.join('\n'));
    }
    async signCalendar() {
        const qq = String(this.e.user_id);
        const shared = await resolveSharedMysCk(this.e, qq);
        const active = getActive(qq);
        const cookie = shared?.cookie || '';
        const uid = active?.uid || '0';
        const api = createApi(uid, cookie, shared?.device ? { device: shared.device } : {});
        let homeRes;
        try {
            homeRes = await api.getSignHome(HYG_SIGN_ACT_ID);
        }
        catch (err) {
            await this.reply(`获取星布谷地签到奖励日历失败：${err?.message || err}`);
            return true;
        }
        let signInfo = null;
        if (cookie && uid && uid !== '0') {
            try {
                const infoRes = await api.getSignInfo(HYG_SIGN_ACT_ID);
                signInfo = infoRes?.data || null;
            }
            catch {
            }
        }
        return this.renderSignPage({
            home: homeRes?.data || {},
            signInfo,
            uid: uid !== '0' ? uid : '',
            gameName: active?.gameName || '',
            justSigned: false,
            statusText: signInfo
                ? signInfo.is_sign
                    ? `今日已签到 · 本月累计 ${signInfo.total_sign_day ?? 0} 天`
                    : `今日未签到 · 本月已签 ${signInfo.total_sign_day ?? 0} 天`
                : '本月签到奖励预览（发送「p签到」即可打卡）',
        });
    }
    async dailySign() {
        const qq = String(this.e.user_id);
        const ctx = await resolveHygUserContext(this.e, qq);
        if (!ctx.ok) {
            await this.reply(ctx.reason);
            return true;
        }
        const { api, uid, gameName } = ctx;
        let signInfo = {};
        let justSigned = false;
        let statusText = '';
        try {
            const infoRes = await api.getSignInfo(HYG_SIGN_ACT_ID);
            signInfo = infoRes?.data || {};
            if (signInfo.is_sign) {
                statusText = `今日已完成签到 · 本月累计 ${signInfo.total_sign_day ?? 0} 天`;
            }
            else {
                await api.sign(HYG_SIGN_ACT_ID);
                justSigned = true;
                const refreshed = await api.getSignInfo(HYG_SIGN_ACT_ID).catch(() => null);
                if (refreshed?.data) {
                    signInfo = refreshed.data;
                }
                else {
                    signInfo = {
                        ...signInfo,
                        is_sign: true,
                        total_sign_day: Number(signInfo.total_sign_day ?? 0) + 1,
                    };
                }
                statusText = `签到成功！本月累计签到 ${signInfo.total_sign_day ?? 1} 天`;
            }
        }
        catch (err) {
            await this.reply(`米游社签到失败：${err?.message || err}`);
            return true;
        }
        let home = {};
        try {
            const homeRes = await api.getSignHome(HYG_SIGN_ACT_ID);
            home = homeRes?.data || {};
        }
        catch {
            home = {};
        }
        return this.renderSignPage({
            home,
            signInfo,
            uid,
            gameName,
            justSigned,
            statusText,
        });
    }
    async renderSignPage(opts) {
        const awardsRaw = Array.isArray(opts.home?.awards) ? opts.home.awards : [];
        const totalSigned = Number(opts.signInfo?.total_sign_day ?? 0);
        const isSignedToday = Boolean(opts.signInfo?.is_sign);
        const awards = awardsRaw.map((a, idx) => {
            const day = idx + 1;
            const signed = totalSigned > 0 && day <= totalSigned;
            const isTodayReward = isSignedToday ? day === totalSigned : day === totalSigned + 1;
            return {
                day,
                name: String(a?.name || '奖励'),
                cnt: Number(a?.cnt ?? 1),
                icon: String(a?.icon || ''),
                signed,
                isToday: isTodayReward,
            };
        });
        const todayAward = awards.find((a) => a.isToday) || awards[0] || null;
        const month = opts.home?.month || new Date().getMonth() + 1;
        const title = `星布谷地 · ${month}月米游社签到`;
        const subtitle = opts.uid
            ? `${opts.gameName ? `${opts.gameName} · ` : ''}UID ${opts.uid}`
            : `活动 ID ${HYG_SIGN_ACT_ID}`;
        const fallback = [
            `【${title}】`,
            opts.statusText,
            ...(todayAward ? [`今日奖励：${todayAward.name} ×${todayAward.cnt}`] : []),
            ...(awards.length
                ? [`本月共 ${awards.length} 天奖励，前 5 天：${awards.slice(0, 5).map((a) => `D${a.day} ${a.name}×${a.cnt}`).join('、')}`]
                : []),
        ].join('\n');
        return this.replyRender('mysSign/index.html', {
            enTitle: 'MYS DAILY SIGN',
            title,
            subtitle,
            sourceLabel: '米游社 luna/sign',
            statusText: opts.statusText,
            justSigned: opts.justSigned,
            isSignedToday,
            totalSigned,
            missedDays: Number(opts.signInfo?.sign_cnt_missed ?? 0),
            todayAward,
            awards,
        }, fallback);
    }
}
export function setMysApiFactory(factory) {
    customApiFactory = factory;
}
//# sourceMappingURL=mys.js.map