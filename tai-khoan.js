// Mô-đun quản lý tài khoản và đồng bộ tiến độ lên máy chủ cho Koh Revelation
(() => {
  'use strict';

  const TEN_CHANG = [
    'Chặng 1/4 · Khu vườn Đài Thiên Văn',
    'Chặng 2/4 · Vết nứt Bảy Thế Giới',
    'Chặng 3/4 · Vũ trụ Ký ức',
    'Chặng 4/4 · Điện Điều Luật',
  ];

  const KHOA_DEM_CUC_BO = 'koh-revelation.tien-do-tam.v1';

  const $ = (id) => document.getElementById(id);

  let taiKhoanHienTai = null;
  let tienDoDaLuu = null;
  let coMayChuCSDL = true;
  let dangLuu = false;
  let boDemTuLuu = null;
  let daApDungTienDo = false;

  function dinhDangGio(isoStr) {
    if (!isoStr) return '';
    try {
      const d = new Date(isoStr);
      return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }

  function dinhDangThoiGianChoi(giay) {
    const tong = Math.max(0, Math.round(Number(giay) || 0));
    const phut = Math.floor(tong / 60);
    if (phut < 1) return `${tong} giây`;
    return `${phut} phút`;
  }

  function hienLoi(thongBao) {
    const el = $('accError');
    if (!el) return;
    el.textContent = thongBao || '';
    el.hidden = !thongBao;
  }

  function datTrangThaiDongBo(chuoi, laLoi = false) {
    const el = $('accSyncStatus');
    if (!el) return;
    el.textContent = chuoi;
    el.dataset.state = laLoi ? 'error' : 'ok';
  }

  function capNhatTomTatTienDo(td) {
    const el = $('accProgressSummary');
    if (!el) return;
    if (!td) {
      el.textContent = 'Chưa có bản lưu trên máy chủ — tiến độ sẽ tự động lưu khi bạn bắt đầu chơi.';
      return;
    }
    const chang = TEN_CHANG[td.stage] || `Chặng ${(td.stage || 0) + 1}/4`;
    const kyUc = Array.isArray(td.played) ? td.played.length : 0;
    const thoiLuong = dinhDangThoiGianChoi(td.playTime);
    const luc = td.updatedAt ? ` · Lưu lúc ${dinhDangGio(td.updatedAt)}` : '';
    el.textContent = `${chang} · ${kyUc} ký ức · ${thoiLuong}${luc}`;
  }

  function capNhatGiaoDienTaiKhoan() {
    const khungDangNhap = $('accLoggedOut');
    const khungDaDangNhap = $('accLoggedIn');
    const theHuyHieu = $('accBadge');
    const nutBatDau = $('begin');

    if (!khungDangNhap || !khungDaDangNhap) return;

    if (taiKhoanHienTai) {
      khungDangNhap.hidden = true;
      khungDaDangNhap.hidden = false;
      $('accDisplayName').textContent = taiKhoanHienTai.displayName;
      $('accUsername').textContent = `@${taiKhoanHienTai.username}`;
      capNhatTomTatTienDo(tienDoDaLuu);
      if (theHuyHieu) {
        theHuyHieu.textContent = `● ${taiKhoanHienTai.displayName}`;
        theHuyHieu.hidden = false;
      }
      if (nutBatDau && !globalThis.KOH_REVELATION?.isStarted?.()) {
        nutBatDau.textContent = tienDoDaLuu ? 'Tiếp tục hành trình' : 'Bắt đầu';
      }
    } else {
      khungDangNhap.hidden = false;
      khungDaDangNhap.hidden = true;
      if (theHuyHieu) theHuyHieu.hidden = true;
      if (nutBatDau && !globalThis.KOH_REVELATION?.isStarted?.()) {
        nutBatDau.textContent = 'Bắt đầu';
      }
    }
  }

  function apDungTienDoVaoGame(td) {
    if (!td || !globalThis.KOH_REVELATION?.applyProgress) return;
    globalThis.KOH_REVELATION.applyProgress(td);
    daApDungTienDo = true;
  }

  async function goiApi(duongDan, tuyChon = {}) {
    const phanHoi = await fetch(duongDan, {
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', ...(tuyChon.headers || {}) },
      ...tuyChon,
    });
    const duLieu = await phanHoi.json().catch(() => ({}));
    return { status: phanHoi.status, ok: phanHoi.ok, duLieu };
  }

  async function kiemTraPhienBanDau() {
    try {
      const { status, duLieu } = await goiApi('/api/phien', { method: 'GET' });
      if (status === 503 || duLieu.maLoi === 'CHUA_GAN_CSDL') {
        coMayChuCSDL = false;
        datTrangThaiDongBo('Chế độ ngoại tuyến (chưa gắn cơ sở dữ liệu D1 trên máy chủ)', true);
        return;
      }
      if (duLieu.ok && duLieu.daDangNhap && duLieu.taiKhoan) {
        taiKhoanHienTai = duLieu.taiKhoan;
        tienDoDaLuu = duLieu.tienDo || null;
        if (tienDoDaLuu) apDungTienDoVaoGame(tienDoDaLuu);
        datTrangThaiDongBo(
          tienDoDaLuu
            ? `Đã khôi phục tiến độ máy chủ (${dinhDangGio(tienDoDaLuu.updatedAt)})`
            : 'Đã kết nối máy chủ lưu tiến độ'
        );
        capNhatGiaoDienTaiKhoan();
        batDauTuDongLuu();
      } else {
        datTrangThaiDongBo('Đăng nhập để lưu tiến độ lên máy chủ đám mây');
      }
    } catch {
      coMayChuCSDL = false;
      datTrangThaiDongBo('Không kết nối được máy chủ — đang dùng chế độ chơi trực tiếp', true);
    }
  }

  async function luuTienDoLenMayChu(lyDo = 'tu-dong', dungKeepalive = false) {
    if (!globalThis.KOH_REVELATION?.getProgress) return false;
    const tienDo = globalThis.KOH_REVELATION.getProgress();

    // Luôn lưu đệm cục bộ để phòng mất kết nối đột ngột
    try {
      localStorage.setItem(KHOA_DEM_CUC_BO, JSON.stringify({ ...tienDo, savedAt: new Date().toISOString() }));
    } catch {}

    if (!taiKhoanHienTai || !coMayChuCSDL) return false;
    if (dangLuu && !dungKeepalive) return false;

    dangLuu = true;
    if (!dungKeepalive) datTrangThaiDongBo('Đang lưu lên máy chủ…');

    try {
      const phanHoi = await fetch('/api/tien-do', {
        method: 'POST',
        credentials: 'same-origin',
        keepalive: dungKeepalive,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(tienDo),
      });
      const duLieu = await phanHoi.json().catch(() => ({}));
      if (phanHoi.ok && duLieu.ok && duLieu.tienDo) {
        tienDoDaLuu = duLieu.tienDo;
        capNhatTomTatTienDo(tienDoDaLuu);
        const nhan = lyDo === 'thu-cong' ? 'Đã lưu thủ công lên máy chủ' : 'Đã tự động đồng bộ máy chủ';
        datTrangThaiDongBo(`${nhan} lúc ${dinhDangGio(tienDoDaLuu.updatedAt)}`);
        return true;
      }
      if (phanHoi.status === 401) {
        taiKhoanHienTai = null;
        capNhatGiaoDienTaiKhoan();
        hienLoi('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
      } else {
        datTrangThaiDongBo(duLieu.thongBao || 'Chưa đồng bộ được lên máy chủ', true);
      }
      return false;
    } catch {
      datTrangThaiDongBo('Mất kết nối tạm thời — đã lưu đệm trên trình duyệt', true);
      return false;
    } finally {
      dangLuu = false;
    }
  }

  function batDauTuDongLuu() {
    if (boDemTuLuu) clearInterval(boDemTuLuu);
    boDemTuLuu = setInterval(() => {
      if (taiKhoanHienTai && globalThis.KOH_REVELATION?.isStarted?.() && !globalThis.KOH_REVELATION?.isPaused?.()) {
        luuTienDoLenMayChu('dinh-ky');
      }
    }, 20000);
  }

  function ganSuKienGiaoDien() {
    const tabDangNhap = $('tabLogin');
    const tabDangKy = $('tabRegister');
    const formDangNhap = $('formLogin');
    const formDangKy = $('formRegister');

    function chonTab(laDangKy) {
      hienLoi('');
      tabDangNhap?.setAttribute('aria-selected', String(!laDangKy));
      tabDangKy?.setAttribute('aria-selected', String(laDangKy));
      if (formDangNhap) formDangNhap.hidden = laDangKy;
      if (formDangKy) formDangKy.hidden = !laDangKy;
    }

    tabDangNhap?.addEventListener('click', () => chonTab(false));
    tabDangKy?.addEventListener('click', () => chonTab(true));

    formDangNhap?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      hienLoi('');
      const nut = $('btnLoginSubmit');
      if (nut) nut.disabled = true;
      try {
        const username = $('loginUser').value.trim();
        const password = $('loginPass').value;
        const { ok, duLieu } = await goiApi('/api/dang-nhap', {
          method: 'POST',
          body: JSON.stringify({ username, password }),
        });
        if (!ok || !duLieu.ok) {
          hienLoi(duLieu.thongBao || 'Đăng nhập không thành công.');
          return;
        }
        taiKhoanHienTai = duLieu.taiKhoan;
        tienDoDaLuu = duLieu.tienDo || null;
        $('loginPass').value = '';
        if (tienDoDaLuu) {
          apDungTienDoVaoGame(tienDoDaLuu);
          datTrangThaiDongBo(`Đã tải tiến độ của ${taiKhoanHienTai.displayName}`);
        } else {
          datTrangThaiDongBo('Đăng nhập thành công — sẵn sàng lưu tiến độ');
        }
        capNhatGiaoDienTaiKhoan();
        batDauTuDongLuu();
      } catch {
        hienLoi('Không thể kết nối máy chủ đăng nhập.');
      } finally {
        if (nut) nut.disabled = false;
      }
    });

    formDangKy?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      hienLoi('');
      const nut = $('btnRegSubmit');
      if (nut) nut.disabled = true;
      try {
        const username = $('regUser').value.trim();
        const displayName = $('regDisplay').value.trim();
        const password = $('regPass').value;
        const { ok, duLieu } = await goiApi('/api/dang-ky', {
          method: 'POST',
          body: JSON.stringify({ username, displayName, password }),
        });
        if (!ok || !duLieu.ok) {
          hienLoi(duLieu.thongBao || 'Không thể tạo tài khoản.');
          return;
        }
        taiKhoanHienTai = duLieu.taiKhoan;
        tienDoDaLuu = null;
        $('regPass').value = '';
        capNhatGiaoDienTaiKhoan();
        batDauTuDongLuu();
        // Nếu người chơi đang chơi dở trước khi đăng ký, lưu ngay tiến độ hiện tại lên tài khoản mới
        if (globalThis.KOH_REVELATION?.isStarted?.()) {
          await luuTienDoLenMayChu('dang-ky');
        } else {
          datTrangThaiDongBo('Đã tạo tài khoản và kết nối máy chủ thành công');
        }
      } catch {
        hienLoi('Không thể kết nối máy chủ để đăng ký.');
      } finally {
        if (nut) nut.disabled = false;
      }
    });

    $('btnSaveNow')?.addEventListener('click', () => {
      luuTienDoLenMayChu('thu-cong');
    });

    $('btnResetProgress')?.addEventListener('click', async () => {
      if (!confirm('Bạn có chắc muốn đặt lại toàn bộ tiến độ về điểm xuất phát Chặng 1 không?')) return;
      globalThis.KOH_REVELATION?.resetProgress?.();
      if (taiKhoanHienTai && coMayChuCSDL) {
        try {
          await goiApi('/api/tien-do', { method: 'DELETE' });
          tienDoDaLuu = null;
          capNhatTomTatTienDo(null);
          datTrangThaiDongBo('Đã đặt lại tiến độ trên máy chủ');
        } catch {
          datTrangThaiDongBo('Đã đặt lại cục bộ nhưng chưa xoá được trên máy chủ', true);
        }
      }
    });

    $('btnLogout')?.addEventListener('click', async () => {
      if (globalThis.KOH_REVELATION?.isStarted?.()) {
        await luuTienDoLenMayChu('truoc-khi-dang-xuat');
      }
      try {
        await goiApi('/api/dang-xuat', { method: 'POST' });
      } catch {}
      taiKhoanHienTai = null;
      tienDoDaLuu = null;
      daApDungTienDo = false;
      if (boDemTuLuu) clearInterval(boDemTuLuu);
      capNhatGiaoDienTaiKhoan();
      datTrangThaiDongBo('Đã đăng xuất an toàn');
    });

    // Tự động lưu khi game chuyển chặng hoặc mở bảng cài đặt
    addEventListener('koh-revelation:thay-doi', () => {
      if (taiKhoanHienTai && globalThis.KOH_REVELATION?.isStarted?.()) {
        luuTienDoLenMayChu('su-kien');
      }
    });

    // Nếu game khởi tạo sau khi đã có tienDoDaLuu, áp dụng ngay
    addEventListener('koh-revelation:san-sang', () => {
      if (tienDoDaLuu && !daApDungTienDo) {
        apDungTienDoVaoGame(tienDoDaLuu);
      }
    });

    // Tự động lưu an toàn khi người dùng chuyển thẻ hoặc đóng trình duyệt
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && taiKhoanHienTai && globalThis.KOH_REVELATION?.isStarted?.()) {
        luuTienDoLenMayChu('an-trang', true);
      }
    });
    addEventListener('pagehide', () => {
      if (taiKhoanHienTai && globalThis.KOH_REVELATION?.isStarted?.()) {
        luuTienDoLenMayChu('dong-trang', true);
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      ganSuKienGiaoDien();
      kiemTraPhienBanDau();
    });
  } else {
    ganSuKienGiaoDien();
    kiemTraPhienBanDau();
  }
})();
