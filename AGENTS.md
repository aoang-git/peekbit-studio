# AGENTS.md — peekbit-studio

PeekBit 浅色极简风 Web 创作、烧录与分享平台。跨仓契约位于 `../peekbit-spec/`，设计规范见 `docs/DESIGN_SYSTEM.md`。

**本项目暂未正式发布，无老用户，效率/功能易用性的考虑优先于兼容性，注意到的细节可以在任何时候提出修改建议，不需要因为历史包袱而选择补丁方式实现——这个要求只要存在则有效**

## 边界规则

### Always（必做）

- 面向用户的解释性内容（`README.md`、`AGENTS.md`、规格文档、代码注释及界面/报错提示）统一使用中文；代码标识符、协议字段名与 JSON 键保持英文。
- 屏幕分辨率、面板形状、USB VID/PID、Flash 分区上限与外设能力必须通过 `boardId` 从 `BoardRegistry` 读取，并由 `caps` 能力位门控。
- 所有设备通信必须经由 `IPeekBitTransport`（`LocalBridgeTransport` 或 `WebSerialTransport`），保证脱离 Daemon 亦可独立运行。
- 所有云端固件清单与社区接口必须经由 `ICloudProvider` 抽象层，保持纯静态前端构建（适配 2C2G 服务器托管）。
- UI 实现严格遵守 `docs/DESIGN_SYSTEM.md` 令牌与浅色极简风规范；协议实现必须通过 `../peekbit-spec/vectors/PROTOCOL_VECTORS.json` 校验。

### Ask First（改动前先确认）

- 引入大型第三方依赖（如 FFmpeg WASM、服务端 SSR 框架）或变更 `React 19 + Tailwind v4 + shadcn/ui` 主栈。
- 修改 `IPeekBitTransport`、`ICloudProvider` 核心契约或 `.ufs2`/`.pbtheme` 安全校验规则。

### Never（严禁）

- 在 `apps/web/src/features/**` 中硬编码 `428`、`142`、`280`、`240`、`NV3007`、`ST7789` 或 `225280`、`122880`。
- 绕过 `.ufs2` 签名/格式校验、开放社区上传 `.ufs2` 固件，或支持旧 `.nvtheme`/明文 `.ufw`。
- 复制 `peekbit-spec` 协议正文到本仓，或在本文档堆砌本应由 ESLint/Biome 检查的格式规范。

## 校验命令

- 类型检查、单测、架构守卫与静态构建：`npm run check`（在 `peekbit-studio/` 目录下执行，依次运行 `arch-guard`、`spec-sync-check`、`typecheck`、`vitest run` 与 `vite build`）。

## 按需阅读索引（仅在触及对应领域时读取）

- UI 设计规范 -> `docs/DESIGN_SYSTEM.md`
- 协议包开发规则 -> `packages/peekbit-protocol/AGENTS.md`
- 硬件板卡清单 -> `../peekbit-spec/contracts/HARDWARE_BOARDS.md`
- UFW1 与 UFS2 协议 -> `../peekbit-spec/contracts/UFW1_PROTOCOL.md`
- 资源包格式（`SFNT v2`、`SGPK v3`、`.pbtheme`、`.ufs2`） -> `../peekbit-spec/contracts/RESOURCE_FORMATS.md`
- 本地桥接 API -> `../peekbit-spec/contracts/LOCAL_BRIDGE_API.md`

## Gotchas（踩坑提示）

- **Web Serial 切 Boot 重枚举**：`ENTER_BOOT` 会断开应用串口，纯 Web Serial 必须引导用户二次点击选择 Bootloader 串口；Bootloader 态按 `HELLO/UFS2_INFO` 提示型号但放行自由选包救砖。
- **资源上传串口争抢**：执行 `SGPK`/`SFNT` 分块传输期间须暂停轮询，避免超时报错。
- **UFW1 帧定界**：发送请求前需清理陈旧 RX 并前置 `0x00` COBS 定界符。
