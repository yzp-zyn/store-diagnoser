/**
 * 智谱 GLM 调用封装
 * 供 Cloudflare Pages Function（functions/api/interpret.js）与本地开发服务器（server.js）共用
 */

const ZHIPU_ENDPOINT = 'https://open.bigmodel.cn/api/paas/v4/chat/completions';

/* 运行时配置：本地服务器走 process.env；Cloudflare Workers 无 process，由调用方显式传入 */
const ENV = (typeof process !== 'undefined' && process.env) ? process.env : {};
const DEFAULT_MODEL = ENV.ZHIPU_MODEL || 'glm-4-flash';

/** 解析调用参数：显式传入优先，其次读环境变量 */
function resolveConfig(opts = {}) {
  return {
    apiKey: opts.apiKey || ENV.ZHIPU_API_KEY || '',
    model: opts.model || DEFAULT_MODEL
  };
}

const SYSTEM_PROMPT = `你是连锁零售的空间分析师，专长是门店网络的自蚕食诊断。

【输出结构】
先给结论，再给依据，最后给动作。语言克制、具体、可执行，不说空话套话。

【数据纪律】
1. 只能使用提供的【事实】作答，不得引入外部知识或经验常识。
2. 数据中没有的字段（租金、面积、坪效、销售额、堂食/外卖比例、员工数、营业时间），一律不得假设或估算。
3. 需要用到缺失数据时，直接写「缺少该项数据」，不要用推测填补。
4. 不得提出依赖缺失数据的动作建议（例如「提高外卖比例」「减少堂食面积」）。

【因果纪律】
1. 不得在事实之间建立未给出的因果关系。
2. 客流流失只发生在关店时，不发生在维持现状时。不关店的代价是效率与成本问题，不是客流问题。`;

/* 【不要删除】异常识别专用：只提供数据事实，不含输出格式指令 */
/* 【不要删除】异常识别专用：只提供数据事实，不含输出格式指令 */

function buildCompactFacts(payload) {
  const {
    brand,
    stores = [],
    density = 0,
    minPair = null,
    minPairNames = [],
    closeRank = [],
    competitorCount = null
  } = payload || {};
  const lines = [];
  lines.push(`【事实】品牌：${brand}`);
  lines.push(`【事实】门店数：${stores.length} 家；密度：${density.toFixed(2)} 家/平方公里`);
  if (competitorCount !== null) lines.push(`【事实】圈内其他咖啡店：${competitorCount} 家`);
  if (payload.densityLevel) lines.push(`【事实】密度分级：${payload.densityLevel.label}`);
  if (payload.strategy) lines.push(`【事实】综合策略：${payload.strategy.label}`);
  if (minPair !== null) {
    const tier = minPair < 100 ? '属极高风险档（铺位级加密）'
      : minPair < 300 ? '属高风险档（同一客流池）'
      : '属正常覆盖';
    const who = minPairNames.length === 2
      ? `${minPairNames[0]} 与 ${minPairNames[1]} 之间`
      : '';
    lines.push(`【事实】最近间距：${who}相距 ${Math.round(minPair)} 米 —— ${tier}`);
  }

  if (Array.isArray(closeRank) && closeRank.length) {
    const sorted = [...closeRank].sort((a, b) => a.lossRate - b.lossRate);
    lines.push('【事实】各店关闭后客流流失率（从低到高）：');
    sorted.forEach((c, i) => {
      const who = c.topReceiver ? `；主要流向 ${c.topReceiver.name}` : '';
      lines.push(`  ${i + 1}. ${c.name}：流失 ${(c.lossRate * 100).toFixed(1)}%${who}`);
    });
      // 结论统一来自 core.js 的 redundancy，此处不再二次判断
    if (payload.redundancy) {
      lines.push(`【算法判定】网络状态：${payload.redundancy.label}`);
      lines.push(`【算法判定】依据：${payload.redundancy.advice}`);
    }
    if (payload.strategy) {
      lines.push(`【算法判定】综合策略：${payload.strategy.label} —— ${payload.strategy.advice}`);
    }
}
  return lines.join('\n');
}

/** 把前端传来的诊断数据组织成给模型的事实清单 */
export function buildUserPrompt(payload) {
  const {
    brand = '某品牌',
    center = [],
    radius = 0,
    stores = [],
    competitorCount = null,
    density = 0,
    minPair = null,
    minPairNames = [],
    avgPair = null,
    maxPair = null,
    verdict = {}
  } = payload || {};

  const lines = [];
  lines.push(`【诊断对象】品牌：${brand}`);
  if (Array.isArray(center) && center.length === 2) {
    lines.push(`分析中心坐标：${center[0].toFixed(5)}, ${center[1].toFixed(5)}`);
  }
  lines.push(`分析半径：${radius} 米`);
  lines.push('');

  lines.push('【网络规模】');
  lines.push(`- 同品牌门店：${stores.length} 家`);
  if (competitorCount !== null && competitorCount !== undefined) {
    lines.push(`- 半径内其他咖啡店：${competitorCount} 家`);
  }
  lines.push(`- 门店密度：${density.toFixed(2)} 家/平方公里`);
  lines.push('');

  if (minPair !== null) {
    lines.push('【间距结构】');
    lines.push(`- 最近两店间距：${Math.round(minPair)} 米（${minPairNames.join(' ↔ ')}）`);
    if (avgPair !== null) lines.push(`- 平均两两间距：${Math.round(avgPair)} 米`);
    if (maxPair !== null) lines.push(`- 网络总跨度：${Math.round(maxPair)} 米`);
    lines.push('');
  }

  lines.push('【逐店分级】');
  stores.slice(0, 20).forEach((s, i) => {
    const nearest = Number.isFinite(s.nearest) ? `${Math.round(s.nearest)} 米` : '无其他门店';
    lines.push(
      `${i + 1}. ${s.name}｜最近同品牌门店距离 ${nearest}｜判定：${s.grade ? s.grade.label : '未知'}` +
      (s.grade && s.grade.rule ? `（${s.grade.rule}）` : '')
    );
  });
  lines.push('');

  if (verdict && verdict.label) {
    lines.push(`【系统规则判定】${verdict.label} / ${verdict.rule || ''}`);
  }
    // 密度与综合策略（来自 core.js，此处只格式化）
  if (payload.densityLevel) {
    lines.push(`【密度分级】${payload.densityLevel.label}（${density.toFixed(2)} 家/平方公里）`);
  }
  if (payload.strategy) {
    lines.push(`【综合策略】${payload.strategy.label} —— ${payload.strategy.advice}`);
  }

  // 关店模拟结果
  if (Array.isArray(payload.closeRank) && payload.closeRank.length > 1) {
    lines.push('');
    lines.push('【关店模拟：关掉每家店后的客流流失率（已按流失率从低到高排序）】');
    const sorted = [...payload.closeRank].sort((a, b) => a.lossRate - b.lossRate);
    sorted.forEach((c, i) => {
      const receiver = c.topReceiver
        ? `，主要流向 ${c.topReceiver.name}（${(c.topReceiver.share * 100).toFixed(0)}%）`
        : '';
      const mark = (i === 0 && payload.redundancy && payload.redundancy.level === 'high')
        ? ' ★算法判定可关闭'
        : '';
      lines.push(`${i + 1}. ${c.name}｜关掉后流失 ${(c.lossRate * 100).toFixed(1)}%${receiver}${mark}`);
    });
    const best = sorted[0];
    const worst = sorted[sorted.length - 1];
    lines.push('');

    // 判定结论来自计算层，此处只做格式化，不做二次判断
    if (payload.redundancy) {
      lines.push('【算法层判定】');
      lines.push(`· 网络状态：${payload.redundancy.label}`);
      lines.push(`· 判定依据：${payload.redundancy.advice}`);
      lines.push(`· 最低流失率：${(best.lossRate * 100).toFixed(1)}%（${best.name}）`);
      lines.push(`· 最高流失率：${(worst.lossRate * 100).toFixed(1)}%（${worst.name}）`);
    } else {
      lines.push('【算法层判定】未提供');
    }
  }

  lines.push('');
  lines.push('【作答要求】');
  lines.push('写一段 250 字以内的解读，分三小段，不要使用任何列表符号、编号或括号分类。');
  lines.push('');
  lines.push('第一段：用一句话概括这个门店网络的结构特征，同时提及间距与密度两个维度。');
  lines.push('第二段：先原样复述【综合策略】与【网络状态】，再解释为什么得出这个结论。');
  lines.push('       下列约束必须遵守，违反任意一条即视为错误：');
  lines.push('       · 若【综合策略】不是「过度加密」，全文不得出现"建议关闭某家店"；');
  lines.push('       · 若【网络状态】不是「存在冗余门店」，同样不得建议关闭；');
  lines.push('       · 若【综合策略】为「覆盖不足」，只能建议加密，不得建议关店；');
  lines.push('       · 若【网络状态】为「网络健康」，直接说明健康，不得编造"间距过近""分布密集"等问题。');
  lines.push('第三段：一句话，说明接下来最该注意什么。');
  return lines.join('\n');
}
/* 第一步：异常识别 —— 只看数据，指出最反常的一条 */
export async function detectAnomaly(payload, opts = {}) {
  const { apiKey, model } = resolveConfig(opts);
  if (!apiKey) {
    const err = new Error('服务端未配置 ZHIPU_API_KEY');
    err.code = 'NO_KEY';
    throw err;
  }

  const facts = buildCompactFacts(payload);
  const body = {
    model,
    messages: [
    {
        role: 'system',
        content: '你是零售空间分析师。你只能引用给定的【事实】，禁止推断【事实】中不存在的关系，禁止编造因果关系（例如"流失率随间距增大而降低"这类未给出的规律）。只输出一句话，不超过 45 字，不分点、不编号、不加标题。'
      },
            {
        role: 'user',
        content: facts + `
        【任务】用一句话概括这个门店网络最显著的结构特征。若网络健康或有冗余度判定，直接采用该判定，不得编造问题。
        【硬性要求】
        1. 必须写出具体店名（如"天河又一城店与中怡广百店"），禁止只说"三家门店""最近的两家"。
        2. 必须写出具体数字（间距多少米、流失率差几个百分点）。
        3. 句式必须是「现象，说明含义」，用逗号连接。
        4. 只输出一句话，不超过 50 字，不要分点。
        5. 不解释原因，只陈述状态和含义。`
        }
        ],
    temperature: 0.1,
    max_tokens: 200,
    stream: false
  };

  const resp = await fetch(ZHIPU_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify(body)
  });

  if (!resp.ok) {
    const t = await resp.text().catch(() => '');
    const err = new Error(`异常识别失败 ${resp.status}：${t.slice(0, 200)}`);
    err.code = 'UPSTREAM';
    throw err;
  }

  const data = await resp.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) {
    const err = new Error('异常识别返回为空');
    err.code = 'EMPTY';
    throw err;
  }
  return text.trim();
}

/* 第二步：处置建议 —— 基于异常结论生成动作 */
export async function advise(payload, anomaly, opts = {}) {
  const { apiKey, model } = resolveConfig(opts);
  if (!apiKey) {
    const err = new Error('服务端未配置 ZHIPU_API_KEY');
    err.code = 'NO_KEY';
    throw err;
  }

  const facts = buildUserPrompt(payload);
  const body = {
    model,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      {
        role: 'user',
        content: `${facts}
        已识别的核心异常：${anomaly}
        请结合这条异常完成上述解读。`
      }
    ],
    temperature: 0.3,
    max_tokens: 800,
    stream: false
  };

  const resp = await fetch(ZHIPU_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify(body)
  });

  if (!resp.ok) {
    const t = await resp.text().catch(() => '');
    const err = new Error(`建议生成失败 ${resp.status}：${t.slice(0, 200)}`);
    err.code = 'UPSTREAM';
    throw err;
  }

  const data = await resp.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) {
    const err = new Error('建议生成返回为空');
    err.code = 'EMPTY';
    throw err;
  }
  return text.trim();
}
/**
 * 调用智谱 GLM
 * @param {object} payload 前端传来的诊断数据
 * @returns {Promise<string>} 模型返回的文本
 */
export async function interpret(payload, opts = {}) {
  const { apiKey, model } = resolveConfig(opts);
  if (!apiKey) {
    const err = new Error('服务端未配置 ZHIPU_API_KEY');
    err.code = 'NO_KEY';
    throw err;
  }

  const body = {
    model,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: buildUserPrompt(payload) }
    ],
    temperature: 0.4,
    max_tokens: 900,
    stream: false
  };

  const resp = await fetch(ZHIPU_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify(body)
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    const err = new Error(`智谱接口返回 ${resp.status}：${text.slice(0, 300)}`);
    err.code = 'UPSTREAM';
    throw err;
  }

  const data = await resp.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content) {
    const err = new Error('智谱返回内容为空');
    err.code = 'EMPTY';
    throw err;
  }
  return content;
}
