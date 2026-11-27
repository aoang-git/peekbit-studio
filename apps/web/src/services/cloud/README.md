# 云端服务抽象层（`ICloudProvider`）

固件在线分发与社区分享的服务器选型将在开发中后期确定。

- 本目录统一定义 `ICloudProvider` 接口，使业务模块（`flasher`、`community`）与具体后端部署解耦。
- 开发初期使用静态清单 / 本地 Mock 适配器（固件下载可先对接 GitHub Releases）跑通全流程。
- 中后期服务器上线时，只需替换此处的 Provider 实现，无需改动业务界面。
