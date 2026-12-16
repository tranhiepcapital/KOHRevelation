import {
  baoLoiChuaGanCSDL,
  damBaoBangCSDL,
  layNguoiDungTuPhien,
  layTienDoNguoiDung,
  traJson,
} from '../_lib/bao-mat.js';

export async function onRequestGet({ request, env }) {
  if (!env?.DB) return baoLoiChuaGanCSDL();
  try {
    await damBaoBangCSDL(env.DB);
    const nguoiDung = await layNguoiDungTuPhien(env.DB, request);
    if (!nguoiDung) {
      return traJson({ ok: true, daDangNhap: false, taiKhoan: null, tienDo: null });
    }
    const tienDo = await layTienDoNguoiDung(env.DB, nguoiDung.id);
    return traJson({
      ok: true,
      daDangNhap: true,
      taiKhoan: {
        username: nguoiDung.username,
        displayName: nguoiDung.displayName,
        createdAt: nguoiDung.createdAt,
      },
      tienDo,
    });
  } catch (loi) {
    return traJson({ ok: false, thongBao: 'Không thể kiểm tra phiên đăng nhập: ' + loi.message }, 500);
  }
}
