#!/usr/bin/env node
// Máy chủ chạy cục bộ cho Koh Revelation (tương thích hoàn toàn với Cloudflare Pages Functions + D1)
// Dùng trực tiếp các tệp trong functions/api/*.js và SQLite tích hợp sẵn của Node.js 22.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

import * as apiSucKhoe from './functions/api/suc-khoe.js';
import * as apiDangKy from './functions/api/dang-ky.js';
import * as apiDangNhap from './functions/api/dang-nhap.js';
import * as apiDangXuat from './functions/api/dang-xuat.js';
import * as apiPhien from './functions/api/phien.js';
import * as apiTienDo from './functions/api/tien-do.js';

const THU_MUC_GOC = path.dirname(fileURLToPath(import.meta.url));
const CONG = Number(process.env.PORT || 8788);
const DIA_CHI = process.env.HOST || '127.0.0.1';

// Khởi tạo tệp SQLite cục bộ mô phỏng Cloudflare D1
const thuMucDuLieu = path.join(THU_MUC_GOC, '.du-lieu-cuc-bo');
fs.mkdirSync(thuMucDuLieu, { recursive: true });
const sqlite = new DatabaseSync(path.join(thuMucDuLieu, 'koh-revelation.sqlite'));
sqlite.exec('PRAGMA foreign_keys = ON;');

function taoBoChuyenDoiD1(db) {
  return {
    prepare(sql) {
      let thamSo = [];
      const cauLenh = {
        bind(...args) {
          thamSo = args;
          return cauLenh;
        },
        async first() {
          const stmt = db.prepare(sql);
          return stmt.get(...thamSo) ?? null;
        },
        async all() {
          const stmt = db.prepare(sql);
          return { results: stmt.all(...thamSo) };
        },
        async run() {
          const stmt = db.prepare(sql);
          const kq = stmt.run(...thamSo);
          return {
            success: true,
            meta: {
              last_row_id: Number(kq.lastInsertRowid || 0),
              changes: Number(kq.changes || 0),
            },
          };
        },
        _execRaw() {
          const stmt = db.prepare(sql);
          return stmt.run(...thamSo);
        },
      };
      return cauLenh;
    },
    async batch(danhSach) {
      const ketQua = [];
      for (const item of danhSach) {
        ketQua.push(await item.run());
      }
      return ketQua;
    },
  };
}

const env = { DB: taoBoChuyenDoiD1(sqlite) };

const TUYEN_API = {
  '/api/suc-khoe': apiSucKhoe,
  '/api/dang-ky': apiDangKy,
  '/api/dang-nhap': apiDangNhap,
  '/api/dang-xuat': apiDangXuat,
  '/api/phien': apiPhien,
  '/api/tien-do': apiTienDo,
};

const LOAI_NOI_DUNG = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.ico': 'image/x-icon',
};

async function docThanYeuCau(req) {
  if (req.method === 'GET' || req.method === 'HEAD') return undefined;
  const mang = [];
  for await (const chunk of req) mang.push(chunk);
  return Buffer.concat(mang);
}

const mayChu = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url || '/', `http://${req.headers.host || `${DIA_CHI}:${CONG}`}`);
    const duongDan = decodeURIComponent(urlObj.pathname);

    // 1. Xử lý các tuyến API giống Cloudflare Pages Functions
    if (TUYEN_API[duongDan]) {
      const mod = TUYEN_API[duongDan];
      const tenHam =
        req.method === 'GET'
          ? 'onRequestGet'
          : req.method === 'POST'
          ? 'onRequestPost'
          : req.method === 'DELETE'
          ? 'onRequestDelete'
          : null;
      const ham = (tenHam && mod[tenHam]) || mod.onRequest;
      if (!ham) {
        res.writeHead(405, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, thongBao: 'Phương thức không được hỗ trợ.' }));
        return;
      }

      const body = await docThanYeuCau(req);
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (Array.isArray(v)) v.forEach((x) => headers.append(k, x));
        else if (v !== undefined) headers.set(k, v);
      }

      const webReq = new Request(urlObj.toString(), {
        method: req.method,
        headers,
        body,
      });

      const webRes = await ham({ request: webReq, env });
      const resHeaders = {};
      webRes.headers.forEach((v, k) => {
        resHeaders[k] = v;
      });
      res.writeHead(webRes.status, resHeaders);
      const buf = Buffer.from(await webRes.arrayBuffer());
      res.end(buf);
      return;
    }

    // 2. Phục vụ tệp tĩnh (chặn truy cập thư mục nội bộ)
    const tepYeuCau = duongDan === '/' ? '/index.html' : duongDan;
    const tepTuyetDoi = path.resolve(THU_MUC_GOC, '.' + tepYeuCau);
    if (
      !tepTuyetDoi.startsWith(THU_MUC_GOC) ||
      tepYeuCau.startsWith('/functions/') ||
      tepYeuCau.startsWith('/.du-lieu-cuc-bo') ||
      tepYeuCau.startsWith('/.git') ||
      tepYeuCau === '/server.mjs' ||
      tepYeuCau === '/schema.sql' ||
      tepYeuCau === '/wrangler.toml'
    ) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Không được phép truy cập.');
      return;
    }

    if (!fs.existsSync(tepTuyetDoi) || fs.statSync(tepTuyetDoi).isDirectory()) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Không tìm thấy tệp.');
      return;
    }

    const duoi = path.extname(tepTuyetDoi).toLowerCase();
    const stat = fs.statSync(tepTuyetDoi);
    res.writeHead(200, {
      'content-type': LOAI_NOI_DUNG[duoi] || 'application/octet-stream',
      'content-length': stat.size,
      'cache-control': duoi === '.html' || duoi === '.js' ? 'no-cache' : 'public, max-age=3600',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(tepTuyetDoi).pipe(res);
  } catch (loi) {
    res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, thongBao: 'Lỗi máy chủ cục bộ: ' + loi.message }));
  }
});

mayChu.listen(CONG, DIA_CHI, () => {
  console.log(`Koh Revelation đang chạy tại http://${DIA_CHI}:${CONG}`);
});
