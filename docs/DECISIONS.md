# 设计决策记录 — peekbit-studio

跨仓库通用架构决策见 [`../peekbit-spec/docs/DECISIONS.md`](../peekbit-spec/docs/DECISIONS.md)。

## 本仓局部决策

- **纯 TS 协议包（`packages/peekbit-protocol`）**：COBS、CRC32C、UFW1、UFS2 解析、SFNT v2、SGPK v3 与板卡清单保持框架无关且零 DOM 依赖，确保 Vitest 无需浏览器模拟即可跑通全量契约测试。
- **云端抽象隔离（`apps/web/src/services/cloud`）**：因服务器选型将在开发中后期决定，所有固件分发与社区数据访问强制经由 `ICloudProvider` 隔离。
