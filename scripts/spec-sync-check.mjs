import fs from 'node:fs';
import path from 'node:path';

/**
 * 契约同步检查：校验 packages/peekbit-protocol/src/boards/ 中的板卡清单
 * 与 ../peekbit-spec/boards/ 真源保持一致，并满足必填字段约束。
 */
const studioDir = path.resolve(import.meta.dirname, '..');
const specBoardsDir = path.resolve(studioDir, '..', 'peekbit-spec', 'boards');
const localBoardsDir = path.join(studioDir, 'packages', 'peekbit-protocol', 'src', 'boards', 'manifests');

const REQUIRED_TOP_KEYS = [
  'schemaVersion',
  'boardId',
  'displayName',
  'mcu',
  'usb',
  'panel',
  'bootLayout',
  'peripherals',
  'supportedApps',
];

if (!fs.existsSync(specBoardsDir)) {
  console.warn('⚠️ 未找到 ../peekbit-spec/boards 目录，跳过跨仓比对。');
  process.exit(0);
}

const specFiles = fs.readdirSync(specBoardsDir).filter((f) => f.endsWith('.json')).sort();
if (specFiles.length === 0) {
  console.error('❌ peekbit-spec/boards 中未找到任何板卡清单。');
  process.exit(1);
}

let failed = false;

for (const file of specFiles) {
  const specPath = path.join(specBoardsDir, file);
  const localPath = path.join(localBoardsDir, file);
  if (!fs.existsSync(localPath)) {
    console.error(`❌ 缺少本地板卡清单：${path.relative(studioDir, localPath)}`);
    failed = true;
    continue;
  }

  const specJson = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  const localJson = JSON.parse(fs.readFileSync(localPath, 'utf8'));

  for (const key of REQUIRED_TOP_KEYS) {
    if (!(key in localJson)) {
      console.error(`❌ ${file} 缺少必填字段: ${key}`);
      failed = true;
    }
  }

  if (JSON.stringify(specJson) !== JSON.stringify(localJson)) {
    console.error(`❌ ${file} 与 peekbit-spec/boards/${file} 不一致，请同步更新。`);
    failed = true;
  }
}

const specVectorsPath = path.resolve(studioDir, '..', 'peekbit-spec', 'vectors', 'PROTOCOL_VECTORS.json');
const localVectorsPath = path.join(studioDir, 'packages', 'peekbit-protocol', 'test', 'PROTOCOL_VECTORS.json');
if (fs.existsSync(specVectorsPath)) {
  if (!fs.existsSync(localVectorsPath)) {
    console.error(`❌ 缺少本地黄金测试向量：${path.relative(studioDir, localVectorsPath)}`);
    failed = true;
  } else {
    const specVectors = JSON.parse(fs.readFileSync(specVectorsPath, 'utf8'));
    const localVectors = JSON.parse(fs.readFileSync(localVectorsPath, 'utf8'));
    if (JSON.stringify(specVectors) !== JSON.stringify(localVectors)) {
      console.error('❌ PROTOCOL_VECTORS.json 与 peekbit-spec/vectors/PROTOCOL_VECTORS.json 不一致，请同步更新。');
      failed = true;
    }
  }
}

if (failed) {
  process.exit(1);
}

console.log(`✅ spec-sync-check 检查通过（已校验 ${specFiles.length} 份板卡清单及黄金测试向量与 peekbit-spec 一致）。`);
