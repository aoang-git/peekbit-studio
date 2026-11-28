/**
 * CRC32C（Castagnoli）校验实现
 * 反射多项式 0x82F63B78，初值 0xFFFFFFFF，末异或 0xFFFFFFFF
 * 基准测试向量："123456789" -> 0xE3069283（小端字节序 83 92 06 E3）
 */
const CRC32C_POLY = 0x82f63b78;
const CRC32C_TABLE = new Uint32Array(256);

for (let i = 0; i < 256; i++) {
  let crc = i;
  for (let bit = 0; bit < 8; bit++) {
    crc = (crc & 1) !== 0 ? (crc >>> 1) ^ CRC32C_POLY : crc >>> 1;
  }
  CRC32C_TABLE[i] = crc >>> 0;
}

export function crc32c(data: Uint8Array, start = 0, end = data.length): number {
  let crc = 0xffffffff;
  for (let i = start; i < end; i++) {
    crc = CRC32C_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
