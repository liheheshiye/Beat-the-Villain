# 用云端新版本覆盖桌面 `da-xiao-ren`

你的 GitHub / 桌面文件夹若缺少 `firstPersonBlend`、`buzzSlapImpact`、`sw.js` 里 `dxr-v9`，说明仍是旧包。用本目录打好的压缩包**覆盖文件**即可（保留本机 `.git`）。

## 1. 拿到 `da-xiao-ren-overlay.tgz`

任选其一：

- **Cursor Cloud Agent 本任务**：在对话/文件面板下载 `uploads/da-xiao-ren-overlay.tgz`（若界面提供下载）。
- **Origin 只拉一次包（不必长期安装习惯）**：`origin auth login` 后 `git clone` 本仓库，在仓库根目录自己打 tar，或只复制改过的文件。
- **已有人把 `main` 推到 GitHub 且含 `dxr-v9`**：从该仓库 `git pull`，不必再用 overlay。

## 2. 覆盖桌面项目（保留 `.git`）

```bash
cd ~/Desktop/da-xiao-ren

# 建议先备份
cp -a . ../da-xiao-ren-backup-$(date +%Y%m%d)

# 解压覆盖（压缩包内不含 .git，不会动你本地 git 历史）
tar -xzf ~/Downloads/da-xiao-ren-overlay.tgz -C .

# 自检：必须有输出
grep -n firstPersonBlend js/scenes/intro3d.js | head -3
grep -n buzzSlapImpact js/util.js | head -2
grep '^const VERSION' sw.js
```

期望：`VERSION = 'dxr-v9'`（或更新）。

## 3. 本地跑

```bash
python3 -m http.server 8080
```

打开 http://localhost:8080/?dev=1  
浏览器 **Application → Service Workers → Unregister**，再硬刷新。

## 4. 推到 GitHub

```bash
git add -A
git status
git commit -m "Sync cloud update: FP walk blend, haptics, Pi sign-in"
git push github main
```

## 覆盖后应看到的变化

- 首页：仍是半侧第三人称。
- 点「走到摊位」：沿路镜头渐变为第一人称。
- 拍打：支持震动的 Android 上有触感（`buzzSlapImpact`）。