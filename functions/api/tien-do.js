import {
  baoLoiChuaGanCSDL,
  damBaoBangCSDL,
  lamSachTienDo,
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
      return traJson({ ok: false, thongBao: 'Bạn cần đăng nhập để tải tiến độ.' }, 401);
    }
    const tienDo = await layTienDoNguoiDung(env.DB, nguoiDung.id);
    return traJson({ ok: true, tienDo });
  } catch (loi) {
    return traJson({ ok: false, thongBao: 'Lỗi tải tiến độ: ' + loi.message }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  if (!env?.DB) return baoLoiChuaGanCSDL();
  try {
    await damBaoBangCSDL(env.DB);
    const nguoiDung = await layNguoiDungTuPhien(env.DB, request);
    if (!nguoiDung) {
      return traJson({ ok: false, thongBao: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' }, 401);
    }

    const than = await request.json().catch(() => null);
    const tienDoSach = lamSachTienDo(than);
    if (!tienDoSach) {
      return traJson({ ok: false, thongBao: 'Dữ liệu tiến độ không hợp lệ.' }, 400);
    }

    const updatedAt = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO saves (user_id, stage, progress_json, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         stage = excluded.stage,
         progress_json = excluded.progress_json,
         updated_at = excluded.updated_at`
    )
      .bind(nguoiDung.id, tienDoSach.stage, JSON.stringify(tienDoSach), updatedAt)
      .run();

    return traJson({ ok: true, tienDo: { ...tienDoSach, updatedAt } });
  } catch (loi) {
    return traJson({ ok: false, thongBao: 'Không thể lưu tiến độ lên máy chủ: ' + loi.message }, 500);
  }
}

export async function onRequestDelete({ request, env }) {
  if (!env?.DB) return baoLoiChuaGanCSDL();
  try {
    await damBaoBangCSDL(env.DB);
    const nguoiDung = await layNguoiDungTuPhien(env.DB, request);
    if (!nguoiDung) {
      return traJson({ ok: false, thongBao: 'Bạn cần đăng nhập để đặt lại tiến độ.' }, 401);
    }
    await env.DB.prepare('DELETE FROM saves WHERE user_id = ?').bind(nguoiDung.id).run();
    return traJson({ ok: true });
  } catch (loi) {
    return traJson({ ok: false, thongBao: 'Không thể xoá tiến độ: ' + loi.message }, 500);
  }
}
