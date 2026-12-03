import type {
  DeviceFontCharsetEntry,
  DeviceFontCharsetInfo,
} from '@peekbit/protocol';

const utf8Encoder = new TextEncoder();

/**
 * 离线未连机时的最新固件内置字库参考表（与 0x5E 回读结构一致，连机后以实机回读为准）
 */
const DEFAULT_LABEL_EXTRA_CHARS = Array.from(
  '°℃℉↑↓←→·±×÷—…¥€★一二三四五六七八九十廿卅初正冬腊闰年月日周农历晴阴多云雨雪雾雷风霾霜温湿大小中微阵负载内存显功耗频网速上传下载离线在粉丝关注赞藏星万亿步轮次任务待命确认完成失败中断空闲东西南北高低今明时分秒度',
);

const DEFAULT_STATUS_EXTRA_CHARS = Array.from(
  '工作中需要确认已完成任务中断执行失败工具关闭网络异常未知状态等待指令激活通信思考分析编写调试测构建生运行暂停取消超时就绪空闲命审批警告休息',
);

const OFFLINE_LABEL_FONT: DeviceFontCharsetEntry = {
  fontId: 0,
  fontHeight: 20,
  hasFullAscii: true,
  extraChars: DEFAULT_LABEL_EXTRA_CHARS,
};

const OFFLINE_STATUS_FONT: DeviceFontCharsetEntry = {
  fontId: 1,
  fontHeight: 32,
  hasFullAscii: true,
  extraChars: DEFAULT_STATUS_EXTRA_CHARS,
};

export type FontCharsetTarget = 'label' | 'status';

export function utf8ByteLen(text: string): number {
  return utf8Encoder.encode(text).length;
}

export function isCharAllowedByCharset(
  ch: string,
  fontCharset: DeviceFontCharsetInfo | null,
  target: FontCharsetTarget,
): boolean {
  const cp = ch.codePointAt(0) ?? 0;
  const isAscii = cp >= 0x20 && cp <= 0x7e;

  // 已连接设备：严格按 0x5E 回读结果判定
  if (fontCharset !== null) {
    if (!fontCharset.supported) {
      return isAscii;
    }
    const entry = target === 'label' ? fontCharset.labelFont : fontCharset.statusFont;
    if (!entry) return isAscii;
    return (entry.hasFullAscii && isAscii) || entry.extraChars.includes(ch);
  }

  // 离线状态：按最新固件内置字库参考表校验
  const fallback = target === 'label' ? OFFLINE_LABEL_FONT : OFFLINE_STATUS_FONT;
  return (fallback.hasFullAscii && isAscii) || fallback.extraChars.includes(ch);
}

/**
 * 校验自定义文本是否合法（字库字符集 + UTF-8 字节上限）。
 * 通过返回 null，不合法返回简明中文提示。
 */
export function validateCustomTextByCharset(
  raw: string,
  fontCharset: DeviceFontCharsetInfo | null,
  target: FontCharsetTarget,
  maxBytes: number,
): string | null {
  const byteLen = utf8ByteLen(raw);
  if (byteLen > maxBytes) {
    return `超出 ${maxBytes} B 上限（当前 ${byteLen} B）`;
  }

  const missing: string[] = [];
  for (const ch of Array.from(raw)) {
    if (!isCharAllowedByCharset(ch, fontCharset, target) && !missing.includes(ch)) {
      missing.push(ch);
    }
  }

  if (missing.length > 0) {
    if (fontCharset !== null && !fontCharset.supported) {
      return '当前固件仅支持 ASCII 字符';
    }
    return `字库不支持：${missing.join(' ')}`;
  }

  return null;
}
