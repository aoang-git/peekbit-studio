import bar279 from './manifests/bar-279.json';
import mini169 from './manifests/mini-169.json';
import type { BoardManifest, BoardUiMeta } from './types';

const ALL_BOARDS: readonly BoardManifest[] = [
  bar279 as BoardManifest,
  mini169 as BoardManifest,
];

const BOARD_MAP = new Map<string, BoardManifest>(
  ALL_BOARDS.map((b) => [b.boardId, b]),
);

/**
 * 硬件板卡唯一注册表：所有业务模块必须通过此处读取分辨率、外形、USB 与 Flash 分区参数。
 */
export const BoardRegistry = {
  getAll(): readonly BoardManifest[] {
    return ALL_BOARDS;
  },

  getById(boardId: string): BoardManifest | undefined {
    return BOARD_MAP.get(boardId);
  },

  requireById(boardId: string): BoardManifest {
    const found = BOARD_MAP.get(boardId);
    if (!found) {
      throw new Error(`未知硬件板卡型号: ${boardId}`);
    }
    return found;
  },

  /**
   * 按应用区容量上限（appCapacity）推算最可能的板卡型号（Bootloader 恢复态提示用）
   */
  inferByAppCapacity(appCapacityBytes: number): BoardManifest | undefined {
    return ALL_BOARDS.find((b) => b.bootLayout.maxAppBytes === appCapacityBytes);
  },

  /**
   * 按屏幕尺寸推算板卡型号（GET_CAPS 握手后校验用）
   */
  inferByPanelSize(width: number, height: number): BoardManifest | undefined {
    return ALL_BOARDS.find(
      (b) => b.panel.width === width && b.panel.height === height,
    );
  },

  getUiMeta(board: BoardManifest): BoardUiMeta {
    const isWideBar = board.panel.width / board.panel.height >= 2;
    const sizeMatch = board.displayName.match(/\(([^)]+)\)/);
    const sizeLabel = sizeMatch ? sizeMatch[1] : '';
    return {
      shortName: isWideBar ? '2.79 长条屏' : '1.69 方屏',
      sizeLabel,
      specLabel: `${sizeLabel.replace('"', '')} ${board.panel.width}x${board.panel.height} USB`.trim(),
      defaultCaseColor: '#ff5b1c',
      accentColorVar: isWideBar ? 'var(--hw-bar)' : 'var(--hw-sq)',
      isWideBar,
    };
  },

  parseHexU32(hex: string): number {
    return Number.parseInt(hex, 16) >>> 0;
  },
};
