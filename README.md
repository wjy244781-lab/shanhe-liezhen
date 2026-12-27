# 山河列阵

汉末群雄题材的中文沙盘策略游戏。开府、招募与编队，从一块沃野打到帝都洛阳。可以在本机单人开局，也可以邀请朋友共用一片大地图。全部充值为模拟操作，不会付款。

[下载最新游戏包](https://github.com/wjy244781-lab/shanhe-liezhen/releases/latest) · [安卓安装](docs/ANDROID.md) · [玩法手册](docs/PLAY.md) · [武将与衣装索引](docs/ROSTER.md) · [联机与存档](docs/OPERATIONS.md) · [设计记录](docs/DESIGN.md) · [原画制作](docs/ART.md) · [发行检查](docs/QA.md)

![山河列阵标题画面](docs/screens/01-title.jpg)

## 马上开始

从 Releases 下载文件名以 `shanhe-liezhen-v` 开头的游戏文件。安卓设备直接安装 APK。电脑玩家和房主下载 ZIP 并完整解压。GitHub 自动打包的 Source code 需要另行构建。

- **安卓**　Android 8.0 及以上，需较新的系统 WebView。签名 APK 内含单人内容，第一次启动也可断网。点「联机征战」通过 HTTPS 加入同一服务器。网页和安卓之间可用 JSON 文件迁移单人存档，操作见[安卓指南](docs/ANDROID.md)。
- **单人**　在新版 Chrome 或 Edge 打开 `web/index.html`。点击「单人征战」，或从「征战存档」选择三卷中的一卷并自选起兵州。第一军已经就绪，可点左侧主线箭头选择第一块地，也可以点「军师」或按 H 查看建议。进度保存在浏览器。移动目录或升级前从「设置」导出存档。
- **联机**　服务器需要 Node.js 22.14 或更新版本。运行包内 `start.cmd`、`./start.sh` 或 `node server.mjs`，访问 [本机游戏](http://127.0.0.1:4180/)，注册后创建或加入战局。用「好友约战」等人到齐再同时开局，或用「随时加入」立即起兵。与其他设备联机见[部署说明](docs/OPERATIONS.md)。
- **手机与离线网页**　从 HTTPS 站点或开服电脑上的回环地址进入游戏，点击标题页右上角的下载图标。下载完成后，即使服务器关闭，也可在同一浏览器打开原地址单人游玩。支持安装的浏览器可添加到主屏幕。见[离线说明](docs/OPERATIONS.md#安装和离线资源)。

## 五星登场

![赵云持枪登场](docs/screens/81-legend.jpg)

点「武将 → 图鉴」选择任意五星，再点「登场」，可免费查看全体 100 位五星的立体演出。试试在定格后拖动转身、拉近视角或隐藏界面。抽到五星时直接进入全屏演出，十连中每位五星依次出场。回看和跳过均不影响结果。

[孙尚香开弓](docs/screens/82-arrow.jpg) · [诸葛亮揽扇](docs/screens/83-fan.jpg) · [吕布挥戟](docs/screens/84-halberd.jpg) · [22 秒演出视频](https://github.com/wjy244781-lab/shanhe-liezhen/releases/download/v2.8.0/shanhe-liezhen-v2.8.0-five-stars.mp4)

| 安卓单抽 | 转身近观 | 十连登场 |
| --- | --- | --- |
| ![单抽](docs/screens/85-android-legend.jpg) | ![近观](docs/screens/86-android-orbit.jpg) | ![多名五星](docs/screens/87-android-batch.jpg) |

100 位五星各配独立面部贴图。武将共用一套骨骼系统，搭配 18 类兵器，人物的脸型、身形、冠饰、配色和动作由造型配置组合。WebGL 2 不可用时显示全屏原画。查看[玩法说明](docs/PLAY.md#五星登场)。

## 锦衣入阵

![赵云穿龙吟雪夜](docs/screens/90-regalia.jpg)

五星详情的「衣装」里点「立体试穿」，也可在「登场」里点左上角的衣装名。100 套典藏和 24 套节气衣装配有立体造型，还能切换水墨丹心与金箔流光。未拥有的衣装也能试穿。回到衣装页正式穿戴后，下次招募就会以新衣装登场。

[青雷破晓近景](docs/screens/91-season.jpg) · [金阙擎苍](docs/screens/92-tide.jpg) · [安卓试穿](docs/screens/93-dressing.jpg) · [换装后登场](docs/screens/94-worn.jpg)

## 百相流光

![赵云雪夜出枪，使用游戏内留影功能导出](docs/screens/95-shutter.jpg)

在图鉴里点「登场」，定格后点「留影」。选「交锋」停在出招的一刻，拖动人物调节朝向，再换一处景色。保存时只导出画面，安卓和电脑均支持离线取景。

[电脑取景](docs/screens/96-studio.jpg) · [安卓取景](docs/screens/97-lens.jpg) · [安卓导出的原图](docs/screens/98-mobile-photo.jpg) · [换装招募实录](https://github.com/wjy244781-lab/shanhe-liezhen/releases/download/v3.0.0/shanhe-liezhen-v3.0.0-regalia.mp4)

## 实际画面

![九州地图](docs/screens/02-world.jpg)

[择地起兵](docs/screens/15-origins.jpg) · [行军路线预览](docs/screens/18-path.jpg) · [逐格开拓](docs/screens/24-advance.jpg) · [同盟集结](docs/screens/26-rally.jpg) · [火攻](docs/screens/duel-fire.jpg) · [水攻](docs/screens/22-flood.jpg) · [逐将战绩](docs/screens/duel-breakdown.jpg)

| 主城营建 | 十连招募 |
| --- | --- |
| ![城建](docs/screens/03-city.jpg) | ![招募结果](docs/screens/08-ten.jpg) |
| 战斗回放 | 典藏衣装 |
| ![战斗](docs/screens/duel-thunder.jpg) | ![衣装](docs/screens/10-outfit.jpg) |

| 开拓路线 | 阵型推演 |
| --- | --- |
| ![从荆州到洛阳](docs/screens/23-frontier.jpg) | ![五阵对比](docs/screens/25-forecast.jpg) |

![赵云 · 本相与龙吟雪夜](docs/screens/61-diptych.jpg)

[手机并排鉴赏](docs/screens/62-compare-phone.jpg) · [关羽 · 金阙擎苍](docs/screens/63-guanyu.jpg) · [荀灌 · 银戟冲霄](docs/screens/64-xunguan.jpg)

![典藏画册与武将本相](docs/screens/19-collection.jpg)

[水镜清谈](docs/screens/20-scholars.jpg) · [手机画册](docs/screens/21-handheld.jpg)

![楼船夜渡](docs/screens/27-river.jpg)

[赤壁横江](docs/screens/28-ember.jpg) · [手机会战榜单](docs/screens/29-river-team.jpg) · [共讨奖励](docs/screens/30-river-goals.jpg)

![兰台春秋](docs/screens/31-orchid.jpg)

[荆襄水营](docs/screens/32-river-army.jpg) · [荀灌典藏](docs/screens/35-costume.jpg) · [五阵推荐](docs/screens/33-recommend.jpg) · [手机阵容簿](docs/screens/34-drafts.jpg)

[离线资源](docs/screens/36-offline.jpg) · [横屏布局](docs/screens/37-landscape.jpg) · [停服后十连](docs/screens/38-disconnected.jpg)

![诸侯军情与行军定位](docs/screens/39-rivals.jpg)

[单人难度](docs/screens/41-calm.jpg) · [手机军情](docs/screens/40-rivals-mobile.jpg) · [存档概览](docs/screens/16-archives.jpg) · [手机起兵](docs/screens/17-origins-phone.jpg)

| 桃园军议 | 宝物库 |
| --- | --- |
| ![林间试弓](docs/screens/42-council.jpg) | ![旧档补齐宝物后的全库](docs/screens/43-relics.jpg) |

[列传战前](docs/screens/44-episode.jpg) · [手机宝物库](docs/screens/45-vault-mobile.jpg) · [万里归一](docs/screens/46-epilogue.jpg)

| 军师问策 | 战后推演 |
| --- | --- |
| ![开拓建议](docs/screens/47-counsel.jpg) | ![战后推演](docs/screens/49-debrief.jpg) |

[内政建议](docs/screens/48-administration.jpg) · [手机军略](docs/screens/50-war-mentor.jpg)

![四时衣冠 · 夏](docs/screens/51-summer.jpg)

[春 · 惊蛰](docs/screens/52-spring.jpg) · [秋 · 手机画册](docs/screens/53-autumn.jpg) · [冬 · 全幅鉴赏](docs/screens/54-winter.jpg) · [节气衣装](docs/screens/55-wardrobe.jpg)

![好友约战 · 诸侯会盟](docs/screens/56-accord.jpg)

[手机候场](docs/screens/57-seat.jpg) · [九州起兵图](docs/screens/58-change-seat.jpg) · [帐中议事](docs/screens/59-chat.jpg) · [玉璧来源](docs/screens/60-jade.jpg)

![临阵指挥 · 集火](docs/screens/65-lead.jpg)

[横屏坚守](docs/screens/66-guard.jpg) · [竖屏火矢](docs/screens/67-ignite.jpg) · [战报与手令](docs/screens/68-orders.jpg) · [开战选项](docs/screens/69-chapter.jpg)

![演武场 · 赤壁东风对桃园同心](docs/screens/70-academy.jpg)

[手机布阵](docs/screens/71-spar.jpg) · [演武谱](docs/screens/72-challenge.jpg) · [试用未招募武将](docs/screens/73-preview.jpg) · [横屏心愿](docs/screens/74-wish.jpg) · [切磋发令](docs/screens/75-direct.jpg)

| 安卓标题 | 读回网页存档 | 十连招募 |
| --- | --- | --- |
| ![安卓启动](docs/screens/76-android.jpg) | ![安卓读档](docs/screens/77-device.jpg) | ![安卓招募](docs/screens/79-apk-ten.jpg) |

[安卓横屏](docs/screens/78-rotate.jpg) · [进入九州](docs/screens/80-upgrade.jpg) · [离线转身](docs/screens/88-guan.jpg) · [覆盖安装后读档](docs/screens/89-keep.jpg)

## 游戏内容

- 54 × 60 的六边形地图，九州、45 座城关和五路电脑势力。单人可选安民、逐鹿或鏖兵。诸侯按库存征兵、经营州郡、派第二军驻防、响应集结，赛季页可查看公开军情。一局最多 11 位真人，支持组建同盟、共享前线、协防、定时集结、停战及分频道聊天。
- 好友约战支持 2 至 11 人和五路电脑。邀请链接或八位邀请码入场，查看起兵地、实时议事和全员就绪。候场期间不计时，开战后锁定名单并关闭模拟充值。普通战局保留中途加入和模拟充值。
- 600 位取材于史传、古典小说和民间传说的武将。600 件典藏衣装各有名称和立绘，另有 24 件节气衣装和两种绘卷效果。46 卷画册各有三档收集奖励。所有武将都可单幅或并排鉴赏，前四卷 24 位武将的本相、典藏和节气均有独立的 1024 × 1536 立绘。三类招募、心愿、保底、功勋兑换和招募记录。
- 演武场可自由试用全部 600 人，选择双方武将、站位、兵书、阵型、天气、地势与训练规格。支持自动和亲自指挥，用演武谱分享对阵。
- 阵容簿可锁定先锋，按五种战斗目的选将，跨季保存八套编队。标记目标后可选择稳进或直取，逐格规划开拓路线。出征和列传提供五阵推演，每阵试战 80 次，比较战损、战果和攻城能力。
- 三位幕僚从开拓、内政和军略给出实时建议。战后还可以从进攻或防守一方替换己方阵型，保留战报里的其他条件，复算五阵战果。
- 四支可配置部队，前中后三将、四类兵种、五种阵型、36 类战法、八种兵书和 66 组人物羁绊。侦察、长途士气、屯田、扫荡、驻防和攻城，可在五种地形战场复盘，查看逐将战绩。
- 每日江上会战，三路船队、轮换守将与天气。每人可出战五次，同一战局共享讨伐进度，三档奖励达成即发。
- 24 关列传各有独立场景与两条军议。可直接挑战或亲自指挥，逐合使用六道手令，随时退出续战或托管。收集 24 件宝物，为武将佩戴和精炼。每关可免费复盘补齐星级奖励。
- 十二种建筑、五项科技、征兵、交易、主线与每日军务、签到。占领含洛阳在内的三座城关并守满两分钟，可提前结算。七日届满按势力决胜，跨季保留长期养成。
- 原创国风美术与配乐，资源随包提供。电脑和手机浏览器均有布局，桌面支持快捷键，触屏支持双指缩放。

## 从源码构建

```sh
npm ci
npm run build
npm start
```

开发时可用 `npm run dev` 监听文件并重建。客户端输出至 `dist/web`，服务器为 `dist/server.mjs`。服务默认监听 127.0.0.1 的 4180 端口。联机数据写入当前目录下的 `data/`。发行包内附有 `backup.mjs`，可在开服时制作并校验备份。打包时不会包含存档或备份。

| 命令 | 检查内容 |
| --- | --- |
| `npm run roster` | 根据游戏数据重新生成武将与衣装索引 |
| `npm run check` | 严格 TypeScript 类型检查 |
| `npm test` | 核心规则、抽卡分布、地图连通、战斗和跨季通关 |
| `npm run test:entrance` | 检查五星单抽与十连、重播、转身、缩放、多尺寸界面、关闭动效及渲染中断 |
| `npm run test:offline` | 离线下载、取消与修复、升级回退、断网招募、音轨分段和存档续玩 |
| `npm run test:api` | 测试常规联机和好友约战的建局、成员变更、就绪、并发下令与重启 |
| `npm run test:room` | 11 账号满员联机、重试与热备份恢复 |
| `npm run test:transport` | 同端口 HTTP 与 HTTPS、会话隔离和重连 |
| `npm run android` | 使用本机 SDK 和项目证书生成签名 APK 与摘要 |
| `npm run test:apk` | 核对签名与对齐、应用权限和逐个内置文件 |
| `npm run test:android` | 在专用测试包与模拟器中检查约战、招募和重进 |
| `npm run test:android:photo` | 在安卓招募测试后，检查留影导出、读取、解码与系统返回 |
| `npm run test:android:entrance` | 在安卓测试包内实测立体渲染、单抽、多五星十连、试穿与换装重抽，读取重启后的记录 |
| `npm run backup` | 备份当前联机数据库。校验与恢复见联机说明 |
| `npm run verify` | 类型检查、单元测试、发行构建、联机与浏览器回归 |
| `npm run package` | 构建、生成可直接游玩的 ZIP 和 SHA-256 文件 |
| `npm run test:package` | 校验摘要、解压、断网打开单人游戏和独立启动服务器 |

浏览器测试使用 Playwright Core 和本机 Chrome。非标准路径可设置 `CHROME_PATH`。打包及解压测试使用命令行 zip、unzip。原画以可直接运行的 WebP 图集或单幅画提交，无需重新生成。发行目录下的 `web/THIRD-PARTY.txt` 与 `web/fonts/*-license.txt` 保留依赖和字体的许可文本。

`src/engine` 是单人与联机共用的规则，`src/world` 绘制地图，`src/ui` 管理游戏面板，`server` 负责联机账号、指令和持久化，`tests` 包含自动化回归。项目面向单人与小组联机。未接入真实支付或公开运营服务。
