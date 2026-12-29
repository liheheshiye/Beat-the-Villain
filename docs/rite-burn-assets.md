# 化解步骤素材说明

## 现在用的素材

请神和化解四步（祭白虎 → 撒豆 → 接贵人 → 化宝）用的是本项目自己生成的**纸扎风贴纸**，统一奶油色粗描边、扁平上色、墨线勾边，和 3D 街景、2D 拍打环节放在一起不打架。

| 文件 | 用在哪 | 尺寸 |
|------|--------|------|
| `assets/sprite-tiger.webp` | 祭白虎：黄身黑纹、额头有「王」的纸扎白虎 | 720×653 |
| `assets/sprite-pork.webp` | 祭白虎：肥猪肉（拖到虎口） | 320×157 |
| `assets/sprite-scrap.webp` | 祭白虎：打烂的小人纸碎片（封口后飞入虎口） | 160×175 |
| `assets/sprite-bowl.webp` | 撒豆：红漆豆碗 | 512×384 |
| `assets/sprite-mung.webp` | 撒豆：绿豆（飞行粒子） | 128×98 |
| `assets/sprite-sesame.webp` | 撒豆：芝麻（飞行粒子） | 96×168 |
| `assets/sprite-burner.webp` | 化宝：化宝炉 | 512×403 |
| `assets/sprite-joss.webp` | 化宝：金纸束（手里与炉内） | 384×382 |
| `assets/sprite-yuanbao.webp` | 化宝：船形元宝（手里与炉内） | 256×150 |
| `assets/sprite-flame-a.webp` | 化宝：高火舌（单苗） | 320×419 |
| `assets/sprite-flame-b.webp` | 化宝：三舌宽火 | 360×450 |
| `assets/sprite-flame-c.webp` | 化宝：矮卷火 | 300×309 |
| `assets/sprite-smoke-a.webp` | 化宝：卷曲烟缕 | 200×573 |
| `assets/sprite-smoke-b.webp` | 化宝：云朵烟团 | 300×213 |
| `assets/sprite-halo.webp` | 请神：观音背后的纸扎背光 | 640×630 |
| `assets/sprite-guanyin.webp` | 请神：白衣观音坐像（莲花座、净瓶、眉心红点） | 720×922 |
| `assets/sprite-censer.webp` | 请神：三足香炉 | 512×633 |
| `assets/sprite-stick.webp` | 请神：线香（点燃后的火星和烟由程序绘制） | 49×360 |

十八张合计约 790KB，全部进离线预缓存。贴图没加载出来时，`js/gfx/draw.js` 会回退到 Canvas 矢量绘制（白虎回退成一张写着「虎」的黄色纸卡），流程不会卡住。

## 素材是怎么来的

- 画面由图像模型按文字描述生成，再由去背景工具抠成透明底，最后在本地裁掉透明边、缩到上表尺寸。提示词只描述「传统纸扎贴纸画风 + 主体 + 纯色背景」，没有把任何现成图片当作参考图喂进去。
- 参考的是同类产品（Da Siu Yan 网页版 / App）的**画风和互动方式**：纸扎白虎张口、肥猪肉拖到虎口封口、撒芝麻绿豆、化宝炉焚化。**没有使用它们的任何图片**。
- 竞品的素材是 256px 的贴图，授权不明；`tmp-comp/` 里那几张就是从竞品站点下载来对比用的，请不要打包、不要上线，条件允许的话直接删掉。

## 仪式要素对照

- **祭白虎**：惊蛰日白虎出山，用肥猪肉抹纸白虎的嘴让它「满口油水」不再张口伤人，再把打烂的小人纸送入虎口，以凶制凶。程序里是两拍：拖肉封口 → 碎纸入虎口。
- **撒豆化解**：撒芝麻与绿豆，寓意「大事化小，小事化无」。程序里点按 7 次，豆子向四周散开而不是倒回碗里。
- **化宝**：焚化元宝与金银衣纸，象征小人影响随烟消散、招财进宝。用的是化宝炉，不是祭白虎后撒豆的红漆盆。火与烟也是纸扎贴纸（三款火苗、两款烟缕，扁平色块加墨线勾边），火星是程序画的扁平四角星；数量压得比较小，不会遮住炉里的元宝。
- **请神**：鹅颈桥档口最常供观音，也有供关公、齐天大圣、黄大仙的；这里用纸扎观音坐像加纸扎背光。原来的 3D 观音扫描像（CC0）保留成开关 `USE_3D_DEITY`（`js/scenes/invite.js` 顶部，默认 `false`）；打开时要把 `models/guanyin.glb`、`js/vendor/GLTFLoader.js`、`js/vendor/DRACOLoader.js`、`js/scenes/deity3d.js` 和 `js/vendor/draco/*` 加回 `sw.js` 的 `ASSETS`。

## 旧素材

`assets/white-tiger.png`、`assets/cult-joss-paper.jpg`、`assets/cult-yuanbao.png`、`assets/rite-*.webp`、`assets/wm-*` 是上一版的照片与公有领域素材，代码已不再引用，也不在预缓存里；确认不需要后可以删除。
