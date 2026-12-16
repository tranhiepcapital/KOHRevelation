import {
  baoLoiChuaGanCSDL,
  chuanHoaTenDangNhap,
  damBaoBangCSDL,
  kiemTraMatKhau,
  layTienDoNguoiDung,
  taoHeaderDatCookie,
  taoPhienDangNhap,
  traJson,
} from '../_lib/bao-mat.js';

export async function onRequestPost({ request, env }) {
  if (!env?.DB) return baoLoiChuaGanCSDL();
  try {
    await damBaoBangCSDL(env.DB);
    const than = await request.json().catch(() => null);
    if (!than) {
      return traJson({ ok: false, thongBao: 'Dữ liệu đăng nhập không hợp lệ.' }, 400);
    }

    const username = chuanHoaTenDangNhap(than.username);
    const password = String(than.password || '');

    if (!username || !password) {
      return traJson({ ok: false, thongBao: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.' }, 400);
    }

    const nguoiDung = await env.DB.prepare(
      'SELECT id, username, display_name, password_hash, password_salt, created_at FROM users WHERE username = ?'
    )
      .bind(username)
      .first();

    if (!nguoiDung) {
      return traJson({ ok: false, thongBao: 'Tên đăng nhập hoặc mật khẩu chưa chính xác.' }, 401);
    }

    const khop = await kiemTraMatKhau(password, nguoiDung.password_hash, nguoiDung.password_salt);
    if (!khop) {
      return traJson({ ok: false, thongBao: 'Tên đăng nhập hoặc mật khẩu chưa chính xác.' }, 401);
    }

    const token = await taoPhienDangNhap(env.DB, nguoiDung.id);
    const tienDo = await layTienDoNguoiDung(env.DB, nguoiDung.id);

    return traJson(
      {
        ok: true,
        taiKhoan: {
          username: nguoiDung.username,
          displayName: nguoiDung.display_name,
          createdAt: nguoiDung.created_at,
        },
        tienDo,
      },
      200,
      { 'set-cookie': taoHeaderDatCookie(token, request) }
    );
  } catch (loi) {
    return traJson({ ok: false, thongBao: 'Không thể đăng nhập lúc này: ' + loi.message }, 500);
  }
}
