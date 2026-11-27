# 设计决策记录 — peekbit-studio

跨仓库通用架构决策见 [`../peekbit-spec/docs/DECISIONS.md`](../peekbit-spec/docs/DECISIONS.md)。

## 本仓局部决策

- **React 19 + TypeScript + Vite 纯静态构建**：不引入 Next.js/SSR 运行时，构建产物为纯粹的静态资源包，可直接由 2C2G 服务器上的 Nginx/Caddy 或 CDN 高并发低内存托管。
- **UI 组件层选型（Tailwind CSS v4 + shadcn/ui + Lucide Icons）**：采用 Headless 原语（Radix UI）+ 仓库内可定制样式令牌，避免 Ant Design / Element 等重后台风组件库对硬件工作台美学的干扰，优先交付浅色极简风（Light-Minimalist）。
- **纯 TS 协议包（`packages/peekbit-protocol`）**：COBS、CRC32C、UFW1、UFS2 解析、SFNT v2、SGPK v3 与板卡清单保持框架无关且零 DOM 依赖，确保 Vitest 无需浏览器模拟即可跑通全量契约测试。
- **云端抽象隔离（`apps/web/src/services/cloud`）**：因服务器部署地域与对象存储方案将在开发中后期确定，所有固件分发与社区数据访问强制经由 `ICloudProvider` 隔离。
