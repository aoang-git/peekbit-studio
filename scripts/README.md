# 守卫脚本目录

计划在初始化 `package.json` 后接入 CI 的自动化检查脚本：
- `arch-guard`：扫描 `apps/web/src/features/`，若出现硬编码板卡尺寸（`428`、`142`、`280`、`240`）、芯片名（`NV3007`、`ST7789`）或 Flash 上限（`225280`、`122880`）则直接报错拦截。
- `spec-sync-check`：校验本地板卡清单是否符合 `../peekbit-spec/schemas/board-manifest.schema.json`。
