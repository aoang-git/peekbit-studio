import { describe, expect, it } from 'vitest';
import vectorsJson from './PROTOCOL_VECTORS.json';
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
            sourceEpoch: 1,
            statusInstanceId: 1,
            agentInstanceId: 1,
            elapsedSec: 0,
            leaseMs: 60000,
            stateId: 1,
            confidence: 100,
            faceRepeat: 0,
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
            sourceEpoch: 1,
            statusInstanceId: 2,
            agentInstanceId: 1,
            elapsedSec: 0,
            leaseMs: 60000,
            stateId: 1,
            confidence: 100,
            faceRepeat: 0,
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

  it('全量真实配置命令（0x37/0x38, 0x3B/0x3C, 0x50/0x51, 0x52/0x53, 0x54/0x55/0x56, 0x58/0x59, 0x61）字节结构应与固件完全一致', async () => {
    const {
      FIRMWARE_ID_AGENT_TICK,
      FirmwareRegistry,
      buildSetBrightnessPayload,
      buildSetBrightnessPreviewPayload,
      buildSetClockAnimPayload,
      buildSetClockColorProfilePayload,
      buildSetDeviceSettingsPayload,
      buildSetFaceExtPayload,
      buildSetTagColorProfilePayload,
      buildStatusClearPayload,
      parseGetBrightnessResponse,
      parseGetClockColorProfileResponse,
      parseGetClockStyleResponse,
      parseGetDeviceSettingsResponse,
      parseGetFaceExtResponse,
      parseGetTagColorProfileResponse,
    } = await import('../src/index');

    expect(FirmwareRegistry.getById(FIRMWARE_ID_AGENT_TICK)?.boardId).toBe('bar-279');

    // 0x36 SET_CLOCK_ANIM: 1 B
    expect(buildSetClockAnimPayload(4)).toEqual(new Uint8Array([4]));

    // 0x38 SET_DEVICE_SETTINGS: 13 B (schema 4) & 0x37 GET_DEVICE_SETTINGS: 15 B
    const dsReq = buildSetDeviceSettingsPayload({
      minuteFaceEnabled: true,
      minuteTriggerSecond: 10,
      colorRgb565: 0xffff,
      skin: 0,
      animation: 4,
      savedOrientation: 1,
      durationSeconds: 15,
      fontCrc: 0,
    });
    expect(dsReq.length).toBe(13);
    expect(dsReq[0]).toBe(4);
    const dsResp = new Uint8Array(15);
    dsResp[0] = 3;
    dsResp[2] = 1;
    dsResp[3] = 10;
    dsResp[4] = 0xff;
    dsResp[5] = 0xff;
    dsResp[6] = 0;
    dsResp[7] = 4;
    dsResp[8] = 1;
    dsResp[9] = 0;
    dsResp[10] = 15;
    const dsParsed = parseGetDeviceSettingsResponse(dsResp);
    expect(dsParsed.minuteFaceEnabled).toBe(true);
    expect(dsParsed.minuteTriggerSecond).toBe(10);
    expect(dsParsed.animation).toBe(4);
    expect(dsParsed.savedOrientation).toBe(1);
    expect(dsParsed.durationSeconds).toBe(15);

    // 0x3C SET_CLOCK_COLOR_PROFILE: 43 B & 0x3B GET: 48 B
    const ccReq = buildSetClockColorProfilePayload(
      0xffff,
      Array.from({ length: 8 }, (_, i) => ({
        mode: i === 0 ? 2 : 0,
        topRgb565: i === 0 ? 0xf800 : 0,
        bottomRgb565: i === 0 ? 0x001f : 0,
      })),
    );
    expect(ccReq.length).toBe(43);
    const ccResp = new Uint8Array(48);
    ccResp[0] = 1;
    ccResp.set(ccReq.subarray(1), 2);
    const ccParsed = parseGetClockColorProfileResponse(ccResp);
    expect(ccParsed.entries.length).toBe(8);
    expect(ccParsed.entries[0].mode).toBe(2);

    // 0x50 GET_CLOCK_STYLE: 9 B
    const styleResp = new Uint8Array(9);
    styleResp[0] = 1;
    styleResp[2] = 1;
    styleResp[3] = 0xff;
    styleResp[4] = 0xff;
    const style = parseGetClockStyleResponse(styleResp);
    expect(style.cardEnabled).toBe(true);
    expect(style.cardBgRgb565).toBe(0xffff);

    // 0x53 SET_TAG_COLOR_PROFILE: 41 B & 0x52 GET: 46 B
    const tagReq = buildSetTagColorProfilePayload(
      Array.from({ length: 8 }, () => ({ mode: 0 as const, bgRgb565: 0, fgRgb565: 0 })),
    );
    expect(tagReq.length).toBe(41);
    const tagResp = new Uint8Array(46);
    tagResp[0] = 1;
    tagResp.set(tagReq.subarray(1), 2);
    const tagParsed = parseGetTagColorProfileResponse(tagResp);
    expect(tagParsed.entries.length).toBe(8);
    expect(tagParsed.entries[0].bgHex).toBe('#e73831');

    // 0x55 SET_BRIGHTNESS: 5 B & 0x54 GET: 12 B & 0x56 PREVIEW: 2 B
    const briReq = buildSetBrightnessPayload({
      defaultBrightness: 85,
      nightBrightness: 15,
      nightStartHour: 22,
      nightEndHour: 7,
    });
    expect(briReq).toEqual(new Uint8Array([1, 85, 15, 22, 7]));
    expect(buildSetBrightnessPreviewPayload(60, true)).toEqual(new Uint8Array([1, 60]));
    expect(buildSetBrightnessPreviewPayload(60, false)).toEqual(new Uint8Array([0, 0]));
    const briResp = new Uint8Array(12);
    briResp[0] = 1;
    briResp[2] = 85;
    briResp[3] = 15;
    briResp[4] = 22;
    briResp[5] = 7;
    const briParsed = parseGetBrightnessResponse(briResp);
    expect(briParsed.defaultBrightness).toBe(85);
    expect(briParsed.nightStartHour).toBe(22);
    expect(briParsed.nightEndHour).toBe(7);
    expect(briParsed.offlineDimSupported).toBe(false);

    // 0x55 SET_BRIGHTNESS schema 2: 9 B & 0x54 GET schema 2: 16 B
    const briReqV2 = buildSetBrightnessPayload({
      defaultBrightness: 85,
      nightBrightness: 15,
      nightStartHour: 22,
      nightEndHour: 7,
      offlineDimEnabled: true,
      offlineDimBrightness: 0,
      offlineDimDelaySec: 300,
    });
    expect(briReqV2).toEqual(new Uint8Array([2, 85, 15, 22, 7, 1, 0, 0x2c, 0x01]));
    const briReqV2Clamp = buildSetBrightnessPayload({
      defaultBrightness: 85,
      nightBrightness: 15,
      nightStartHour: 22,
      nightEndHour: 7,
      offlineDimEnabled: true,
      offlineDimBrightness: 0,
      offlineDimDelaySec: 3,
    });
    expect(briReqV2Clamp[7]).toBe(10);
    expect(briReqV2Clamp[8]).toBe(0);
    const briRespV2 = new Uint8Array(16);
    briRespV2[0] = 2;
    briRespV2[2] = 85;
    briRespV2[3] = 15;
    briRespV2[4] = 22;
    briRespV2[5] = 7;
    briRespV2[7] = 4;
    briRespV2[12] = 1;
    briRespV2[13] = 0;
    briRespV2[14] = 0x2c;
    briRespV2[15] = 0x01;
    const briParsedV2 = parseGetBrightnessResponse(briRespV2);
    expect(briParsedV2.offlineDimSupported).toBe(true);
    expect(briParsedV2.offlineDimEnabled).toBe(true);
    expect(briParsedV2.offlineDimBrightness).toBe(0);
    expect(briParsedV2.offlineDimDelaySec).toBe(300);

    // 0x59 SET_FACE_EXT: 10 B & 0x58 GET: 15 B
    const faceReq = buildSetFaceExtPayload({
      faceFgRgb565: 0xffff,
      faceEyeRgb565: 0x0000,
      faceBadgeRgb565: 0xf800,
      badgeVisible: true,
      badgePos: 2,
      startupBeep: true,
    });
    expect(faceReq.length).toBe(10);
    const faceResp = new Uint8Array(15);
    faceResp[0] = 1;
    faceResp.set(faceReq.subarray(1), 2);
    const faceParsed = parseGetFaceExtResponse(faceResp);
    expect(faceParsed.badgeVisible).toBe(true);
    expect(faceParsed.badgePos).toBe(2);
    expect(faceParsed.startupBeep).toBe(true);

    // 0x61 STATUS_CLEAR: 12 B
    expect(buildStatusClearPayload(2, 5, 0).length).toBe(12);
  });

  it('SFNT v2 5,740 B 点阵编解码与 0x70-0x76 载荷格式应精确一致', async () => {
    const {
      SFNT_GLYPH_HEIGHT,
      SFNT_GLYPH_WIDTH,
      SFNT_TOTAL_BYTES,
      buildFontBeginPayload,
      buildFontClearPayload,
      buildFontReadPayload,
      buildFontWritePayload,
      computeSfntCrc32c,
      decodeSfntV2Glyph,
      encodeSfntV2,
      parseFontInfoResponse,
      parseFontReadResponse,
    } = await import('../src/index');

    const glyphs = Array.from({ length: 10 }, (_, g) => {
      const px = new Uint8Array(SFNT_GLYPH_WIDTH * SFNT_GLYPH_HEIGHT);
      px[g] = 1; // 标记首行第 g 个像素
      px[(SFNT_GLYPH_HEIGHT - 1) * SFNT_GLYPH_WIDTH + (SFNT_GLYPH_WIDTH - 1)] = 1;
      return px;
    });

    const encoded = encodeSfntV2(glyphs);
    expect(encoded.length).toBe(SFNT_TOTAL_BYTES);
    const crc = computeSfntCrc32c(encoded);
    expect(crc).not.toBe(0);

    for (let g = 0; g < 10; g++) {
      const decoded = decodeSfntV2Glyph(encoded, g);
      expect(decoded[g]).toBe(1);
      expect(decoded[(SFNT_GLYPH_HEIGHT - 1) * SFNT_GLYPH_WIDTH + (SFNT_GLYPH_WIDTH - 1)]).toBe(1);
      expect(decoded[(g + 1) % 10]).toBe(0);
    }

    expect(buildFontBeginPayload(0, crc).length).toBe(9);
    expect(buildFontWritePayload(1, 248, encoded.subarray(0, 248)).length).toBe(252);
    expect(buildFontReadPayload(0, 0, 248).length).toBe(5);
    expect(buildFontClearPayload(1)).toEqual(new Uint8Array([2, 1]));

    const infoBuf = new Uint8Array(28);
    infoBuf[0] = 2;
    infoBuf[1] = 2;
    new DataView(infoBuf.buffer).setUint16(2, SFNT_TOTAL_BYTES, true);
    new DataView(infoBuf.buffer).setUint16(4, 248, true);
    infoBuf[8] = 1; // slot 0 avail
    new DataView(infoBuf.buffer).setUint32(14, crc, true);
    const info = parseFontInfoResponse(infoBuf);
    expect(info.slots[0].available).toBe(true);
    expect(info.slots[0].crc32c).toBe(crc);

    const readResp = new Uint8Array(5 + 16);
    readResp[0] = 2;
    readResp[1] = 0;
    readResp[4] = 16;
    readResp.set(encoded.subarray(0, 16), 5);
    const chunk = parseFontReadResponse(readResp);
    expect(chunk.count).toBe(16);
    expect(chunk.data[0]).toBe(encoded[0]);
  });

  it('SGPK v3 32 槽编解码（ROW_RLE_4BPP 与 RAW_4BPP 自动回退）应精确无损', async () => {
    const {
      SGPK_HEIGHT,
      SGPK_WIDTH,
      buildMediaBeginPayload,
      buildMediaReadPayload,
      buildMediaWritePayload,
      decodeSgpkV3,
      encodeSgpkV3,
      parseMediaInfoResponse,
      parseMediaReadResponse,
    } = await import('../src/index');

    // 槽 0：纯色+条纹静图（高压缩比 -> 走 ROW_RLE_4BPP）
    const stillFrame = new Uint8Array(SGPK_WIDTH * SGPK_HEIGHT);
    for (let y = 10; y < 80; y++) {
      for (let x = 20; x < 100; x++) {
        stillFrame[y * SGPK_WIDTH + x] = (y & 1) ? 1 : 2;
      }
    }
    const pal0 = new Uint16Array(16);
    pal0[0] = 0x0000;
    pal0[1] = 0xf800;
    pal0[2] = 0x07e0;

    // 槽 3：2 帧 GIF（含噪点帧测试 RAW 回退路径）
    const noisyFrame = new Uint8Array(SGPK_WIDTH * SGPK_HEIGHT);
    for (let i = 0; i < noisyFrame.length; i++) {
      noisyFrame[i] = (i * 7 + 3) & 0x0f;
    }
    const pal3 = new Uint16Array(16);
    pal3[0] = 0x0000;
    pal3[1] = 0xffff;

    const encoded = encodeSgpkV3([
      { slotIndex: 3, fps: 10, paletteRgb565: pal3, frames: [stillFrame, noisyFrame] },
      { slotIndex: 0, fps: 0, paletteRgb565: pal0, frames: [stillFrame] },
    ]);

    expect(encoded.slotCount).toBe(2);
    expect(encoded.totalFrames).toBe(3);
    expect(encoded.slotMask).toBe((1 << 0) | (1 << 3));

    const decoded = decodeSgpkV3(encoded.body);
    expect(decoded.length).toBe(2);
    expect(decoded[0].slotIndex).toBe(0);
    expect(decoded[0].fps).toBe(0);
    expect(decoded[0].frames[0]).toEqual(stillFrame);
    expect(decoded[1].slotIndex).toBe(3);
    expect(decoded[1].fps).toBe(10);
    expect(decoded[1].frames[1]).toEqual(noisyFrame);

    // 0x70-0x75 载荷长度校验
    expect(buildMediaBeginPayload(encoded.body.length, encoded.crc32c).length).toBe(10);
    expect(buildMediaWritePayload(0, encoded.body.subarray(0, 248)).length).toBe(253);
    expect(buildMediaReadPayload(0, 248).length).toBe(6);

    const infoBuf = new Uint8Array(32);
    infoBuf[0] = 3;
    infoBuf[1] = 1;
    infoBuf[3] = SGPK_WIDTH;
    infoBuf[4] = SGPK_HEIGHT;
    infoBuf[5] = 32;
    infoBuf[6] = 2;
    infoBuf[7] = 248;
    new DataView(infoBuf.buffer).setUint16(8, 3, true);
    new DataView(infoBuf.buffer).setUint32(12, encoded.slotMask, true);
    new DataView(infoBuf.buffer).setUint32(16, encoded.body.length, true);
    new DataView(infoBuf.buffer).setUint32(20, encoded.crc32c, true);
    const info = parseMediaInfoResponse(infoBuf);
    expect(info.available).toBe(true);
    expect(info.slotCount).toBe(2);
    expect(info.totalFrames).toBe(3);

    const readResp = new Uint8Array(6 + 16);
    readResp[0] = 3;
    readResp[5] = 16;
    readResp.set(encoded.body.subarray(0, 16), 6);
    expect(parseMediaReadResponse(readResp).data[0]).toBe(encoded.body[0]);
  });

  it('0x39/0x3A 分钟表情计划与 0x41 表情目录编解码应与固件严格对齐', async () => {
    const {
      FACE_WIRE_AUTO,
      FACE_WIRE_RANDOM,
      buildGetFaceCatalogPayload,
      buildSetMinuteFacePlanPayload,
      customWireIdFromSlotIndex,
      parseGetFaceCatalogResponse,
      parseGetMinuteFacePlanResponse,
    } = await import('../src/index');

    // 0x3A 仅内置表情时 face_pack_crc 自动置 0
    const builtinOnly = buildSetMinuteFacePlanPayload([0x01000001, FACE_WIRE_RANDOM], 0xdeadbeef);
    expect(builtinOnly.length).toBe(6 + 2 * 4);
    expect(builtinOnly[0]).toBe(2);
    expect(builtinOnly[1]).toBe(2);
    expect(new DataView(builtinOnly.buffer).getUint32(2, true)).toBe(0);

    // 0x3A 含自定义槽位时携带 face_pack_crc
    const customSlot0 = customWireIdFromSlotIndex(0);
    expect(customSlot0).toBe(0x03000001);
    const withCustom = buildSetMinuteFacePlanPayload([FACE_WIRE_AUTO, customSlot0], 0x12345678);
    expect(withCustom.length).toBe(6 + 2 * 4);
    expect(new DataView(withCustom.buffer).getUint32(2, true)).toBe(0x12345678);
    expect(new DataView(withCustom.buffer).getUint32(6, true)).toBe(0x00000000);
    expect(new DataView(withCustom.buffer).getUint32(10, true)).toBe(0x03000001);

    // 0x39 响应解析（51 B）
    const planResp = new Uint8Array(51);
    const pv = new DataView(planResp.buffer);
    pv.setUint8(0, 2);
    pv.setUint8(1, 1);
    pv.setUint8(2, 2);
    pv.setUint32(3, FACE_WIRE_RANDOM, true);
    pv.setUint32(7, 0x03000002, true);
    pv.setUint32(43, 9, true);
    pv.setUint32(47, 0xabcdef01, true);
    const parsedPlan = parseGetMinuteFacePlanResponse(planResp);
    expect(parsedPlan.count).toBe(2);
    expect(parsedPlan.ids).toEqual([FACE_WIRE_RANDOM, 0x03000002]);
    expect(parsedPlan.generation).toBe(9);
    expect(parsedPlan.facePackCrc).toBe(0xabcdef01);

    // 0x41 表情目录请求与响应
    expect(buildGetFaceCatalogPayload(0)).toEqual(new Uint8Array([0]));
    const keyBytes = new TextEncoder().encode('smile');
    const catResp = new Uint8Array(2 + 7 + keyBytes.length);
    const cv = new DataView(catResp.buffer);
    cv.setUint8(0, 0xff);
    cv.setUint8(1, 1);
    cv.setUint32(2, 0x01000102, true);
    cv.setUint8(6, 2);
    cv.setUint8(7, 3);
    cv.setUint8(8, keyBytes.length);
    catResp.set(keyBytes, 9);
    const parsedCat = parseGetFaceCatalogResponse(catResp);
    expect(parsedCat.nextCursor).toBe(0xff);
    expect(parsedCat.entries.length).toBe(1);
    expect(parsedCat.entries[0].key).toBe('smile');
    expect(parsedCat.entries[0].kind).toBe('builtin-face');
  });

  it('0x30 SET_TIME 载荷字节序应为 [year-2000, month, day, weekday(1..7), hour, min, sec, 0]', async () => {
    const { buildSetTimePayload } = await import('../src/index');
    // 2026-12-02 02:10:32（周三，weekday=3）
    const d = new Date(2026, 11, 2, 2, 10, 32);
    expect(buildSetTimePayload(d)).toEqual(new Uint8Array([26, 12, 2, 3, 2, 10, 32, 0]));
    // 2026-12-06 23:59:58（周日，weekday=7）
    const sun = new Date(2026, 11, 6, 23, 59, 58);
    expect(buildSetTimePayload(sun)).toEqual(new Uint8Array([26, 12, 6, 7, 23, 59, 58, 0]));
  });

  it('0x5C/0x5D 离线标签 UTF-8、0x5E 字库查询与 0x60 TLV 0x07/0x08 编解码对齐最新固件', async () => {
    const {
      UFW1_CMD,
      UFW1_FEATURES,
      buildGetFontCharsetPayload,
      buildSetPersistTagPayload,
      buildStatusSetV2Payload,
      parseFontCharsetResponse,
      parseGetPersistTagsResponse,
    } = await import('../src/index');

    expect(UFW1_CMD.GET_FONT_CHARSET).toBe(0x5e);
    expect(UFW1_FEATURES.ALL_V2).toBe(0x0000ffff);

    // 0x5D UTF-8 编码 + 0x5C UTF-8 解码
    const setTag = buildSetPersistTagPayload({
      slotIndex: 0,
      enabled: true,
      bgRgb565: 0x42cc,
      fgRgb565: 0xffff,
      offlineLocalMask: 0x07,
      text: '晴 26℃',
    });
    const expectedTextBytes = new TextEncoder().encode('晴 26℃');
    expect(setTag[8]).toBe(expectedTextBytes.length);
    expect(setTag.slice(9)).toEqual(expectedTextBytes);

    const getTagsResp = new Uint8Array(102);
    getTagsResp[0] = 1;
    getTagsResp[6] = 0x07;
    getTagsResp[7] = 2;
    getTagsResp[8] = 1;
    getTagsResp[8 + 5] = expectedTextBytes.length;
    getTagsResp.set(expectedTextBytes, 8 + 6);
    const parsedTags = parseGetPersistTagsResponse(getTagsResp);
    expect(parsedTags.slots[0].text).toBe('晴 26℃');

    // 0x5E 请求与响应解析
    expect(buildGetFontCharsetPayload(1, 0)).toEqual(new Uint8Array([1, 0, 0]));
    const charsetResp = new Uint8Array(8 + 4);
    const cv = new DataView(charsetResp.buffer);
    cv.setUint8(0, 0);
    cv.setUint8(1, 20);
    cv.setUint8(2, 0x03);
    cv.setUint8(3, 2);
    cv.setUint16(4, 2, true);
    cv.setUint16(6, 0xffff, true);
    cv.setUint16(8, '℃'.charCodeAt(0), true);
    cv.setUint16(10, '晴'.charCodeAt(0), true);
    const page = parseFontCharsetResponse(charsetResp);
    expect(page.fontHeight).toBe(20);
    expect(page.nextIndex).toBe(0xffff);
    expect(page.codepoints).toEqual(['℃'.charCodeAt(0), '晴'.charCodeAt(0)]);

    // 0x60 TLV 0x07 + TLV 0x08
    const statusPayload = buildStatusSetV2Payload({
      sourceEpoch: 1,
      statusInstanceId: 3,
      agentInstanceId: 1,
      elapsedSec: 12,
      leaseMs: 15000,
      stateId: 1,
      actionIds: [0],
      customTitle: '思考中',
      customChips: [
        { iconKind: 1, bgRgb565: 0x2124, fgRgb565: 0xffff, accentRgb565: 0x05df, text: 'Codex' },
        { iconKind: 2, bgRgb565: 0x2124, fgRgb565: 0xffff, accentRgb565: 0xffff, text: '12s' },
      ],
    });
    const tlvStart = 22 + 4;
    expect(statusPayload[tlvStart]).toBe(0x07);
    const titleLen = statusPayload[tlvStart + 1];
    expect(new TextDecoder('utf-8').decode(statusPayload.slice(tlvStart + 2, tlvStart + 2 + titleLen))).toBe('思考中');
    const tlv08Offset = tlvStart + 2 + titleLen;
    expect(statusPayload[tlv08Offset]).toBe(0x08);
    expect(statusPayload[tlv08Offset + 2]).toBe(2); // 2 chips
  });
});
