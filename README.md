# 打小人 · Beat the Villain

一个可在手机浏览器全屏运行的「打小人」互动仪式 PWA。纯前端：vanilla JS + Canvas 2D + WebGL（Three.js）+ Web Audio，单页、可离线。
开场是 3D 体素街景，仪式本身（请神、拍打、掷筊）是 2D Canvas。全部画面与音效都是运行时程序生成的，没有使用任何第三方图片、音频或现成 App 的资源。

![开场体素街景](docs/home.png)
![走到档口](docs/walk.png)
![请神](docs/invite.png)
![拍打](docs/slap.png)
![结果](docs/result.png)

## 快速开始

ES Module 与 Service Worker 需要通过 HTTP 访问，不能直接双击 index.html：

~~~sh
cd da-xiao-ren
python3 -m http.server 8080
~~~

- 电脑预览：打开 http://localhost:8080
- 手机预览：手机与电脑在同一局域网，打开 http://<电脑IP>:8080 。此时可以完整游玩，但浏览器只在 HTTPS 或 localhost 下启用 Service Worker 与「安装到主屏幕」，所以局域网地址下不会离线缓存。要在手机上得到真正的全屏 PWA，请部署到任意 HTTPS 静态托管。

## 仪式流程

| 步骤 | 做什么 | 指引 |
| --- | --- | --- |
| 0 开场（3D） | 鹅颈桥底的体素街景：首页仍是**半侧第三人称**，可 360° 转动 | 点「走到摊位」后镜头**沿路渐渐切到第一人称**；点按画面分段前进；到档口点「坐下」，第一视角正对香案再进选图 |
| 1 照片 | 相册 / 拍照 / 不用图片 | 拖动移动，双指或滑块缩放 |
| 2 名字 | 可留空 | 只存 localStorage，可一键清除 |
| 3 请神 | 轻点三下点燃三炷香 | 香炉上方是观音神像，随香的点燃逐渐亮起；三炷香点完神像放光，点「开始拍打」 |
| 4 拍打 | 点击纸人 20 下 | 每击留下脚印与裂纹；第 5/10/15/20 击进入不同碎裂阶段并换音效；第 20 击纸碎 |
| 5 掷筊 | 掷到圣筊结束 | 笑筊 / 阴筊则再掷一次 |

开场随时可跳过：首页的「跳过入场直接开始」和行走中的同名链接都直接进入选图。跳过不额外消耗免费场次。

## 3D 开场是怎么做的

- 引擎：Three.js r170，已内置在 `js/vendor/three.module.min.js`（MIT，许可证同目录），不依赖 CDN，离线可用。
- 素材：全部是代码里堆出来的方块——天桥与桥墩、灯管、红灯笼、十二间店铺与招牌、四个档口与站在柜台后的老板、双层电车、桥上的车、方块行人、香烟粒子。所有方块人都有眼睛和嘴（主角从背后看是后脑勺，转到正面才看得到脸）。招牌是运行时用 Canvas 画的字，只用通用词（茶餐廳、藥行、士多、鐘錶、涼茶、麵家、雜貨、找換、海味、電器、冰室、文具；香燭、算命、修鞋、打小人），没有品牌名，也没有照片。
- 性能：静态场景合并成两个实例化网格（受光 + 自发光），整场约 160 次绘制调用、1.1 万个三角形；没有阴影、没有后处理；渲染分辨率按帧时间自动降档（最高 2 倍像素比）。
- 行走：按真实时间推进，帧率低的手机走到档口也是同样的几秒；相机被限制在街道内，不会穿进墙或电车道。
- 兼容性：设备没有 WebGL 时自动跳过 3D 入场，直接进入选图并提示一句，仪式本身不受影响。

## 需求对照

- 触摸友好：可点区域不小于 44px；拍打时点纸外也算，落在最近的边缘；挥拍过程中忽略重复点击；禁用页面缩放与下拉刷新；首屏只有按钮接收触摸，点按与拖动会穿透到 3D 画布。
- 打击反馈：拖鞋下挥动画、屏幕震动、闪白、纸屑、击中数字、计数与进度条；Web Audio 合成音效；每击请求一次短震动（普通击 18ms，阶段击 40ms，纸碎 [40, 30, 60]），浏览器不支持时自动跳过；脚印叠层随击数加重，裂纹的数量、长度、线宽与深浅随击数递增。拍打环节沿用原来的 2D 近景，没有改到 3D 里。
- 大图：上传的图片先在浏览器里解码，长边超过 1280px 的先缩到 1280px 再画上 Canvas。
- 免费 5 场：进入「请神」时扣 1 场；用完弹窗提示并回到首页。
- 四语：en / zh-Hans / zh-Hant / es，文案在 i18n/*.json；首次按浏览器语言自动选择，可随时切换。
- 离线：Service Worker 预缓存全部文件（含 Three.js）。
- Pi：首页「Pi 登录」在 Pi 浏览器或 Sandbox 里调用 `Pi.authenticate`，成功后按钮显示用户名。普通浏览器里会提示去 Pi 浏览器 / Sandbox 打开，不会崩溃。支付按钮仍不发场次。见 `docs/pi-signin.md`。

## 目录结构

~~~
da-xiao-ren/
├── index.html            页面骨架与各步骤的 DOM
├── docs/pi-signin.md     Pi 门户登记、Sandbox 试登录、后端边界
├── manifest.webmanifest  PWA 清单（fullscreen / portrait）
├── sw.js                 离线缓存
├── css/style.css
├── i18n/                 en / zh-Hans / zh-Hant / es 文案（JSON）
├── icons/                图标（SVG 源 + PNG）
├── js/
│   ├── main.js           启动、步骤路由、按钮绑定、渲染循环
│   ├── config.js         可调常量（20 击、碎裂阶段、免费场次等）
│   ├── store.js          本轮状态 + localStorage 读写
│   ├── i18n.js           文案加载与 DOM 应用
│   ├── audio.js          Web Audio 音效合成
│   ├── ui.js             指引、步骤条、计数、弹窗、toast
│   ├── photo.js          选图 / 拍照 / 裁剪（仅本机，大图压到 1280px）
│   ├── pi.js             Pi 登录（支付仍需后端，前端不发场次）
│   ├── pwa.js            Service Worker 注册
│   ├── util.js           数学、缓动、震动
│   ├── vendor/           three.module.min.js（Three.js r170，MIT）
│   ├── gfx/              2D canvas 初始化、背景、程序化图形（拖鞋、脚印、纸人、香炉、筊杯）
│   └── scenes/
│       ├── intro3d.js    3D 开场：相机、行走、到档口、坐下
│       ├── voxel-world.js  体素街景（天桥、店铺、档口、招牌）
│       ├── voxel-actors.js 方块人、电车、桥上的车、香烟
│       ├── invite.js     请神
│       ├── slap.js       拍打
│       └── blocks.js     掷筊
└── tools/smoke-test.cjs  端到端冒烟测试（可选）
~~~

## 几个实现细节

- 开场与行走进同一个场景：首屏就是街景，`go('walk')` 只切换浮层并让镜头开始移动，所以从「回到首页」再进来时街景会重置。自动行走时相机会跟在身后，到档口后切到斜侧机位，坐下时推到香案前再淡出。
- 纸的破坏：纸面是一张 720px 的离屏贴图（图片 + 「小人」标题 + 名字）。每击把脚印和裂纹直接画进这张贴图，所以损伤是永久的。纸同时被切成 9×9 的不规则网格，每击给附近网格加损伤；第 5/10/15 击分别撕掉损伤最大的 4 / 10 / 18 片，第 20 击全部飞散。
- 请神：香案下方那块红底金边的牌匾写「有求必應」，香炉上方是 Minneapolis Institute of Art 水月观音 **带彩色扫描贴图** 的轻量 3D 坐像（CC0，约 1.1MB Draco；WebGL 失败时回退 2D）。请神前按已点燃的香数逐渐显亮，点完三炷香后放光。牌匾是中文装饰文字，与店铺招牌一样写死在代码里，不进 i18n。
- 掷筊不是直上直下：筊杯先从手边被拿起，再沿抛物线斜抛出去，落地后还有两次小弹跳，两片落地时刻不同；落地判定在弹跳结束时结算。
- 掷筊只在圣筊结束。为了不让玩家一直掷不到，圣筊概率随次数提高：前两次 45%，第 3–4 次 65%，第 5 次起必出。
- 名字只写入 localStorage 的 dxr.name；图片只在内存里，刷新即消失。

## 隐私

- 图片：只在浏览器里解码、裁剪、绘制，不上传、不存储，关闭页面即消失。登录 Pi 也不会把图片发出去。
- localStorage 里只有四项：dxr.lang、dxr.name、dxr.quota、dxr.sound。Pi 的 uid、用户名和 accessToken 只留在内存里，刷新即消失，页面不显示 token。

## 免费场次与测试

默认 5 场。测试时可在地址后加 ?dev=1，首页会出现「重置免费场次」。也可以在控制台执行 localStorage.removeItem('dxr.quota') 后刷新。

## 接入 Pi

登录已经接上 Pi Browser SDK（`https://sdk.minepi.com/pi-sdk.js`）。启动时调用 `Pi.init({ version: '2.0', sandbox: true })`；在 Pi 浏览器或 Sandbox 里点「Pi 登录」会走 `Pi.authenticate(['username', 'payments'], …)`，按钮改成用户名。普通桌面浏览器里登录会说明要去 Pi 浏览器或 Sandbox 打开，页面不崩溃。

支付仍不在前端完成：`piPayment()` 返回 `BACKEND_REQUIRED`，不会调用 `Pi.createPayment`，也不会加场次。登记应用、Sandbox、accessToken 校验和支付后端见 [docs/pi-signin.md](docs/pi-signin.md)。不要把 API Key 写进这个静态页面。

## 新增语言

1. 复制 i18n/en.json 为 i18n/<code>.json 并翻译；
2. 在 js/i18n.js 的 SUPPORTED 和 LABELS 里加上；
3. 在 sw.js 的 ASSETS 里加上该文件。

## 离线缓存与更新

sw.js 采用「缓存优先」。改动任何文件后请把 sw.js 里的 VERSION 改一下（当前是 dxr-v6），否则已经访问过的手机会继续使用旧缓存。Pi SDK 在 `sdk.minepi.com`，不进离线缓存；脚本加载失败时仪式照常进行。

## 测试

~~~sh
python3 -m http.server 8080 &
node tools/smoke-test.cjs http://localhost:8080/ ./shots ./sample.png
~~~

需要 Playwright（npm i -D playwright）。脚本用手机视口跑完一整轮：确认默认半侧面视角、拖动环顾、点按沿街道前进、跳过后返回、走到档口坐下、上传大图、20 击、掷筊，并检查绘制调用数、震动调用、四语切换、离线重载、免费次数耗尽，以及禁用 WebGL 时自动跳过开场。无头 Chromium 用 SwiftShader 软渲染 3D，帧率低但按真实时间推进，所以行走秒数与真机一致。同一轮里会点「Pi 登录」和「解锁更多场次」：桌面浏览器应看到去 Pi 浏览器 / Sandbox 的说明，且场次不变。

只测登录、不跑仪式：

~~~sh
node tools/pi-login-test.cjs http://localhost:8080/
~~~

手动用 Sandbox 看真实用户名的步骤写在 docs/pi-signin.md。

## 已知限制

- 3D 开场需要 WebGL；不支持时自动跳过，不影响仪式。
- 行走范围限制在档口前的人行道上（可 360° 转视角、可前后走），不能走进店铺或马路。
- 拍打与掷筊仍是 2D 近景；用户的图片不会出现在 3D 场景里。
- 横屏可用但布局较紧凑，建议竖屏；manifest 已声明 portrait。
- iOS Safari 不支持网页全屏 API，全屏依赖「添加到主屏幕」后的独立模式。
- 音效全部为合成音，没有录音素材。
- 拍打震动：点按瞬间通过 `navigator.vibrate` 预约一拍（与拖鞋下落对齐）；第 5/10/15/20 击额外加强。需 **Android Chrome / Pi Browser 等支持震动的浏览器**；**iOS Safari 不支持网页震动**，只能看到画面抖动。

## 第三方

- Three.js r170（MIT），`js/vendor/three.module.min.js`，许可证见 `js/vendor/three.LICENSE.txt`。这是唯一的第三方代码，其余均为本项目原创。
