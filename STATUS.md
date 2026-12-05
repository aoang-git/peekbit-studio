# STATUS.md — peekbit-studio

> 本文件保持精简（不超过 80 行）；已完成里程碑归档至 `docs/archive/`。

## 当前状态（2026-12-01 基线；2026-12-06 更新 daemon 发布状态）

- **所处阶段**：Phase 3 云端、管理后台与工坊体验迭代已全部完成（`peekbit-studio` 已接入 `https://api.peekbit.aoangen.top`，并通过 GitHub Actions 自动部署至 `https://peekbit.aoangen.top`）。
- **已落地并实机验证的能力**：
  - 双主题三区工作台 + `FirmwarePanelRegistry`（绑定 `AgentTick_NV3007_279_428x142_USB`）+ 1:1 三界面仿真预览（主时钟 / 带表情 / Agent）+ 首次访问资源下载与 Bootloader 手动重连气泡引导。
  - 全量真实配置读写（`0x37/0x38`、`0x39/0x3A` 播放列表、`0x3B/0x3C`、`0x50/0x51`、`0x52/0x53`、`0x54–0x56`、`0x58/0x59`、`0x5C/0x5D`、`0x60/0x61`、`0x5A`）+ 4 秒 `PING` 保活与 `SESSION_INVALID` 无感自愈 + RTC 校时。
  - **字库工坊（`SFNT v2`）**：本地 `.ttf`/`.otf` 离线光栅化（`52×82` 1bpp `5,740 B`）、设备回读 + IndexedDB CRC 秒开缓存、快速切换 + 编辑角标、写入与清空、原始字体文件与参数工程保留。
  - **媒体工坊（`SGPK v3`）**：本地 PNG/JPG/WebP/GIF 解码与 16 色量化（`125×91` 4bpp `ROW_RLE`/`RAW` 自动回退）、交互式缩放与拖拽裁剪（完整尺寸 / 1:1）、GIF 双档控制（最大帧数抽帧减体积 + 播放帧率）、32 槽回读 + IndexedDB 缓存、拖拽换序、`▶` 10 秒租约实机播放、统一「一键写入」按 CRC 智能增量同步。
  - **蜂鸣器调音台（`0x57 BUZZER_PLAY`）**：6 组快捷提示音预设、最多 16 步频率/扫频/占空比/时长编排、Web Audio 本地试听与实机试播/静音。
  - **离线持久化自定义标签（`0x5C/0x5D`）**：2 槽自定义 ASCII 标签写入 Domain 1，断电重启独立运行可保持。
  - **云端社区、资源下载与后台管理（`HttpCloudProvider`）**：极简用户名密码登录/注册、在线 `.ufs2` 拉取烧录、解耦社区发布与单项增量载入（`theme` / `font` / `gif` / `pack`）、点赞/下载统计、资源下载文件列表与管理（`/v1/downloads` 支持中文文件名后缀与说明）、以及管理员后台（硬件×固件×面板 `.ufs2` 管理、资源文件上传/编辑/删除、社区删隐/精选、用户列表改密/封禁）。
  - **精简资产与可编辑工程分离（`.pbtheme` v1）**：硬件写入/社区分享保持精简编码资产；本地导出/导入自动附带并还原可二次编辑原始素材（原图/原 GIF/源字体与裁剪抽帧参数）。
- **验证状态**：`npm run check`（`arch-guard` + `spec-sync-check` + `typecheck` + `vitest` 11/11 + `vite build`）全绿。
- **移动端现状记录（非主线）**：主线聚焦桌面端浏览器（Web Serial）与 `peekbit-daemon` 上位机联动；已预留 `WebUsbCdcTransport`（桌面端优先走 Web Serial，完全不受影响）。实测 Android Chrome/Edge 新版暴露的 `navigator.serial` 仅支持蓝牙串口且移动端 USB 兼容碎片化严重，暂不投入移动端浏览器直连适配；后续若有便携需求，优先考虑移动端响应式布局 + Android 轻量化 WebView 套壳（原生 `usb-serial-for-android` 桥接）。

## 里程碑状态

- **Phase 4（桌面伴侣）已完成**：`peekbit-daemon` 已切换 `Rust + Tauri v2`（ADR-013），v0.1.4 已通过 tag 驱动自动更新链路发布；Local Bridge `127.0.0.1:17307` 与 `Agent_Status_Runtime` SSE 消费已落地。
- **远期可选（移动端）**：Studio 窄屏响应式布局 + Android 原生 USB 桥接壳 App。
