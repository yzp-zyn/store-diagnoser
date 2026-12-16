/**
 * 本地开发服务器
 * 作用：静态文件服务 + 本地模拟 /api/interpret 接口
 * 运行：node server.js  或  npm run dev
 *
 * 需要先在项目根目录创建 .env 文件并写入 ZHIPU_API_KEY
 * （Node 20.6+ 支持 --env-file，这里手工解析，兼容性更好）
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { interpret, detectAnomaly, advise } from './lib/zhipu.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8765);

/* ---------- 读取 .env ---------- */
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  const raw = fs.readFileSync(envPath, 'utf8');
  raw.split(/\r?\n/).forEach(line => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const eq = trimmed.indexOf('=');
    if (eq === -1) return;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (key && process.env[key] === undefined) process.env[key] = val;
  });
  console.log('[env] 已加载 .env');
} else {
  console.log('[env] 未找到 .env，AI 解读将不可用（静态页面仍可访问）');
}

/* ---------- MIME ---------- */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.md': 'text/markdown; charset=utf-8'
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer'
};

/* ---------- 工具 ---------- */
function sendJSON(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...SECURITY_HEADERS
  });
  res.end(body);
}

/** 读取并解析 JSON 请求体 */
function readBody(req, limit = 1024 * 256) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > limit) {
        reject(new Error('请求体过大'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('请求体不是合法 JSON'));
      }
    });
    req.on('error', reject);
  });
}

/** 防目录穿越 */
function safeResolve(urlPath) {
  const decoded = decodeURIComponent(urlPath.split('?')[0]);
  const target = path.normalize(path.join(__dirname, decoded));
  if (!target.startsWith(__dirname)) return null;
  return target;
}

/* ---------- 服务 ---------- */
const server = http.createServer(async (req, res) => {
  const url = req.url || '/';

  /* API：AI 业务解读 */
  if (url.startsWith('/api/interpret')) {
    if (req.method !== 'POST') {
      sendJSON(res, 405, { ok: false, error: '仅支持 POST 请求' });
      return;
    }
    try {
      const body = await readBody(req);
      const started = Date.now();
      const stage = body.stage || 'full';
      const payload = body.payload || {};

      let text;
      if (stage === 'detect') {
        text = await detectAnomaly(payload);
      } else if (stage === 'advise') {
        text = await advise(payload, body.anomaly || '');
      } else {
        text = await interpret(payload);
      }
      console.log(`[ai] ${stage} 完成，耗时 ${Date.now() - started} ms`);
      sendJSON(res, 200, { ok: true, text });
    } catch (err) {
      const code = err.code || 'UNKNOWN';
      const status = code === 'NO_KEY' ? 503 : 502;
      const message =
        code === 'NO_KEY'
          ? '未配置 ZHIPU_API_KEY。请在项目根目录创建 .env 文件，写入 ZHIPU_API_KEY=你的密钥 后重启服务。'
          : err.message || 'AI 解读失败';
      console.error('[ai] 失败：', message);
      sendJSON(res, status, { ok: false, error: message, code });
    }
    return;
  }

  /* 静态文件 */
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendJSON(res, 405, { ok: false, error: '不支持的方法' });
    return;
  }

  let filePath = safeResolve(url);
  if (!filePath) {
    res.writeHead(400, SECURITY_HEADERS);
    res.end('Bad Request');
    return;
  }

  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }

  if (!fs.existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS });
    res.end('404 Not Found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME[ext] || 'application/octet-stream';
  const stat = fs.statSync(filePath);

  res.writeHead(200, {
    'Content-Type': mime,
    'Content-Length': stat.size,
    'Cache-Control': 'no-cache',
    ...SECURITY_HEADERS
  });

  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('');
  console.log('  门店加密诊断器 · 本地预览');
  console.log(`  → http://127.0.0.1:${PORT}`);
  console.log(`  AI 解读：${process.env.ZHIPU_API_KEY ? '已就绪' : '未配置 Key'}`);
  console.log('');
});
