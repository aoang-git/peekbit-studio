import fs from 'node:fs';
import path from 'node:path';

/**
 * 架构守卫脚本：禁止在 apps/web/src/features/** 中硬编码单一板卡分辨率、芯片名或 Flash 分区上限。
 * 所有硬件参数必须通过 BoardRegistry 读取。
 */
const rootDir = path.resolve(import.meta.dirname, '..');
const featuresDir = path.join(rootDir, 'apps', 'web', 'src', 'features');

const FORBIDDEN_PATTERNS = [
  { name: '硬编码宽度 428', regex: /\b428\b/g },
  { name: '硬编码高度 142', regex: /\b142\b/g },
  { name: '硬编码宽度 280', regex: /\b280\b/g },
  { name: '硬编码高度 240', regex: /\b240\b/g },
  { name: '硬编码驱动芯片 NV3007', regex: /\bNV3007\b/gi },
  { name: '硬编码驱动芯片 ST7789', regex: /\bST7789(?:V2)?\b/gi },
  { name: '硬编码 Flash 上限 225280', regex: /\b225280\b/g },
  { name: '硬编码 Flash 上限 122880', regex: /\b122880\b/g },
];

const violations = [];

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (/\.(ts|tsx|js|jsx|css)$/.test(entry.name)) {
      const content = fs.readFileSync(full, 'utf8');
      const lines = content.split(/\r?\n/);
      lines.forEach((line, idx) => {
        for (const rule of FORBIDDEN_PATTERNS) {
          rule.regex.lastIndex = 0;
          if (rule.regex.test(line)) {
            violations.push({
              file: path.relative(rootDir, full),
              line: idx + 1,
              rule: rule.name,
              snippet: line.trim(),
            });
          }
        }
      });
    }
  }
}

walk(featuresDir);

if (violations.length > 0) {
  console.error('❌ arch-guard 检查未通过：检测到禁止在 features 目录出现的板卡硬编码：');
  for (const v of violations) {
    console.error(`  - ${v.file}:${v.line} [${v.rule}] -> ${v.snippet}`);
  }
  process.exit(1);
}

console.log('✅ arch-guard 检查通过（apps/web/src/features/** 无板卡硬编码）。');
