import type { ReactNode } from 'react';
import { BoardRegistry, type BoardManifest } from '@peekbit/protocol';

export function DeviceCase({
  board,
  caseColor = '#ff5b1c',
  children,
}: {
  board: BoardManifest;
  caseColor?: string;
  children: ReactNode;
}) {
  const { isWideBar } = BoardRegistry.getUiMeta(board);
  return (
    <div
      className={`dev ${isWideBar ? 'dev-bar' : 'dev-sq'}`}
      style={{ ['--case' as string]: caseColor }}
    >
      <div className="win">{children}</div>
    </div>
  );
}
