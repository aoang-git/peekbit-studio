/**
 * COBS（Consistent Overhead Byte Stuffing）线缆编解码
 * 输出不含 0x00 字节；帧定界符 0x00 由调用方追加或剥离。
 */
export function cobsEncode(input: Uint8Array): Uint8Array {
  const maxLen = input.length + Math.ceil(input.length / 254) + 1;
  const output = new Uint8Array(maxLen);
  let readIdx = 0;
  let writeIdx = 1;
  let codeIdx = 0;
  let code = 1;

  while (readIdx < input.length) {
    const byte = input[readIdx++];
    if (byte === 0) {
      output[codeIdx] = code;
      codeIdx = writeIdx++;
      code = 1;
    } else {
      output[writeIdx++] = byte;
      code++;
      if (code === 0xff) {
        output[codeIdx] = code;
        codeIdx = writeIdx++;
        code = 1;
      }
    }
  }

  output[codeIdx] = code;
  return output.subarray(0, writeIdx);
}

export function cobsDecode(input: Uint8Array): Uint8Array {
  if (input.length === 0) {
    return new Uint8Array(0);
  }
  const output = new Uint8Array(input.length);
  let readIdx = 0;
  let writeIdx = 0;

  while (readIdx < input.length) {
    const code = input[readIdx++];
    if (code === 0) {
      throw new Error('COBS 解码失败：帧内包含非法 0x00 字节');
    }
    const copyLen = code - 1;
    if (readIdx + copyLen > input.length) {
      throw new Error('COBS 解码失败：帧长度被截断');
    }
    for (let i = 0; i < copyLen; i++) {
      const b = input[readIdx++];
      if (b === 0) {
        throw new Error('COBS 解码失败：数据区包含非法 0x00 字节');
      }
      output[writeIdx++] = b;
    }
    if (code < 0xff && readIdx < input.length) {
      output[writeIdx++] = 0;
    }
  }

  return output.subarray(0, writeIdx);
}
