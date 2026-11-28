# STATUS.md — peekbit-studio

> 本文件保持精简（不超过 80 行）；已完成里程碑归档至 `docs/archive/`。

## 当前状态（2026-11-28）

- **所处阶段**：Phase 1（M2a）整体框架、双主题工作台与本地设备操作闭环已完成。
- **已落地能力**：
  - 按视觉参考稿更新 [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md)（暗色默认 + 暖纸浅色双主题、PLA 橙 `#ff5b1c` 主色、单屏三区工作台）。
  - 初始化 `peekbit-studio` npm workspace（`packages/peekbit-protocol` + `apps/web`）与自动化守卫（`arch-guard`、`spec-sync-check`）。
  - `packages/peekbit-protocol` 完成 `BoardRegistry`、`CRC32C`、`COBS`、`UFW1`、`.ufs2` 校验与不跨 `1040 B` 分片、双通道传输（`LocalBridgeTransport` 优先探测 + `WebSerialTransport` 降级）与 `PeekBitClient`（握手、校时、外观同步、亮度预览、两步 Bootloader `.ufs2` 烧录/救砖），100% 通过 `PROTOCOL_VECTORS.json` 全部黄金测试向量。
  - `apps/web` 完成 1:1 三区工作台 UI（`01 · Hardware` 硬件选择/连接/本地 `.ufs2` 拖拽烧录、`02 · Community` 占位展示、`03 · 资源管理` 底部控制台与 5 列配置抽屉及实机同步、4 个弹窗壳）。
- **验证状态**：`npm run check`（`arch-guard` + `spec-sync-check` + `typecheck` + `vitest` 6/6 + `vite build`）全绿。

## 后续里程碑

- **Phase 2（M2b）**：落地浏览器端 `SFNT v2` 字库光栅化、`SGPK v3` 16 色量化/RLE 压缩及 `0x70–0x77` 分块读写、蜂鸣器音效台与 `.pbtheme` v1 导入导出。
- **Phase 3（M3）**：启动 `peekbit-daemon`（C# / .NET 10）开发并打通 `127.0.0.1:17307` Local Bridge 与 Agent / PC 监控联动。
- **Phase 4（M4）**：确定服务器与对象存储方案后替换社区 `ICloudProvider` 占位实现。
