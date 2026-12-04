# Planet-Plugin

<p align="center">
  <a href="https://github.com/Petitopia/Planet-Plugin"><img src="./resources/common/images/slogan.png" width="320" alt="Planet-Plugin"></a>
</p>
<h1 align="center">Planet-Plugin</h1>
<h4 align="center">🌱 Yunzai 《星布谷地》Bot 插件 ｜ 交流群 1138042372 🌱</h4>

> [!tip]
> 说明
>
> 本插件基于 **TypeScript + SCSS** 与 **ZZZ-Plugin** 工程架构构建，仅供学习与玩家社群交流使用。
>
> 在使用或提交 PR 前请 **务必** 完整阅读 `README` 内容。

# 安装

进入 Yunzai 根目录，运行下述指令安装：

使用 GitHub

```bash
git clone --depth=1 https://github.com/Petitopia/Planet-Plugin.git ./plugins/Planet-Plugin
```

进入插件目录安装依赖（如自行从 `dev` 分支构建）：

```bash
cd ./plugins/Planet-Plugin
pnpm install
pnpm build
```

安装后重启 Yunzai 即可使用（如安装默认 `main` 发行分支则无需手动编译）。

# 功能

以下所有功能前缀支持：`p`、`pp`、`planet`、`#星布谷地`、`#杏鲍菇` 任选其一（大小写不敏感）。

| 分类 | 功能 | 示例指令 |
| --- | --- | --- |
| 基建 | 帮助总览 / 模块帮助 | `p帮助`、`p帮助 菜谱` |
| 基建 | UID 绑定 / 查询 / 自报体力 | `p绑定 1000001`、`p我的`、`p解绑`、`p自报体力 120` |
| P0 | 菜谱查询 / 食材・效果・厨具反查 | `p菜谱 清炖草鱼汤`、`p菜谱 食材 竹笋`、`p菜谱 钓鱼之力`、`p菜谱 煮锅` |
| P0 | 今日菜价行情与刷新前提醒 | `p菜价`、`p菜价 番茄`、`p菜价订阅` |
| P0 | 组队与交友信息桥接 | `p组队`、`p组队 发布 晚8点12人房`、`p组队 完成 <编号>` |
| P0 | 物品图鉴与类别消歧 | `p图鉴 鱼`、`p物品 树胶`、`p图鉴 鱼 草鱼` |
| P0 | 邀请码互助（仅官方域名） | `p邀请码`、`p邀请码 发布 D96CUB8N` |
| P1 | 开荒指引与每日必做提醒 | `p开荒`、`p开荒 第3天`、`p每日必做`、`p每日提醒` |
| P1 | 寄售 / 求购市场桥接 | `p寄售`、`p求购`、`p寄售 发布 竹笋 20` |
| P1 | 巨物排行榜 | `p排行`、`p排行 草鱼`、`p排行 提交 草鱼 72.0` |
| P1 | 友邻手册与生日倒计时 | `p友邻`、`p友邻 云果`、`p生日`、`p生日订阅` |
| P1 | 星屿特产与航线规划 | `p星屿`、`p星屿 竹屿`、`p星屿 规划 竹笋 龙血木` |
| P1 | 格连商店 / 电视购物与卡池机制 | `p商店`、`p商店 上报 小维菊花垫椅`、`p卡池` |
| P1 | 米游社资讯与热帖（预留/Mock） | `p资讯`、`p资讯订阅` |
| P2 | 花卉杂交与作物变异 | `p杂交 月相玫瑰`、`p变异` |
| P2 | 官方兑换码库 | `p兑换码`、`pcode` |
| P2 | 个人收集进度打卡 | `p收集 进度`、`p收集 打卡 草鱼`、`p收集 导出` |
| P2 | 寄念柜星念互动 | `p寄念 我想养一片云`、`p星念`、`p星念 回应 <编号> <内容>` |
| P2 | 谷地工坊星球分享 | `p星球`、`p星球 76723`、`p星球 分享 76723 花园迷宫` |
| P3 | 本地知识库 QA 问答 | `#星布谷地问 树胶能卖吗` |
| 管理 | 多数据源调度 / 别名 / 缓存 | `p数据源`、`p设置源优先级 xbgd 90`、`p删除资源缓存` |

# 多数据源架构与优先级（0–100）

所有查询与写入均由 `DataSourceManager` 统一调度，可在 `config/sources.yaml`、锅巴面板或群内指令中为每个源单独配置 **0–100 优先级（数值越大越优先）** 与启停状态：

- `xbgd`（星光小站 `https://xbgd.sanha2333.cn/api`，默认 `85`）：P0/P1 主动态社区数据源，内置响应缓存与断网降级
- `bugubook`（杏鲍菇手册，默认 `80`）：菜谱主数据源适配槽位
- `local`（本地静态库与 UGC 兜底，默认 `70`）：随插件分发的 `resources/data/*.json` 与本地 `data/Planet-Plugin/ugc/` 持久层
- `buyan`（Buyan Cookbook，默认 `60`）：菜谱英文对照与补集数据源
- `miyoushe`（米游社 Planet 预留适配器，默认 `50`）：**当前米游社官方暂未开放接口**，已预留标准 `IMiyousheClient` 适配器与礼貌限频退避，默认返回显式标记 `Mock` 的示例数据；后续官方接口上线后仅需注入真实 Client 实现即可
- `mock`（本地 Mock 模拟源，默认 `20`）：外部站点不可达或尚无社区上报时的兜底模拟数据源

调整优先级示例：

```text
p数据源
p设置源优先级 mock 95
p禁用数据源 xbgd
```

## 攻略、图鉴协作

若宿主已安装通用图鉴插件，可配合以下社区项目互补使用：

- [Atlas](https://github.com/Nwflower/Atlas)
- [Mora-Plugin](https://gitee.com/Rrrrrrray/mora-plugin)

## QQBot 快捷按钮与回退策略

在支持 `segment.button` 的 TRSS-Yunzai + QQBot-Plugin 环境中，组队发布、邀请码上架、寄售/求购与星念抽卡等交互会自动附加「撤销 / 再抽一条」回调按钮；在频道、私信或不支持按钮的适配器（OneBot / icqq / Satori 等）下会自动回退为图片或纯文本回复。可通过锅巴面板或 `config/config.yaml` 中 `buttons.enable` 开关控制。

## 资源缓存管理

插件默认随包分发经无水印核验的《星布谷地》官方公开背景与角色徽章资源（`resources/common/images/`）。运行期按需下载的缓存图片位于 `resources/images/cache/`，可通过 `p删除资源缓存` 一键清理。

# 贡献

请先 `fork` 或切换至本仓库 **`dev` 分支**，修改 **`dev` 分支** 并测试完成后提交 PR。

**请注意：**

> [!important]
> 请勿直接修改 **`main`** 分支的 `dist/` 等编译产物；请基于 `dev` 分支修改并提交 PR，CI 会自动编译 TS 并同步到 `main`。
>
> 请勿直接修改 **`resources`** 下的 `.css` 编译产物；请基于 `dev` 分支对应的 `.scss` 文件修改并提交，CI 会自动编译 SCSS 并同步到 `main`。

## 开发规范

* 提交前请确保本地已运行 `pnpm check`，能够成功通过且无报错
* 回归测试：`pnpm test`，使用模拟消息与本地数据，不依赖外部线上状态
* 代码风格请参考 [eslint.config.mjs](./eslint.config.mjs)
  * 代码自检：`pnpm lint`
  * 自动修复：`pnpm lint:fix`

## TS 环境、编译

* 在宿主环境下（如将插件安装于 TRSS-Yunzai / Miao-Yunzai 中进行开发），使用 [tsconfig.json](./tsconfig.json)：
  * 全部编译：`pnpm build`
  * 监听编译：`pnpm watch`
* 在脱离宿主环境下（如独立开发或在 GitHub Actions 中编译），使用 [tsconfig.src.json](./tsconfig.src.json)：
  * 全部编译：`pnpm build:src`
  * 监听编译：`pnpm watch:src`

## SCSS 编译

* 本项目所有模板样式均使用 SCSS 编写（位于 [resources](./resources/) 各子目录），开发时请修改 `.scss`，切勿提交生成的 `.css` 文件：
  * 全部编译：`pnpm build:css`
  * 监听编译：`pnpm watch:css`

# 鸣谢

- 架构与工程规范参考 [ZZZure/ZZZ-Plugin](https://github.com/ZZZure/ZZZ-Plugin)
- 社区生态与公开数据参考：
  - [星光小站](https://xbgd.sanha2333.cn)
  - [杏鲍菇手册](https://bugubook.cn)
  - [Petit Planet Cookbook](https://blog.buyan.me)
  - [谷地工坊](https://petitmaker.com.cn)
  - 布谷工具箱

## 仓库贡献者

<a href="https://github.com/Petitopia/Planet-Plugin/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=Petitopia/Planet-Plugin" />
</a>

## Reportbeats

![Alt](https://repobeats.axiom.co/api/embed/08302b61124ef34a068d202c7b607df86fc049c1.svg "Repobeats analytics image")

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=Petitopia/Planet-Plugin&type=Date)](https://star-history.com/#Petitopia/Planet-Plugin&Date)

# 其他

- 本项目仅供学习使用，请勿用于商业用途
- [AGPL-3.0 License](./LICENSE)
