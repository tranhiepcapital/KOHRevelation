import { damBaoBangCSDL, traJson } from '../_lib/bao-mat.js';

export async function onRequestGet({ env }) {
  if (!env?.DB) {
    return traJson({
      ok: true,
      coMayChu: true,
      coCSDL: false,
      thongBao: 'Máy chủ hoạt động nhưng chưa gắn cơ sở dữ liệu D1 (biến DB).',
    });
  }
  try {
    await damBaoBangCSDL(env.DB);
    return traJson({
      ok: true,
      coMayChu: true,
      coCSDL: true,
      thongBao: 'Máy chủ Koh Revelation và cơ sở dữ liệu D1 đang hoạt động ổn định.',
    });
  } catch (loi) {
    return traJson(
      { ok: false, coMayChu: true, coCSDL: false, thongBao: 'Lỗi kết nối cơ sở dữ liệu: ' + loi.message },
      500
    );
  }
}
