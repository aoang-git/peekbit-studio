# peekbit-studio

面向 PeekBit 全系列硬件（`bar-279`、`mini-169` 等）的 Web 端创作、在线固件烧录、像素级 UI 配置、自定义资源工坊与主题素材分享社区。

## 双通道设备接入

1. **本地桥接模式（优先）**：通过 `127.0.0.1:17307` 连接本机 `peekbit-daemon`，无需抢占 COM 口，也不打断后台 Agent 监测。
2. **Web Serial 直连兜底**：未安装后台服务时（包括 macOS / Linux / 纯时钟用户），自动降级使用 Chrome / Edge 原生 Web Serial API 直连设备。

## 目录概览

- `packages/peekbit-protocol/` — 纯 TypeScript 协议栈、二进制编解码、双通道传输层与多板卡注册表
- `apps/web/` — Web Studio 前端应用（`services/cloud`、`services/daemon`、`features/*`）
- `scripts/` — 架构守卫与契约校验脚本
- `docs/` — 特性切片规格（`specs/`）、架构决策（`DECISIONS.md`）与历史归档（`archive/`）

> 跨仓库协议与黄金测试向量位于 [`../peekbit-spec/`](../peekbit-spec/README.md)。
