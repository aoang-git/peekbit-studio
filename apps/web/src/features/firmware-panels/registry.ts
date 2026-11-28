import type { ComponentType } from 'react';
import {
  FIRMWARE_ID_AGENT_TICK,
  FirmwareRegistry,
  type FirmwarePanelBinding,
} from '@peekbit/protocol';
import {
  AgentTickConfigPanel,
  type FirmwareConfigPanelProps,
} from './AgentTickConfigPanel';

export interface RegisteredFirmwarePanel {
  binding: FirmwarePanelBinding;
  ConfigPanel: ComponentType<FirmwareConfigPanelProps>;
}

const PANEL_COMPONENTS: Record<string, ComponentType<FirmwareConfigPanelProps>> = {
  [FIRMWARE_ID_AGENT_TICK]: AgentTickConfigPanel,
};

/**
 * 固件 ↔ 配置面板注册表：
 * 按固件 ID 绑定专属配置面板；后续新增固件（如 hw-monitor）在此注册新面板组件即可零侵入扩展。
 */
export const FirmwarePanelRegistry = {
  resolve(firmwareId?: string, boardId?: string): RegisteredFirmwarePanel | null {
    const binding =
      (firmwareId ? FirmwareRegistry.getById(firmwareId) : undefined) ??
      (boardId ? FirmwareRegistry.resolveForBoard(boardId) : undefined);

    if (!binding) return null;
    const ConfigPanel = PANEL_COMPONENTS[binding.panelId];
    if (!ConfigPanel) return null;
    return { binding, ConfigPanel };
  },
};
