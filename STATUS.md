# STATUS.md — peekbit-studio

> 本文件保持精简（不超过 80 行）；已完成里程碑归档至 `docs/archive/`。

## 当前状态（2026-11-27）

- **所处阶段**：脚手架前准备阶段（已完成中文目录骨架、治理文档与跨仓契约引用）。
- **代码状态**：尚未初始化具体前端工程与 `package.json`；`peekbit-spec` 基线契约已就绪。

## 启动 M2 前待拍板项

1. 确定前端 UI 框架：**Vue 3** 还是 **React 19**（均配 TypeScript + Vite + Tailwind CSS）。
2. 确定初期 `ICloudProvider` 过渡方案（静态清单 + GitHub Releases 下载 `.ufs2`）。

## 后续里程碑

- **M2**：初始化 `packages/peekbit-protocol`（100% 通过 `PROTOCOL_VECTORS.json`）、双通道传输、外观工作室、字库/媒体工坊、音效台及本地 `.pbtheme`/`.nvtheme`。
- **M3**：上线在线 `.ufs2` 烧录器与经由 Local Bridge 的后台配置页。
- **M4**：待服务器方案确定后接入社区后端与对象存储。
