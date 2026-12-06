import type { CSSProperties } from 'react';
import {
  BUILTIN_TAGS_FACTORY,
  BoardRegistry,
  type BoardManifest,
} from '@peekbit/protocol';
import { PixelSprite } from './PixelSprite';
import {
  isDarkHex,
  type AppearanceConfig,
  type ClockElementColor,
  type PreviewScreenMode,
  type SpriteName,
} from '@/types/workbench';

export interface ScreenPreviewProps {
  board: BoardManifest;
  timeText: string;
  config?: AppearanceConfig;
  modeOverride?: PreviewScreenMode;
  override?: {
    av?: 'face' | SpriteName | 'none';
    tb?: string;
    fa?: string;
    sf?: string;
    cardEnabled?: boolean;
  };
  /** 当选中自定义 SFNT v2 字库槽时，直接用 10 张 1bpp 点阵图叠加颜色/渐变做 1:1 渲染 */
  customGlyphUrls?: string[];
  /** 当预览自定义 SGPK v3 媒体槽时，直接显示量化后的 125×91 图片/GIF 帧 */
  customFaceUrl?: string;
  applyBrightness?: boolean;
  animTriggerKey?: number;
}

const ANIM_ID_TO_CSS = ['none', 'slide', 'slide', 'fade', 'flip'] as const;

function resolveElementGradient(
  entry: ClockElementColor | undefined,
  defaultHex: string,
  cardEnabled: boolean,
  cardBgHex: string,
): string {
  if (!entry || entry.mode === 0) {
    const c =
      cardEnabled && !isDarkHex(cardBgHex) && !isDarkHex(defaultHex)
        ? '#111111'
        : defaultHex;
    return `linear-gradient(${c}, ${c})`;
  }
  if (entry.mode === 1) {
    return `linear-gradient(${entry.topHex}, ${entry.topHex})`;
  }
  return `linear-gradient(180deg, ${entry.topHex}, ${entry.bottomHex})`;
}

/**
 * 1:1 固件屏幕仿真预览组件（严格按固件实际像素比例定位）：
 * - 主时钟页 (home)：6 位 52×82 等大数字 HH:MM:SS + 底部居中标签栏（占底 29.6%）
 * - 带表情页 (face)：左侧 x=2.8%, y=6.3%, w=29.2%, h=64.1% 表情区 + 右侧 x=37.8% 同字号 HH:MM + 底部居中标签栏
 * - Agent 页 (agent)：左侧表情区 + 右侧 x=37.8% 同字号 HH:MM + 底栏左状态字/提示条（对齐表情中心）+ 右来源/计时胶囊（对齐 x=37.8%）
 */
export function ScreenPreview({
  board,
  timeText,
  config,
  modeOverride,
  override,
  customGlyphUrls,
  customFaceUrl,
  applyBrightness = false,
  animTriggerKey = 0,
}: ScreenPreviewProps) {
  const uiMeta = BoardRegistry.getUiMeta(board);
  const isBar = uiMeta.isWideBar;
  const mode: PreviewScreenMode = modeOverride ?? config?.previewScreen ?? 'home';
  const t = timeText.padEnd(6, '0');

  const cardEnabled = override?.cardEnabled ?? config?.cardEnabled ?? false;
  const cardBgHex = override?.tb ?? config?.cardBgHex ?? '#ffffff';
  const defaultColorHex = config?.defaultColorHex ?? '#ffffff';
  const fontFamily = override?.sf ?? config?.fontA ?? "'Chakra Petch'";
  const animCss = ANIM_ID_TO_CSS[config?.animation ?? 1] ?? 'none';

  const brightnessVal = config
    ? config.nightPreview
      ? config.nightBrightness
      : config.defaultBrightness
    : 100;
  const filter = applyBrightness
    ? `brightness(${(0.2 + (0.8 * brightnessVal) / 100).toFixed(2)})`
    : undefined;

  const style: CSSProperties = {
    aspectRatio: `${board.panel.width} / ${board.panel.height}`,
    filter,
    ['--tb' as string]: cardBgHex,
    ['--sf' as string]: fontFamily,
    ['--face' as string]: config?.faceFgHex ?? '#e7e7e8',
    ['--eye' as string]: config?.faceEyeHex ?? '#121212',
    ['--ad' as string]: '360ms',
  };

  // 时钟元素索引：0=H1, 1=H2, 2=冒号1, 3=M1, 4=M2, 5=冒号2, 6=S1, 7=S2
  const elementGrad = (elIndex: number): string => {
    if (override?.fa) return override.fa;
    return resolveElementGradient(
      config?.clockColors[elIndex],
      defaultColorHex,
      cardEnabled,
      cardBgHex,
    );
  };

  // 与固件 52×82 同比例的统一大数字字号（三种模式字号严格一致）
  const digitFontSize = cardEnabled ? '16.5cqw' : '19.8cqw';

  const renderDigit = (charIdx: number, elIndex: number) => {
    const ch = t[charIdx];
    const digitNum = Number.parseInt(ch, 10);
    const glyphUrl =
      customGlyphUrls && !Number.isNaN(digitNum)
        ? customGlyphUrls[digitNum]
        : undefined;

    if (glyphUrl) {
      return (
        <span
          key={`${charIdx}-${animTriggerKey}-${ch}`}
          style={{
            display: 'block',
            width: cardEnabled ? '84%' : '96%',
            height: cardEnabled ? '84%' : '96%',
            backgroundImage: elementGrad(elIndex),
            WebkitMaskImage: `url(${glyphUrl})`,
            maskImage: `url(${glyphUrl})`,
            WebkitMaskSize: 'contain',
            maskSize: 'contain',
            WebkitMaskRepeat: 'no-repeat',
            maskRepeat: 'no-repeat',
            WebkitMaskPosition: 'center',
            maskPosition: 'center',
            imageRendering: 'pixelated',
          }}
        />
      );
    }

    return (
      <b
        key={`${charIdx}-${animTriggerKey}-${ch}`}
        className={`dg${animTriggerKey > 0 ? ' chg' : ''}`}
        style={{
          fontSize: digitFontSize,
          lineHeight: 0.92,
          backgroundImage: elementGrad(elIndex),
        }}
      >
        {ch}
      </b>
    );
  };

  const renderDigitSlot = (charIdx: number, elIndex: number) => {
    if (cardEnabled) {
      return (
        <span
          key={charIdx}
          className="tile"
          style={{
            width: '12.4cqw',
            height: '18.2cqw',
            flex: 'none',
            borderRadius: '1.4cqw',
          }}
        >
          {renderDigit(charIdx, elIndex)}
        </span>
      );
    }
    return (
      <span
        key={charIdx}
        style={{
          width: '12.4cqw',
          height: '18.2cqw',
          display: 'grid',
          placeItems: 'center',
          flex: 'none',
        }}
      >
        {renderDigit(charIdx, elIndex)}
      </span>
    );
  };

  const renderColon = (elIndex: number) => {
    const entry = config?.clockColors[elIndex];
    const topColor = entry && entry.mode !== 0 ? entry.topHex : defaultColorHex;
    const bottomColor = entry && entry.mode === 2 ? entry.bottomHex : topColor;
    return (
      <span
        style={{
          width: '3.6cqw',
          height: '18.2cqw',
          display: 'inline-flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '3.8cqw',
          flex: 'none',
        }}
      >
        <i
          style={{
            width: '2.1cqw',
            height: '2.1cqw',
            borderRadius: '50%',
            background: topColor,
            display: 'block',
          }}
        />
        <i
          style={{
            width: '2.1cqw',
            height: '2.1cqw',
            borderRadius: '50%',
            background: bottomColor,
            display: 'block',
          }}
        />
      </span>
    );
  };

  const renderFaceBox = () => {
    const av = override?.av ?? 'face';
    const badgeVisible = config?.badgeVisible ?? true;
    const badgeColor = config?.faceBadgeHex ?? '#ff5b1c';
    const badgePos = config?.badgePos ?? 0; // 0右上 1右下 2左上 3左下
    const badgeStyle: CSSProperties = {
      position: 'absolute',
      width: '18%',
      height: '24%',
      borderRadius: '50%',
      background: badgeColor,
      top: badgePos === 0 || badgePos === 2 ? '6%' : undefined,
      bottom: badgePos === 1 || badgePos === 3 ? '6%' : undefined,
      right: badgePos === 0 || badgePos === 1 ? '8%' : undefined,
      left: badgePos === 2 || badgePos === 3 ? '8%' : undefined,
      boxShadow: '0 0 0 1px rgba(0,0,0,0.45)',
    };

    return (
      <div
        style={{
          position: 'absolute',
          left: '2.8%',
          top: '6.3%',
          width: '29.2%',
          height: '64.1%',
          display: 'grid',
          placeItems: 'center',
        }}
      >
        {customFaceUrl ? (
          <img
            src={customFaceUrl}
            alt="自定义表情"
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              imageRendering: 'pixelated',
              display: 'block',
            }}
          />
        ) : av === 'face' ? (
          <div className="face" style={{ height: '86%', width: 'auto' }} />
        ) : av !== 'none' ? (
          <div className="spr" style={{ height: '86%', width: 'auto' }}>
            <PixelSprite name={av} />
          </div>
        ) : null}
        {!customFaceUrl && badgeVisible && av === 'face' && <i style={badgeStyle} />}
      </div>
    );
  };

  const renderFooterTags = () => {
    const enabledIds = config?.homeTags ?? [1, 2, 3];
    const tags = enabledIds
      .map((id) => {
        const custom = config?.tagColors.find((x) => x.id === id);
        if (custom) return custom;
        const persist = config?.persistTags?.find((x) => x.tagId === id);
        if (persist) {
          return {
            id: persist.tagId,
            sample: persist.text.trim() || `TAG${persist.slotIndex + 1}`,
            bgHex: persist.bgHex,
            fgHex: persist.fgHex,
          };
        }
        const f = BUILTIN_TAGS_FACTORY.find((x) => x.id === id);
        return f
          ? { id: f.id, sample: f.sample, bgHex: f.bgHex, fgHex: f.fgHex }
          : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .slice(0, 5);

    return (
      <div
        style={{
          position: 'absolute',
          left: '2%',
          right: '2%',
          bottom: 0,
          height: '29.6%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '1.6cqw',
        }}
      >
        {tags.map((tag) => (
          <i
            key={tag.id}
            className="pl"
            style={{
              fontSize: '3.1cqw',
              padding: '0.65cqw 2.2cqw',
              ['--pc' as string]: tag.bgHex,
              ['--pt' as string]: tag.fgHex,
            }}
          >
            {tag.sample}
          </i>
        ))}
      </div>
    );
  };

  const agent = config?.agentStyle ?? {
    statusTitle: '工作中',
    sourceLabel: 'Codex',
    dotHex: '#58b4ff',
    chipBgHex: '#21252b',
    chipFgHex: '#ffffff',
    barHex: '#45b7ff',
    textTopHex: '#ffffff',
    textBottomHex: '#86d2ff',
  };

  const cls = [
    'scr',
    isBar ? 'bar' : 'sq',
    cardEnabled ? '' : 'notile',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={cls} data-anim={animCss} style={style}>
      <div className="scr-in" style={isBar ? { padding: 0, display: 'block' } : undefined}>
        {isBar ? (
          mode === 'home' ? (
            /* 1. 主时钟页：HH:MM:SS 居中 + 底部 29.6% 标签栏 */
            <>
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: '6.3%',
                  height: '62%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.8cqw',
                }}
              >
                {renderDigitSlot(0, 0)}
                {renderDigitSlot(1, 1)}
                {renderColon(2)}
                {renderDigitSlot(2, 3)}
                {renderDigitSlot(3, 4)}
                {renderColon(5)}
                {renderDigitSlot(4, 6)}
                {renderDigitSlot(5, 7)}
              </div>
              {renderFooterTags()}
            </>
          ) : mode === 'face' ? (
            /* 2. 带表情时钟页：左侧 125×91 表情 + 右侧 x=37.8% 同字号 HH:MM + 底部居中标签栏 */
            <>
              {renderFaceBox()}
              <div
                style={{
                  position: 'absolute',
                  left: '37.8%',
                  right: '3%',
                  top: '6.3%',
                  height: '62%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-start',
                  gap: '1.1cqw',
                }}
              >
                {renderDigitSlot(0, 0)}
                {renderDigitSlot(1, 1)}
                {renderColon(2)}
                {renderDigitSlot(2, 3)}
                {renderDigitSlot(3, 4)}
              </div>
              {renderFooterTags()}
            </>
          ) : (
            /* 3. Agent 状态页：左侧表情 + 右侧 x=37.8% 同字号 HH:MM + 底部 29.6% 左状态主字/提示条 + 右来源/计时胶囊 */
            <>
              {renderFaceBox()}
              <div
                style={{
                  position: 'absolute',
                  left: '37.8%',
                  right: '3%',
                  top: '6.3%',
                  height: '62%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-start',
                  gap: '1.1cqw',
                }}
              >
                {renderDigitSlot(0, 0)}
                {renderDigitSlot(1, 1)}
                {renderColon(2)}
                {renderDigitSlot(2, 3)}
                {renderDigitSlot(3, 4)}
              </div>

              {/* 底栏左侧：状态主字（上下渐变）+ 提示条，中心对齐上方表情区 */}
              <div
                style={{
                  position: 'absolute',
                  left: '2.8%',
                  width: '29.2%',
                  bottom: 0,
                  height: '29.6%',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '1.1cqw',
                }}
              >
                <span
                  style={{
                    fontFamily: 'var(--font-zh)',
                    fontWeight: 800,
                    fontSize: '4.4cqw',
                    lineHeight: 1,
                    backgroundImage: `linear-gradient(180deg, ${agent.textTopHex}, ${agent.textBottomHex})`,
                    WebkitBackgroundClip: 'text',
                    backgroundClip: 'text',
                    color: 'transparent',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {agent.statusTitle}
                </span>
                <span
                  style={{
                    width: '66%',
                    height: '0.9cqw',
                    borderRadius: '2cqw',
                    background: agent.barHex,
                  }}
                />
              </div>

              {/* 底栏右侧：自定义胶囊（1..3 颗，普通模式对齐 x=162 / 37.8%，卡片模式对齐 x=153 / 35.7%） */}
              <div
                style={{
                  position: 'absolute',
                  left: cardEnabled ? '35.7%' : '37.8%',
                  right: '2.5%',
                  bottom: 0,
                  height: '29.6%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-start',
                  gap: '1.8cqw',
                  overflow: 'hidden',
                }}
              >
                {agent.customChips && agent.customChips.length > 0 ? (
                  agent.customChips.slice(0, 3).map((chip, idx) => (
                    <i
                      key={idx}
                      className="pl"
                      style={{
                        fontSize: '3.1cqw',
                        padding: '0.65cqw 2.1cqw',
                        ['--pc' as string]: chip.bgHex,
                        ['--pt' as string]: chip.fgHex,
                      }}
                    >
                      {chip.iconKind === 1 && <s style={{ background: chip.accentHex }} />}
                      {chip.iconKind === 2 && (
                        <span style={{ color: chip.accentHex, marginRight: '0.4cqw' }}>◷</span>
                      )}
                      {chip.text || '…'}
                    </i>
                  ))
                ) : (
                  <>
                    <i
                      className="pl"
                      style={{
                        fontSize: '3.1cqw',
                        padding: '0.65cqw 2.1cqw',
                        ['--pc' as string]: agent.chipBgHex,
                        ['--pt' as string]: agent.chipFgHex,
                      }}
                    >
                      <s style={{ background: agent.dotHex }} />
                      {agent.sourceLabel || '未知来源'}
                    </i>
                    <i
                      className="pl"
                      style={{
                        fontSize: '3.1cqw',
                        padding: '0.65cqw 2.1cqw',
                        ['--pc' as string]: agent.chipBgHex,
                        ['--pt' as string]: agent.chipFgHex,
                      }}
                    >
                      ◷ 15 s
                    </i>
                  </>
                )}
              </div>
            </>
          )
        ) : (
          /* 方屏兼容渲染 */
          <>
            <div className="top">
              <div className="face" />
              <div className="pills col">
                <i className="pl" style={{ ['--pc' as string]: '#e73831' }}>
                  {`${new Date().getMonth() + 1}/${new Date().getDate()}`}
                </i>
                <i className="pl" style={{ ['--pc' as string]: '#18aa5a' }}>
                  {`周${'日一二三四五六'[new Date().getDay()]}`}
                </i>
              </div>
            </div>
            <div className="grid4">
              <span className="tile">{renderDigit(0, 0)}</span>
              <span className="tile">{renderDigit(1, 1)}</span>
              <span className="tile">{renderDigit(2, 3)}</span>
              <span className="tile">{renderDigit(3, 4)}</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
