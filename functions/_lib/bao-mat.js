// Thư viện bảo mật, quản lý phiên đăng nhập và khởi tạo bảng D1 cho Koh Revelation

const TEN_COOKIE = 'koh_rev_phien';
const THOI_HAN_PHIEN_MS = 30 * 24 * 60 * 60 * 1000; // 30 ngày
const SO_VONG_PBKDF2 = 100000;

let daKhoiTaoBang = false;

/**
 * Tự động khởi tạo 3 bảng (users, sessions, saves) trong Cloudflare D1
 * nếu cơ sở dữ liệu còn trống, giúp triển khai không cần chạy SQL thủ công.
 */
export async function damBaoBangCSDL(db) {
  if (!db) {
    throw new Error('CHUA_GAN_CSDL');
  }
  if (daKhoiTaoBang) return;

  await db.batch([
    db.prepare(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        password_salt TEXT NOT NULL,
        created_at TEXT NOT NULL
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at)'),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS saves (
        user_id INTEGER PRIMARY KEY,
        stage INTEGER NOT NULL DEFAULT 0,
        progress_json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `),
  ]);

  daKhoiTaoBang = true;
}

export function traJson(duLieu, maTrangThai = 200, tieuDeThem = {}) {
  return new Response(JSON.stringify(duLieu), {
    status: maTrangThai,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...tieuDeThem,
    },
  });
}

export function baoLoiChuaGanCSDL() {
  return traJson(
    {
      ok: false,
      maLoi: 'CHUA_GAN_CSDL',
      thongBao:
        'Máy chủ chưa được gắn cơ sở dữ liệu D1 (tên biến ràng buộc: DB) trên Cloudflare Pages.',
    },
    503
  );
}

function bytesSangHex(mangByte) {
  return Array.from(mangByte, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexSangBytes(chuoiHex) {
  const ketQua = new Uint8Array(chuoiHex.length / 2);
  for (let i = 0; i < ketQua.length; i++) {
    ketQua[i] = parseInt(chuoiHex.slice(i * 2, i * 2 + 2), 16);
  }
  return ketQua;
}

export function taoChuoiNgauNhienHex(soByte = 32) {
  const mang = new Uint8Array(soByte);
  crypto.getRandomValues(mang);
  return bytesSangHex(mang);
}

/**
 * Băm mật khẩu bằng PBKDF2-SHA256 kèm muối ngẫu nhiên.
 */
export async function bamMatKhau(matKhau, muoiHex = taoChuoiNgauNhienHex(16)) {
  const maHoa = new TextEncoder();
  const khoaGoc = await crypto.subtle.importKey(
    'raw',
    maHoa.encode(matKhau),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bitBam = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexSangBytes(muoiHex),
      iterations: SO_VONG_PBKDF2,
      hash: 'SHA-256',
    },
    khoaGoc,
    256
  );
  return {
    hash: bytesSangHex(new Uint8Array(bitBam)),
    salt: muoiHex,
  };
}

/**
 * So sánh chuỗi băm hằng thời gian để chống tấn công đo thời gian.
 */
export async function kiemTraMatKhau(matKhau, hashLuu, muoiHex) {
  const { hash } = await bamMatKhau(matKhau, muoiHex);
  if (hash.length !== hashLuu.length) return false;
  let khacBiet = 0;
  for (let i = 0; i < hash.length; i++) {
    khacBiet |= hash.charCodeAt(i) ^ hashLuu.charCodeAt(i);
  }
  return khacBiet === 0;
}

export function chuanHoaTenDangNhap(giaTri) {
  return String(giaTri || '').trim().toLowerCase();
}

export function kiemTraHopLeTenDangNhap(tenDangNhap) {
  return /^[a-z0-9_]{3,24}$/.test(tenDangNhap);
}

export function docCookiePhien(request) {
  const chuoiCookie = request.headers.get('cookie') || '';
  for (const phan of chuoiCookie.split(';')) {
    const [ten, ...giaTri] = phan.trim().split('=');
    if (ten === TEN_COOKIE) {
      return decodeURIComponent(giaTri.join('='));
    }
  }
  return null;
}

export function taoHeaderDatCookie(token, request) {
  const laHttps = new URL(request.url).protocol === 'https:';
  const maxAge = Math.floor(THOI_HAN_PHIEN_MS / 1000);
  const coBaoMat = laHttps ? '; Secure' : '';
  return `${TEN_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${coBaoMat}`;
}

export function taoHeaderXoaCookie(request) {
  const laHttps = new URL(request.url).protocol === 'https:';
  const coBaoMat = laHttps ? '; Secure' : '';
  return `${TEN_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${coBaoMat}`;
}

export async function taoPhienDangNhap(db, userId) {
  const token = taoChuoiNgauNhienHex(32);
  const bayGio = Date.now();
  const hetHan = bayGio + THOI_HAN_PHIEN_MS;
  await db
    .prepare('INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
    .bind(token, userId, hetHan, new Date(bayGio).toISOString())
    .run();
  return token;
}

export async function layNguoiDungTuPhien(db, request) {
  const token = docCookiePhien(request);
  if (!token) return null;

  const bayGio = Date.now();
  const dong = await db
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.created_at, s.token, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .bind(token)
    .first();

  if (!dong) return null;
  if (dong.expires_at <= bayGio) {
    await db.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
    return null;
  }

  return {
    id: dong.id,
    username: dong.username,
    displayName: dong.display_name,
    createdAt: dong.created_at,
    token: dong.token,
  };
}

export async function layTienDoNguoiDung(db, userId) {
  const dong = await db
    .prepare('SELECT stage, progress_json, updated_at FROM saves WHERE user_id = ?')
    .bind(userId)
    .first();
  if (!dong) return null;
  try {
    return {
      ...JSON.parse(dong.progress_json),
      stage: Number.isInteger(dong.stage) ? dong.stage : 0,
      updatedAt: dong.updated_at,
    };
  } catch {
    return null;
  }
}

export function lamSachTienDo(duLieu) {
  if (!duLieu || typeof duLieu !== 'object') return null;
  const stage = Number.isInteger(duLieu.stage) && duLieu.stage >= 0 && duLieu.stage <= 3 ? duLieu.stage : 0;
  const x = Number.isFinite(duLieu.x) ? Number(duLieu.x.toFixed(3)) : 0;
  const y = Number.isFinite(duLieu.y) ? Number(duLieu.y.toFixed(3)) : 1.54;
  const z = Number.isFinite(duLieu.z) ? Number(duLieu.z.toFixed(3)) : 13.85;
  const yaw = Number.isFinite(duLieu.yaw) ? Number(duLieu.yaw.toFixed(4)) : -0.012;
  const pitch = Number.isFinite(duLieu.pitch) ? Number(duLieu.pitch.toFixed(4)) : 0.19;
  const layer = Number.isInteger(duLieu.layer) && duLieu.layer >= 0 && duLieu.layer <= 2 ? duLieu.layer : 0;
  const playTime = Number.isFinite(duLieu.playTime) && duLieu.playTime >= 0 ? Math.round(duLieu.playTime) : 0;
  const played = Array.isArray(duLieu.played)
    ? [...new Set(duLieu.played.filter((v) => typeof v === 'string' && v.length <= 64))].slice(0, 64)
    : [];
  const quality = ['low', 'mid', 'high', 'ultra'].includes(duLieu.quality) ? duLieu.quality : 'high';
  const muted = Boolean(duLieu.muted);
  const amLuong = duLieu.volume && typeof duLieu.volume === 'object' ? duLieu.volume : {};
  const gioiHan = (n) => (Number.isFinite(n) ? Math.max(0, Math.min(1, Number(n.toFixed(2)))) : 1);

  return {
    stage,
    x,
    y,
    z,
    yaw,
    pitch,
    layer,
    played,
    playTime,
    quality,
    muted,
    volume: {
      master: gioiHan(amLuong.master),
      music: gioiHan(amLuong.music),
      effects: gioiHan(amLuong.effects),
    },
  };
}
