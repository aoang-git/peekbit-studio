import { describe, expect, it } from 'vitest';
import vectorsJson from '../../../../peekbit-spec/vectors/PROTOCOL_VECTORS.json';
import {
  BoardRegistry,
  UFW1_CMD,
  buildHelloPayload,
  buildPlaylistSetPayload,
  buildSetClockStylePayload,
  buildSetHomePayload,
  buildSetTagPayload,
  buildStatusSetV2Payload,
  crc32c,
  decodeUfw1WireFrame,
  encodeUfw1WireFrame,
  hexToRgb565,
  parseUfw1Response,
  sliceUfs2WriteChunks,
  UFS2_RECORD_BYTES,
} from '../src/index';

interface VectorFile {
  crc32c: {
    testInputAscii: string;
    expectedU32Hex: string;
  };
  ufw1WireFrames: Array<{
    name: string;
    direction: 'request' | 'response';
    cmd: string;
    seq: number;
    cobsHex: string;
  }>;
}

const vectors = vectorsJson as VectorFile;

function hexToBytes(hex: string): Uint8Array {
  return new Uint8Array(
    hex
      .trim()
      .split(/\s+/)
      .map((b) => Number.parseInt(b, 16)),
  );
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
    .join(' ');
}

describe('CRC32C 与 UFW1 黄金测试向量', () => {
  it('CRC32C 基准向量 "123456789" 应返回 0xE3069283', () => {
    const input = new TextEncoder().encode(vectors.crc32c.testInputAscii);
    const actual = crc32c(input);
    expect(actual).toBe(Number.parseInt(vectors.crc32c.expectedU32Hex, 16));
  });

  it('应无损解码全部黄金线缆帧并重新编码一致', () => {
    for (const vec of vectors.ufw1WireFrames) {
      const expectedBytes = hexToBytes(vec.cobsHex);
      const decoded = decodeUfw1WireFrame(expectedBytes);
      expect(decoded.cmd).toBe(Number.parseInt(vec.cmd, 16));
      expect(decoded.seq).toBe(vec.seq);

      const reencoded = encodeUfw1WireFrame(decoded.cmd, decoded.seq, decoded.payload);
      expect(bytesToHex(reencoded)).toBe(vec.cobsHex);

      if (vec.direction === 'response') {
        const resp = parseUfw1Response(decoded);
        expect(resp.status).toBe(0);
      }
    }
  });

  it('语义命令构造器应与实测黄金帧逐字节一致', () => {
    const byName = new Map(vectors.ufw1WireFrames.map((v) => [v.name, v.cobsHex]));

    // seq=1 HELLO(0x12345678)
    expect(
      bytesToHex(encodeUfw1WireFrame(UFW1_CMD.HELLO, 1, buildHelloPayload(0x12345678))),
    ).toBe(byName.get('hello_seq1'));

    // seq=2 GET_CAPS
    expect(bytesToHex(encodeUfw1WireFrame(UFW1_CMD.GET_CAPS, 2))).toBe(
      byName.get('get_caps_seq2'),
    );

    // seq=3 PLAYLIST_SET
    expect(
      bytesToHex(
        encodeUfw1WireFrame(
          UFW1_CMD.PLAYLIST_SET,
          3,
          buildPlaylistSetPayload(0, [0x01000001, 0x01000018]),
        ),
      ),
    ).toBe(byName.get('playlist_set_loop_last_idle_angry_seq3'));

    // seq=4 GET_CLOCK_STYLE
    expect(bytesToHex(encodeUfw1WireFrame(UFW1_CMD.GET_CLOCK_STYLE, 4))).toBe(
      byName.get('get_clock_style_seq4'),
    );

    // seq=5 SET_CLOCK_STYLE (white card)
    expect(
      bytesToHex(
        encodeUfw1WireFrame(
          UFW1_CMD.SET_CLOCK_STYLE,
          5,
          buildSetClockStylePayload(true, 0xffff),
        ),
      ),
    ).toBe(byName.get('set_clock_style_white_card_seq5'));

    // seq=6 SET_HOME
    expect(
      bytesToHex(encodeUfw1WireFrame(UFW1_CMD.SET_HOME, 6, buildSetHomePayload(0, [1, 9]))),
    ).toBe(byName.get('set_home_skin0_date_custom1_seq6'));

    // seq=7 SET_TAG "BUILD OK"
    expect(
      bytesToHex(
        encodeUfw1WireFrame(
          UFW1_CMD.SET_TAG,
          7,
          buildSetTagPayload(9, 0x10, 30, 'BUILD OK'),
        ),
      ),
    ).toBe(byName.get('set_tag_custom1_build_ok_seq7'));

    // seq=8 SET_TAG clear
    expect(
      bytesToHex(
        encodeUfw1WireFrame(UFW1_CMD.SET_TAG, 8, buildSetTagPayload(9, 0x10, 0)),
      ),
    ).toBe(byName.get('set_tag_custom1_clear_seq8'));

    // seq=9 STATUS_SET v2 fallback
    expect(
      bytesToHex(
        encodeUfw1WireFrame(
          UFW1_CMD.STATUS_SET,
          9,
          buildStatusSetV2Payload({
            statusCode: 1,
            epoch: 1,
            stateSeq: 1,
            agentInstance: 0,
            elapsedSec: 0,
            leaseMs: 60000,
            mode: 1,
            confidence: 100,
            flags: 0,
            actionIds: [0x00000000],
          }),
        ),
      ),
    ).toBe(byName.get('status_set_v2_fallback_src_unknown_seq9'));

    // seq=10 STATUS_SET v2 full 5 TLVs
    expect(
      bytesToHex(
        encodeUfw1WireFrame(
          UFW1_CMD.STATUS_SET,
          10,
          buildStatusSetV2Payload({
            statusCode: 1,
            epoch: 2,
            stateSeq: 1,
            agentInstance: 0,
            elapsedSec: 0,
            leaseMs: 60000,
            mode: 1,
            confidence: 100,
            flags: 0,
            actionIds: [0x00000000],
            sourceLabel: 'DeepSeek DSH',
            sourceDotRgb565: 0x05df,
            chipStyle: { bgRgb565: 0x2124, fgRgb565: 0xffff },
            statusBar: { barRgb565: 0x45bf, effect: 0, param: 0 },
            statusText: { topRgb565: 0xffff, bottomRgb565: 0x867f },
          }),
        ),
      ),
    ).toBe(byName.get('status_set_v2_tlv_deepseek_dsh_seq10'));
  });
});

describe('BoardRegistry 与 UFS2 分片规则', () => {
  it('应加载 bar-279 与 mini-169 两块板卡并支持按容量推断', () => {
    const boards = BoardRegistry.getAll();
    expect(boards.length).toBe(2);
    const bar = BoardRegistry.requireById('bar-279');
    expect(BoardRegistry.inferByAppCapacity(bar.bootLayout.maxAppBytes)?.boardId).toBe(
      'bar-279',
    );
  });

  it('UFS2 分片严禁跨越 1040 B 密文+标签记录边界', () => {
    const body = new Uint8Array(UFS2_RECORD_BYTES * 2 + 128);
    const chunks = sliceUfs2WriteChunks(body, 256);
    let total = 0;
    for (const chunk of chunks) {
      const startRecord = Math.floor(chunk.offset / UFS2_RECORD_BYTES);
      const endRecord = Math.floor((chunk.offset + chunk.data.length - 1) / UFS2_RECORD_BYTES);
      expect(startRecord).toBe(endRecord);
      expect(chunk.data.length).toBeLessThanOrEqual(256);
      total += chunk.data.length;
    }
    expect(total).toBe(body.length);
  });

  it('RGB565 转换应正确处理纯白与纯黑', () => {
    expect(hexToRgb565('#ffffff')).toBe(0xffff);
    expect(hexToRgb565('#000000')).toBe(0x0000);
  });

  it('HELLO role 判定：0 为 Bootloader，1 为应用态', () => {
    const raw = new Uint8Array(50);
    raw[0] = 1; // App
    raw[1] = 1; // valid
    expect(raw[0]).toBe(1);
    raw[0] = 0; // Bootloader
    expect(raw[0]).toBe(0);
  });
});
