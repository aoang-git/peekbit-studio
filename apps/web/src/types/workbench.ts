export type ClockLayout = 'tiles' | 'tiles6' | 'big' | 'agent';
export type AvatarKind = 'face' | 'ghost' | 'cat' | 'slot';
export type AnimKind = 'flip' | 'slide' | 'fade' | 'dissolve' | 'none';
export type SpriteName = 'ghost' | 'heart' | 'invader' | 'mushroom' | 'cat' | 'star' | 'coffee';

export interface FontColorConfig {
  mode: 'solid' | 'grad';
  c1: string;
  c2: string;
  ang: number;
}

export interface PillItemConfig {
  key: 'date' | 'week' | 'lunar' | 'abc';
  name: string;
  text: string;
  c: string;
  tc: string;
  on: boolean;
}

export interface AppearanceConfig {
  fa: FontColorConfig;
  fb: FontColorConfig;
  fontA: string;
  fontB: string;
  tb: string;
  tile: boolean;
  lay: ClockLayout;
  av: AvatarKind;
  face: string;
  eye: string;
  inv: boolean;
  blink: boolean;
  anim: AnimKind;
  dur: number;
  bri: number;
  nbri: number;
  nightStart: string;
  nightEnd: string;
  nightAuto: boolean;
  night: boolean;
  pills: Record<'date' | 'week' | 'lunar' | 'abc', PillItemConfig>;
}

export interface FontSlotItem {
  builtin: boolean;
  name: string;
  ff: string;
}

export interface MediaSlotItem {
  kind: 'face' | 'spr' | 'grad';
  sprite?: SpriteName;
  color?: string;
  gradient?: string;
  gif?: boolean;
  override?: Record<string, string>;
}

const CN = '〇一二三四五六七八九十';
const CN_M = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '冬', '腊'];

function cnDay(d: number): string {
  if (d === 10) return '初十';
  if (d === 20) return '二十';
  if (d === 30) return '三十';
  if (d < 10) return '初' + CN[d];
  if (d < 20) return '十' + CN[d - 10];
  return '廿' + CN[d - 20];
}

export function getLunarText(d: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
      month: 'long',
      day: 'numeric',
    }).formatToParts(d);
    let m = parts.find((x) => x.type === 'month')?.value ?? '';
    const dd = Number.parseInt(parts.find((x) => x.type === 'day')?.value ?? '0', 10);
    if (/\d/.test(m)) {
      m = CN_M[Number.parseInt(m, 10) - 1] + '月';
    }
    if (!m || !dd) return '农历十月二十';
    return '农历' + m + cnDay(dd);
  } catch {
    return '农历十月二十';
  }
}

export function buildDefaultAppearance(now: Date = new Date()): AppearanceConfig {
  return {
    fa: { mode: 'solid', c1: '#111111', c2: '#ff5b1c', ang: 180 },
    fb: { mode: 'grad', c1: '#ff7a3f', c2: '#ffd23f', ang: 180 },
    fontA: "'Chakra Petch'",
    fontB: "'Rajdhani'",
    tb: '#f3f3f1',
    tile: true,
    lay: 'tiles',
    av: 'face',
    face: '#e7e7e8',
    eye: '#121212',
    inv: false,
    blink: true,
    anim: 'flip',
    dur: 450,
    bri: 85,
    nbri: 12,
    nightStart: '22:30',
    nightEnd: '07:00',
    nightAuto: true,
    night: false,
    pills: {
      date: {
        key: 'date',
        name: '日期',
        text: `${now.getMonth() + 1}/${now.getDate()}`,
        c: '#e8582b',
        tc: '#ffffff',
        on: true,
      },
      week: {
        key: 'week',
        name: '星期',
        text: '周' + '日一二三四五六'[now.getDay()],
        c: '#3a9a55',
        tc: '#ffffff',
        on: true,
      },
      lunar: {
        key: 'lunar',
        name: '农历',
        text: getLunarText(now),
        c: '#3b8fe6',
        tc: '#ffffff',
        on: true,
      },
      abc: {
        key: 'abc',
        name: '自定义',
        text: 'ABC',
        c: '#3bb54a',
        tc: '#ffffff',
        on: false,
      },
    },
  };
}

export function fontColorToCss(f: FontColorConfig): string {
  return f.mode === 'solid'
    ? `linear-gradient(${f.c1}, ${f.c1})`
    : `linear-gradient(${f.ang}deg, ${f.c1}, ${f.c2})`;
}

export function isDarkHex(hex: string): boolean {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b < 70;
}

export function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((x) => Number.parseInt(x, 10) || 0);
  return h * 60 + m;
}
