# STATUS.md — peekbit-studio

> 本文件保持精简（不超过 80 行）；已完成里程碑归档至 `docs/archive/`。

## 当前状态（2026-11-28）

- **所处阶段**：Phase 2.3 已在 `bar-279` 实机验收通过（`AgentTick_NV3007_279_428x142_USB` 全量配置、双槽 `SFNT v2` 字库与 32 槽 `SGPK v3` 媒体工坊均已实机跑通）。
- **已落地并实机验证的能力**：
  - 双主题三区工作台 + `FirmwarePanelRegistry`（绑定 `AgentTick_NV3007_279_428x142_USB`）+ 1:1 三界面仿真预览（主时钟 / 带表情 / Agent）。
  - 全量真实配置读写（`0x37/0x38`、`0x3B/0x3C`、`0x50/0x51`、`0x52/0x53`、`0x54–0x56`、`0x58/0x59`、`0x60/0x61`、`0x5A`）+ 4 秒 `PING` 保活与 `SESSION_INVALID` 无感自愈。
  - **字库工坊（`SFNT v2`）**：本地 `.ttf`/`.otf` 离线光栅化（`52×82` 1bpp `5,740 B`）、设备回读 + IndexedDB CRC 秒开缓存、快速切换 + 编辑角标、写入与清空。
  - **媒体工坊（`SGPK v3`）**：本地 PNG/JPG/WebP/GIF 解码与 16 色量化（`125×91` 4bpp `ROW_RLE`/`RAW` 自动回退）、32 槽回读 + IndexedDB 缓存、拖拽换序、`▶` 10 秒租约实机播放、统一「一键写入」按 CRC 智能增量同步。
  - 纯语义 `.pbtheme` v1 本地备份导出与导入（含参数、`fontPack`/`fontPack2`、`facePack`）。
- **验证状态**：`npm run check`（`arch-guard` + `spec-sync-check` + `typecheck` + `vitest` 10/10 + `vite build`）全绿。

## 后续里程碑

- **Step 2.4**：蜂鸣器音效台（`0x57 BUZZER_PLAY` + Web Audio 试听）。
- **Phase 3**：启动 `peekbit-daemon`（C# / .NET 10 常驻后台、Local Bridge `127.0.0.1:17307`、`Agent_Status_Runtime` SSE 与槽位播放规则调度）。
- **Phase 4**：确定服务器与对象存储方案后替换 `ICloudProvider` 接入正式社区与在线 `.ufs2` 分发。
