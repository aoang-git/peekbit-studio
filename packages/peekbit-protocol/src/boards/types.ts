/**
 * 硬件板卡清单类型定义（与 peekbit-spec/schemas/board-manifest.schema.json 对齐）
 */
export type PanelShape = 'rect' | 'rounded-rect';

export type SupportedAppId = 'clock-agent-frames' | 'clock-agent-proc' | 'hw-monitor';

export interface BoardManifest {
  schemaVersion: number;
  boardId: string;
  displayName: string;
  mcu: string;
  usb: {
    vidHex: string;
    pidAppHex: string;
    pidBootHex: string;
  };
  panel: {
    controller: string;
    width: number;
    height: number;
    shape: PanelShape;
    colorFormat: string;
    windowOffsetX: number;
    windowOffsetY: number;
  };
  bootLayout: {
    version: number;
    appBaseHex: string;
    maxAppBytes: number;
    declaredImageLimitAllowZero: boolean;
    persistenceStartHex: string;
    persistenceEndHex: string;
  };
  peripherals: {
    pwmBacklight: boolean;
    passiveBuzzer: boolean;
    rgbLeds: number;
    tearingEffectPin: boolean;
  };
  supportedApps: SupportedAppId[];
}

export interface BoardUiMeta {
  shortName: string;
  sizeLabel: string;
  specLabel: string;
  defaultCaseColor: string;
  accentColorVar: string;
  isWideBar: boolean;
}
