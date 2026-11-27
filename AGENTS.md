# AGENTS.md — peekbit-studio

PeekBit Web 创作、烧录与分享平台。跨仓契约位于 `../peekbit-spec/`。

## 边界规则

### Always（必做）
- 面向用户的解释性内容（`README.md`、`AGENTS.md`、规格文档、代码注释及界面/报错提示）统一使用中文；代码标识符、协议字段名与 JSON 键保持英文。
- 屏幕分辨率、面板形状、Flash 分区上限与外设能力必须通过 `boardId` 从 `BoardRegistry` 读取，并由 `caps` 能力位门控。
- 所有设备通信必须经由 `IPeekBitTransport`（`LocalBridgeTransport` 或 `WebSerialTransport`）。
- 所有云端固件清单与社区接口必须经由 `ICloudProvider` 抽象层（后端服务器选型待定）。
- 协议实现变更必须通过 `../peekbit-spec/vectors/PROTOCOL_VECTORS.json` 校验。

### Ask First（改动前先确认）
- 引入大型第三方依赖（如 FFmpeg WASM、桌面 WebView 壳）或变更前端主框架选型。
- 修改 `IPeekBitTransport`、`ICloudProvider` 核心契约或 `.ufs2`/`.pbtheme` 安全校验规则。

### Never（严禁）
- 在 `apps/web/src/features/**` 中硬编码 `428`、`142`、`280`、`240`、`NV3007` 或 `225280`。
- 绕过 `.ufs2` 布局/`boardId`/`maxAppBytes` 校验，或开放社区用户上传可执行 `.ufs2` 固件。
- 复制 `peekbit-spec` 协议正文到本仓，或在本文档堆砌本应由 ESLint/Biome 检查的格式规范。

## 校验命令

- 类型检查、Lint、单测与架构守卫：`TBD`（M2 初始化 `package.json` 后接入 `pnpm check` / `vitest`）。

## 按需阅读索引（仅在触及对应领域时读取）

- 协议包开发规则 -> `packages/peekbit-protocol/AGENTS.md`
- 硬件板卡清单 -> `../peekbit-spec/contracts/HARDWARE_BOARDS.md`
- UFW1 与 UFS2 协议 -> `../peekbit-spec/contracts/UFW1_PROTOCOL.md`
- 资源包格式（`SFNT v2`、`SGPK v3`、`.pbtheme`、`.ufs2`） -> `../peekbit-spec/contracts/RESOURCE_FORMATS.md`
- 本地桥接 API -> `../peekbit-spec/contracts/LOCAL_BRIDGE_API.md`

## Gotchas（踩坑提示）

- **Web Serial 切 Boot 重枚举**：`ENTER_BOOT` 会断开应用串口，纯 Web Serial 必须引导用户二次点击选择 Bootloader 串口。
- **资源上传串口争抢**：执行 `SGPK`/`SFNT` 分块传输期间须暂停轮询，避免超时报错。
- **UFW1 帧定界**：发送请求前需清理陈旧 RX 并前置 `0x00` COBS 定界符。
