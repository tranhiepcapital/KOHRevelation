import {
  damBaoBangCSDL,
  docCookiePhien,
  taoHeaderXoaCookie,
  traJson,
} from '../_lib/bao-mat.js';

export async function onRequestPost({ request, env }) {
  try {
    if (env?.DB) {
      await damBaoBangCSDL(env.DB);
      const token = docCookiePhien(request);
      if (token) {
        await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
      }
    }
  } catch {
    // Bỏ qua lỗi khi xoá phiên cũ, vẫn xoá cookie phía trình duyệt
  }
  return traJson({ ok: true }, 200, { 'set-cookie': taoHeaderXoaCookie(request) });
}
