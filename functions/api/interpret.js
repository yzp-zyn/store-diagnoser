/**
 * Cloudflare Pages Function
 * 路由：/api/interpret
 * 与 api/interpret.js（Vercel 版）功能一致，仅运行时写法不同。
 */

import { interpret, detectAnomaly, advise } from '../../lib/zhipu.js';

/** 统一 JSON 响应 */
function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' }
  });
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method !== 'POST') {
    return json({ ok: false, error: '仅支持 POST 请求' }, 405);
  }

  // Cloudflare 用 env 传环境变量，显式交给 zhipu.js
  const opts = {
    apiKey: env.ZHIPU_API_KEY,
    model: env.ZHIPU_MODEL
  };

  try {
    const body = await request.json();
    const stage = body.stage || 'full';
    const payload = body.payload || {};

    if (stage === 'detect') {
      const text = await detectAnomaly(payload, opts);
      return json({ ok: true, stage, text });
    }

    if (stage === 'advise') {
      const text = await advise(payload, body.anomaly || '', opts);
      return json({ ok: true, stage, text });
    }

    const text = await interpret(payload, opts);
    return json({ ok: true, stage: 'full', text });
  } catch (err) {
    const code = err.code || 'UNKNOWN';
    const status = code === 'NO_KEY' ? 503 : 502;
    const message = code === 'NO_KEY'
      ? '服务端未配置智谱 API Key。请在 Cloudflare Pages 的环境变量中设置 ZHIPU_API_KEY 后重新部署。'
      : (err.message || 'AI 解读失败');
    return json({ ok: false, error: message, code }, status);
  }
}
