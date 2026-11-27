# AGENTS.md — packages/peekbit-protocol

协议与二进制编解码包的局部开发约束。

## 规则

- 所有解释性代码注释与错误提示使用中文；代码标识符与协议字段保持英文。
- 保持纯 TypeScript 实现，**严禁依赖 DOM、Canvas 或 Node 专属 API**（仅 `src/transport/webserial.ts` 隔离封装 Web Serial 类型）。
- 必须使用显式小端 `DataView` / `Uint8Array` 读写多字节整数，不依赖宿主大小端。
- 每个编解码模块必须配备消费 `../../../peekbit-spec/vectors/PROTOCOL_VECTORS.json` 的单元测试。
- 硬件尺寸与 Flash 分区边界仅允许定义在 `src/boards/`，且须通过 `../../../peekbit-spec/schemas/board-manifest.schema.json` 校验。
