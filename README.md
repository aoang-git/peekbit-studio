# peekbit-studio

面向 PeekBit 全系列硬件（`bar-279`、`mini-169` 等）的**浅色极简风** Web 端创作、在线 `.ufs2` 固件烧录与救砖、像素级 UI 配置、自定义资源工坊与主题素材分享平台。

## 技术栈与部署形态

- **前端栈**：`React 19 + TypeScript + Vite`（纯静态 SPA，零服务端 SSR，适配 2C2G 服务器 Nginx/Caddy 轻量托管）+ `Tailwind CSS v4 + shadcn/ui (Radix UI) + Lucide Icons`。
- **双通道独立接入**：
  1. **本地桥接模式（优先）**：通过 `127.0.0.1:17307` 连接本机 `peekbit-daemon`，共享串口且不断开 Agent/性能监控。
  2. **Web Serial 直连独立运行**：未安装后台服务时（包括 macOS / Linux / 纯手动配置用户），自动使用 Chrome / Edge 原生 Web Serial API 直连设备，独立完成全量外观配置、工坊制作与 `.ufs2` 烧录救砖。

## 目录概览

- `packages/peekbit-protocol/` — 纯 TypeScript 协议栈、二进制编解码、双通道传输层与多板卡注册表
- `apps/web/` — Web Studio 前端应用（`services/cloud`、`services/daemon`、`features/*`）
- `scripts/` — 架构守卫与契约校验脚本
- `docs/` — 浅色极简设计规范（`DESIGN_SYSTEM.md`）、特性切片规格（`specs/`）、架构决策（`DECISIONS.md`）与归档（`archive/`）

> 跨仓库协议与黄金测试向量位于 [`../peekbit-spec/`](../peekbit-spec/README.md)。
