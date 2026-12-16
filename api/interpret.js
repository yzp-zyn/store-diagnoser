import { interpret, detectAnomaly, advise } from '../lib/zhipu.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: '仅支持 POST 请求' });
    return;
  }

  try {
    const body = req.body || {};
    const stage = body.stage || 'full';
    const payload = body.payload || {};

    if (stage === 'detect') {
      const text = await detectAnomaly(payload);
      res.status(200).json({ ok: true, stage: 'detect', text });
      return;
    }

    if (stage === 'advise') {
      const text = await advise(payload, body.anomaly || '');
      res.status(200).json({ ok: true, stage: 'advise', text });
      return;
    }

    const text = await interpret(payload);
    res.status(200).json({ ok: true, stage: 'full', text });
  } catch (err) {
    const code = err.code || 'UNKNOWN';
    const status = code === 'NO_KEY' ? 503 : 502;
    const message =
      code === 'NO_KEY'
        ? '服务端未配置智谱 API Key。请在 .env 或 Vercel 环境变量中设置 ZHIPU_API_KEY 后重启/重新部署。'
        : err.message || 'AI 解读失败';
    res.status(status).json({ ok: false, error: message, code });
  }
}