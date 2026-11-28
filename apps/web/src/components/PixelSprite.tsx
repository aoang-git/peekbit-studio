import type { SpriteName } from '@/types/workbench';

interface SpriteDef {
  pal: Record<string, string>;
  map: string[];
}

export const SPRITES: Record<SpriteName, SpriteDef> = {
  ghost: {
    pal: { a: '#6c8cff', w: '#ffffff', k: '#141414' },
    map: [
      '...aaaa...',
      '.aaaaaaaa.',
      'aaaaaaaaaa',
      'aawwaaawwa',
      'aawkaaawka',
      'aaaaaaaaaa',
      'aaaaaaaaaa',
      'aaaaaaaaaa',
      'aaaaaaaaaa',
      'a.aa..aa.a',
    ],
  },
  heart: {
    pal: { a: '#ff4d6d', w: '#ffd1da' },
    map: [
      '.aa....aa.',
      'aaaa..aaaa',
      'awaaaaaaaa',
      'awaaaaaaaa',
      'aaaaaaaaaa',
      '.aaaaaaaa.',
      '..aaaaaa..',
      '...aaaa...',
      '....aa....',
    ],
  },
  invader: {
    pal: { a: '#5cf28a' },
    map: [
      '..a.....a..',
      '...a...a...',
      '..aaaaaaa..',
      '.aa.aaa.aa.',
      'aaaaaaaaaaa',
      'a.aaaaaaa.a',
      'a.a.....a.a',
      '...aa.aa...',
    ],
  },
  mushroom: {
    pal: { a: '#ff4d3d', w: '#fff6e8', k: '#1a1a1a' },
    map: [
      '...aaaa...',
      '.aawwaaaa.',
      '.awwwaawa.',
      'aaawaaawwa',
      'aaaaaaaaaa',
      '..wwwwww..',
      '..wkwwkw..',
      '..wwwwww..',
      '...wwww...',
    ],
  },
  cat: {
    pal: { a: '#ffb547', w: '#ffffff', k: '#141414', b: '#ff7aa0' },
    map: [
      'a........a',
      'aa......aa',
      'aaaaaaaaaa',
      'aaaaaaaaaa',
      'aakwaawkaa',
      'aaaaaaaaaa',
      'aaaabbaaaa',
      'aaaaaaaaaa',
      '.aaaaaaaa.',
      '..aaaaaa..',
    ],
  },
  star: {
    pal: { a: '#ffd23f' },
    map: [
      '....aa....',
      '....aa....',
      '...aaaa...',
      'aaaaaaaaaa',
      '.aaaaaaaa.',
      '..aaaaaa..',
      '..aaaaaa..',
      '.aaa..aaa.',
      '.aa....aa.',
      'a........a',
    ],
  },
  coffee: {
    pal: { a: '#f1efe9', w: '#7a4a2a', b: '#9aa0a6' },
    map: [
      '..b.b.b...',
      '...b.b....',
      '..........',
      'aaaaaaaa..',
      'awwwwwwaaa',
      'awwwwwwa.a',
      'awwwwwwa.a',
      'awwwwwwaaa',
      '.awwwwa...',
      '..aaaa....',
    ],
  },
};

export function PixelSprite({
  name,
  override,
}: {
  name: SpriteName;
  override?: Record<string, string>;
}) {
  const s = SPRITES[name];
  if (!s) return null;
  const pal = { ...s.pal, ...override };
  const h = s.map.length;
  const w = Math.max(...s.map.map((r) => r.length));
  const m = Math.max(w, h);

  return (
    <svg
      className="px"
      viewBox={`${(w - m) / 2 - 0.5} ${(h - m) / 2 - 0.5} ${m + 1} ${m + 1}`}
      shapeRendering="crispEdges"
    >
      {s.map.map((row, y) =>
        [...row].map((ch, x) =>
          ch === '.' ? null : (
            <rect
              key={`${x}-${y}`}
              x={x}
              y={y}
              width={1.04}
              height={1.04}
              fill={pal[ch]}
            />
          ),
        ),
      )}
    </svg>
  );
}
