import type { CSSProperties } from 'react';
import { BoardRegistry, type BoardManifest } from '@peekbit/protocol';
import { PixelSprite } from './PixelSprite';
import {
  fontColorToCss,
  type AppearanceConfig,
  type ClockLayout,
  type SpriteName,
} from '@/types/workbench';

export interface ScreenPreviewProps {
  board: BoardManifest;
  timeText: string;
  config?: AppearanceConfig;
  override?: {
    lay?: ClockLayout;
    av?: 'face' | SpriteName | 'none';
    tb?: string;
    fa?: string;
    fb?: string;
    sf?: string;
    sfb?: string;
    notile?: boolean;
    inv?: boolean;
    blink?: boolean;
  };
  applyBrightness?: boolean;
  animTriggerKey?: number;
}

export function ScreenPreview({
  board,
  timeText,
  config,
  override,
  applyBrightness = false,
  animTriggerKey = 0,
}: ScreenPreviewProps) {
  const uiMeta = BoardRegistry.getUiMeta(board);
  const isBar = uiMeta.isWideBar;
  const rawLay: ClockLayout = override?.lay ?? config?.lay ?? 'tiles';
  const lay: ClockLayout = !isBar && rawLay === 'tiles6' ? 'tiles' : rawLay;

  const t = timeText.padEnd(6, '0');
  const avChoice =
    override?.av ??
    (config ? (config.av === 'slot' ? 'mushroom' : config.av) : 'face');

  const fa =
    override?.fa ??
    (config
      ? fontColorToCss(config.fa)
      : lay === 'big' || lay === 'agent'
        ? 'linear-gradient(#fff,#fff)'
        : 'linear-gradient(#111,#111)');

  const fb = override?.fb ?? (config ? fontColorToCss(config.fb) : undefined);
  const tb = override?.tb ?? config?.tb ?? '#f3f3f1';
  const notile = override?.notile ?? (config ? !config.tile : false);
  const inv = override?.inv ?? config?.inv ?? false;
  const blink = override?.blink ?? config?.blink ?? true;
  const anim = config?.anim ?? 'flip';

  const brightnessVal = config ? (config.night ? config.nbri : config.bri) : 85;
  const filter = applyBrightness
    ? `brightness(${(0.25 + (0.75 * brightnessVal) / 100).toFixed(2)})`
    : undefined;

  const style: CSSProperties = {
    aspectRatio: `${board.panel.width} / ${board.panel.height}`,
    filter,
    ['--fa' as string]: fa,
    ['--fb' as string]: fb ?? fa,
    ['--tb' as string]: tb,
    ['--sf' as string]: override?.sf ?? config?.fontA ?? "'Chakra Petch'",
    ['--sfb' as string]: override?.sfb ?? config?.fontB ?? "'Rajdhani'",
    ['--face' as string]: config?.face ?? '#e7e7e8',
    ['--eye' as string]: config?.eye ?? '#121212',
    ['--ad' as string]: `${config?.dur ?? 450}ms`,
  };

  const renderDigit = (idx: number) => (
    <b
      key={`${idx}-${animTriggerKey}-${t[idx]}`}
      className={`dg${idx > 3 ? ' sec' : ''}${animTriggerKey > 0 ? ' chg' : ''}`}
    >
      {t[idx]}
    </b>
  );

  const renderTiles = (indices: number[]) =>
    indices.map((i) => (
      <span key={i} className="tile">
        {renderDigit(i)}
      </span>
    ));

  const renderAvatar = () => {
    if (avChoice === 'none') return null;
    if (avChoice === 'face') return <div className="face" />;
    return (
      <div className="spr">
        <PixelSprite name={avChoice} />
      </div>
    );
  };

  const renderPills = (keys: Array<'date' | 'week' | 'lunar' | 'abc'>) => {
    const pills = config?.pills;
    const defaults = {
      date: { text: '11/28', c: '#e8582b', tc: '#ffffff', on: true },
      week: { text: '周六', c: '#3a9a55', tc: '#ffffff', on: true },
      lunar: { text: '农历十月', c: '#3b8fe6', tc: '#ffffff', on: true },
      abc: { text: 'ABC', c: '#3bb54a', tc: '#ffffff', on: false },
    };

    return keys
      .map((k) => pills?.[k] ?? defaults[k])
      .filter((p) => p.on)
      .map((p, idx) => (
        <i
          key={idx}
          className="pl"
          style={{
            ['--pc' as string]: p.c,
            ['--pt' as string]: p.tc,
          }}
        >
          {p.text}
        </i>
      ));
  };

  const agentPills = (
    <>
      <i className="pl" style={{ ['--pc' as string]: '#1e2833', ['--pt' as string]: '#d5e4f2' }}>
        <s />
        Codex
      </i>
      <i className="pl" style={{ ['--pc' as string]: '#1e2833', ['--pt' as string]: '#d5e4f2' }}>
        ◷ 15 s
      </i>
    </>
  );

  const cls = [
    'scr',
    isBar ? 'bar' : 'sq',
    `l-${lay}`,
    inv ? 'inv' : '',
    blink ? 'blink' : '',
    notile ? 'notile' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={cls} data-anim={anim} style={style}>
      <div className="scr-in">
        {isBar ? (
          lay === 'tiles' ? (
            <>
              {avChoice !== 'none' && <div className="av">{renderAvatar()}</div>}
              <div className="main">
                <div className="digits">{renderTiles([0, 1, 2, 3])}</div>
                <div className="pills">{renderPills(['date', 'week', 'lunar', 'abc'])}</div>
              </div>
            </>
          ) : lay === 'tiles6' ? (
            <div className="main">
              <div className="digits">{renderTiles([0, 1, 2, 3, 4, 5])}</div>
              <div className="pills">{renderPills(['date', 'week', 'lunar', 'abc'])}</div>
            </div>
          ) : lay === 'big' ? (
            <div className="main">
              <div className="big">
                {renderDigit(0)}
                {renderDigit(1)}
                <i className="cl">:</i>
                {renderDigit(2)}
                {renderDigit(3)}
                <i className="cl">:</i>
                {renderDigit(4)}
                {renderDigit(5)}
              </div>
              <div className="pills">{renderPills(['date', 'week', 'lunar'])}</div>
            </div>
          ) : (
            <>
              <div className="av">
                {renderAvatar() ?? <div className="face" />}
                <div className="st">工作中</div>
              </div>
              <div className="main">
                <div className="big">
                  {renderDigit(0)}
                  {renderDigit(1)}
                  <i className="cl">:</i>
                  {renderDigit(2)}
                  {renderDigit(3)}
                </div>
                <div className="pills">{agentPills}</div>
              </div>
            </>
          )
        ) : lay === 'big' ? (
          <>
            <div className="pills">{renderPills(['date', 'week'])}</div>
            <div className="big2">
              <div>
                {renderDigit(0)}
                {renderDigit(1)}
              </div>
              <div>
                {renderDigit(2)}
                {renderDigit(3)}
              </div>
            </div>
            <div className="pills">{renderPills(['lunar'])}</div>
          </>
        ) : lay === 'agent' ? (
          <>
            {renderAvatar() ?? <div className="face" />}
            <div className="st">工作中</div>
            <div className="big">
              {renderDigit(0)}
              {renderDigit(1)}
              <i className="cl">:</i>
              {renderDigit(2)}
              {renderDigit(3)}
            </div>
            <div className="pills">{agentPills}</div>
          </>
        ) : (
          <>
            <div className="top">
              {renderAvatar()}
              <div className="pills col">{renderPills(['date', 'week'])}</div>
            </div>
            <div className="grid4">{renderTiles([0, 1, 2, 3])}</div>
            <div className="pills">{renderPills(['lunar', 'abc'])}</div>
          </>
        )}
      </div>
    </div>
  );
}
