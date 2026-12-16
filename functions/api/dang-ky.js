import {
  bamMatKhau,
  baoLoiChuaGanCSDL,
  chuanHoaTenDangNhap,
  damBaoBangCSDL,
  kiemTraHopLeTenDangNhap,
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
      return traJson({ ok: false, thongBao: 'Dữ liệu gửi lên không hợp lệ.' }, 400);
    }

    const username = chuanHoaTenDangNhap(than.username);
    const displayName = String(than.displayName || '').trim() || username;
    const password = String(than.password || '');

    if (!kiemTraHopLeTenDangNhap(username)) {
      return traJson(
        { ok: false, thongBao: 'Tên đăng nhập dài 3–24 ký tự, chỉ gồm chữ thường không dấu, số và dấu gạch dưới (_).' },
        400
      );
    }
    if (displayName.length > 40) {
      return traJson({ ok: false, thongBao: 'Tên hiển thị tối đa 40 ký tự.' }, 400);
    }
    if (password.length < 6 || password.length > 100) {
      return traJson({ ok: false, thongBao: 'Mật khẩu cần từ 6 đến 100 ký tự.' }, 400);
    }

    const tonTai = await env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(username).first();
    if (tonTai) {
      return traJson({ ok: false, thongBao: 'Tên đăng nhập này đã được sử dụng.' }, 409);
    }

    const { hash, salt } = await bamMatKhau(password);
    const thoiDiem = new Date().toISOString();
    const ketQua = await env.DB.prepare(
      'INSERT INTO users (username, display_name, password_hash, password_salt, created_at) VALUES (?, ?, ?, ?, ?)'
    )
      .bind(username, displayName, hash, salt, thoiDiem)
      .run();

    const userId = ketQua.meta?.last_row_id;
    const token = await taoPhienDangNhap(env.DB, userId);

    return traJson(
      {
        ok: true,
        taiKhoan: { username, displayName, createdAt: thoiDiem },
        tienDo: null,
      },
      201,
      { 'set-cookie': taoHeaderDatCookie(token, request) }
    );
  } catch (loi) {
    return traJson({ ok: false, thongBao: 'Không thể tạo tài khoản lúc này: ' + loi.message }, 500);
  }
}
