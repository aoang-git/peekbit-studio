# STATUS.md — peekbit-studio

> 本文件保持精简（不超过 80 行）；已完成里程碑归档至 `docs/archive/`。

## 当前状态（2026-11-28）

- **所处阶段**：UI 设计规范定稿与原型评审前（已完成技术栈拍板、浅色极简工作台设计规范编写及固件 Agent Group v2 对齐）。
- **已冻结选型**：`React 19 + TypeScript + Vite`（纯静态 SPA，零 SSR）+ `Tailwind CSS v4 + shadcn/ui (Radix UI) + Lucide Icons`，优先浅色极简风（Light-Minimalist）；协议与主题对齐固件 `features=0x00003FFF`、`Domain 0 schema 13` 与纯语义 `.pbtheme` v1。

## 启动 M2 前待完成项

1. 交付高保真可交互视觉原型（外观工作台 + 固件烧录/救砖流）并由用户评审通过视觉风格。
2. 确定初期 `ICloudProvider` 静态 `.ufs2` 清单与对象存储分发地址（兼顾国内/海外 2C2G 服务器访问稳定性）。

## 后续里程碑

- **M2a**：初始化 Vite + `packages/peekbit-protocol`（100% 通过 `PROTOCOL_VECTORS.json` 与 `arch-guard`）、双通道传输与在线/本地 `.ufs2` 烧录及救砖闭环。
- **M2b**：落地外观工作室、字库/媒体工坊、蜂鸣音效台与 `.pbtheme` 导入导出。
- **M3**：接入经由 Local Bridge 的「联动」配置页（`Agent_Status_Runtime` + 外部 PC 监控图文向导）。
- **M4**：待服务器与对象存储方案就绪后接入社区后端 `ICloudProvider`。
