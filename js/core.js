/* ============================================================
   核心计算：距离、密度、风险分级
   不依赖任何外部服务，纯本地运算
   ============================================================ */

const R_EARTH = 6371000;

/** 两点球面距离（米），haversine */
function haversine(a, b) {
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.sqrt(h));
}

/** 门店铺位的风险等级定义 */
const RISK_LEVELS = [
  {
    key: 'extreme', maxDist: 100, label: '极高风险',
    color: '#C0392B',
    rule: '铺位级加密',
    advice: '同栋楼或同商场内多铺，客群几乎完全重叠。应评估合并或取消其中一个铺位，保留客流更好的那个位置。'
  },
  {
    key: 'high', maxDist: 300, label: '高风险',
    color: '#E67E22',
    rule: '短距对冲',
    advice: '步行 3 分钟内互达，属同一客流池。不建议再加密，可考虑将其中一家调整为差异店型（快取 / 堂食 / 外卖专营）。'
  },
  {
    key: 'medium', maxDist: 600, label: '中风险',
    color: '#F1C40F',
    rule: '商圈内分流',
    advice: '同商圈内的正常覆盖，需结合客源方向判断。若两家店客群来源（写字楼 / 地铁 / 住宅）不同，则可并存。'
  },
  {
    key: 'low', maxDist: Infinity, label: '低风险',
    color: '#27AE60',
    rule: '独立覆盖',
    advice: '服务范围基本不重叠，属互补关系。此密度下加密的边际收益为正。'
  }
];

/* 诊断阈值：集中定义，便于按城市/品牌标定 */
const THRESHOLDS = {
  // 关店流失率：越低说明门店越容易被同品牌其他店替代
  lossRate: { high: 0.05, mid: 0.15, low: 0.30 },
  // 门店密度（家/平方公里）
  density: { high: 6, mid: 3, low: 1 }
};

/** 按距离取风险等级（命中 RISK_LEVELS 的第一档） */
function gradeByDistance(meters) {
  return RISK_LEVELS.find(l => meters < l.maxDist) || RISK_LEVELS[RISK_LEVELS.length - 1];
}

/**
 * 计算门店网络的两两距离矩阵与最近邻
 * @param {Array} stores  [{name, lnglat, ...}]
 */
function buildDistanceMatrix(stores) {
  const n = stores.length;
  const matrix = Array.from({ length: n }, () => Array(n).fill(0));

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const d = haversine(stores[i].lnglat, stores[j].lnglat);
      matrix[i][j] = d;
      matrix[j][i] = d;
    }
  }

  const enriched = stores.map((s, i) => {
    let nearest = Infinity;
    let nearestName = '';
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      if (matrix[i][j] < nearest) {
        nearest = matrix[i][j];
        nearestName = stores[j].name;
      }
    }
    const grade = n > 1 ? gradeByDistance(nearest) : RISK_LEVELS[3];
    return { ...s, nearest, nearestName, grade };
  });

  return { matrix, stores: enriched };
}

/** 网络级汇总 */
function summarize(stores, radiusMeters, competitorCount, modelOpts = {}) {
  const { matrix, stores: enriched } = buildDistanceMatrix(stores);

  let minPair = Infinity;
  let maxPair = 0;
  let minPairNames = [];
  let pairSum = 0;
  let pairCount = 0;

  for (let i = 0; i < stores.length; i++) {
    for (let j = i + 1; j < stores.length; j++) {
      const d = matrix[i][j];
      pairSum += d;
      pairCount++;
      if (d < minPair) {
        minPair = d;
        minPairNames = [stores[i].name, stores[j].name];
      }
      if (d > maxPair) maxPair = d;
    }
  }

  const areaKm2 = Math.PI * (radiusMeters / 1000) ** 2;
  const density = enriched.length / areaKm2;

  const counts = {};
  enriched.forEach(s => {
    counts[s.grade.key] = (counts[s.grade.key] || 0) + 1;
  });

  // 网络健康度：以最高风险等级为短板
  const order = ['extreme', 'high', 'medium', 'low'];
  const worstKey = order.find(k => counts[k] > 0) || 'low';
  const worst = RISK_LEVELS.find(l => l.key === worstKey);

  // 关店模拟排名
  const closeRank = enriched.length > 1 ? rankCloseCandidates(enriched, modelOpts) : [];
    // 网络冗余度判定：间距信号 × 关店流失率信号，取更严重者
  const redundancy = (() => {
    if (!closeRank.length) {
      return { level: 'none', label: '无法判定', advice: '门店少于 2 家，无需做自蚕食分析' };
    }
    const min = closeRank[0].lossRate;
    const minName = closeRank[0].name;

    // 信号一：间距分级（结构性过密）
    let spacingLevel = 'none';
    if (minPair !== null) {
      if (minPair < RISK_LEVELS[0].maxDist) spacingLevel = 'extreme';
      else if (minPair < RISK_LEVELS[1].maxDist) spacingLevel = 'high';
    }

    // 信号二：关店流失率分级（可替代性）
    let lossLevel = 'none';
    if (min < THRESHOLDS.lossRate.high) lossLevel = 'high';
    else if (min < THRESHOLDS.lossRate.mid) lossLevel = 'mid';
    else if (min < THRESHOLDS.lossRate.low) lossLevel = 'low';

    // 取更严重的一个
    const order = ['extreme', 'high', 'mid', 'low', 'none'];
    const level = order[Math.min(order.indexOf(spacingLevel), order.indexOf(lossLevel))];

    const detail = {
      extreme: {
        label: '铺位级加密',
        advice: `最近两店仅相距 ${Math.round(minPair)} 米，属铺位级加密，两家店在争夺同一批客人，应考虑合并或关停其中一家。`
      },
      high: {
        label: '存在冗余门店',
        advice: min < THRESHOLDS.lossRate.high
          ? `「${minName}」关闭后仅流失 ${(min * 100).toFixed(1)}% 客流，可优先考虑关闭或改为差异店型。`
          : `最近两店相距 ${Math.round(minPair)} 米，属同一客流池，建议停止加密并评估合并。`
      },
      mid: {
        label: '轻度冗余',
        advice: `最低流失率为 ${(min * 100).toFixed(1)}%，建议先做店型分化，而非直接关店。`
      },
      low: {
        label: '网络基本健康',
        advice: `最低流失率 ${(min * 100).toFixed(1)}%，各店客群已分化，不建议关闭任何门店。`
      },
      none: {
        label: '网络健康',
        advice: `最低流失率 ${(min * 100).toFixed(1)}%，各店服务独立客群，当前网络无需调整。`
      }
    };

    return {
      level,
      label: detail[level].label,
      advice: detail[level].advice,
      minRate: min,
      spacingLevel,
      lossLevel
    };
  })();
    // 密度分级：以本项目 V1 实测的珠江新城（9.2 家/km²）为高密度基准
  const densityLevel = (() => {
    if (density > THRESHOLDS.density.high) return { key: 'high', label: '高密度', advice: '已达核心商圈水平，继续加密边际收益递减' };
    if (density > THRESHOLDS.density.mid) return { key: 'mid', label: '中等密度', advice: '接近一般城区水平，需结合间距判断' };
    if (density > THRESHOLDS.density.low) return { key: 'low', label: '低密度', advice: '覆盖偏薄，存在加密空间' };
    return { key: 'sparse', label: '稀疏', advice: '市场覆盖不足，建议优先加密' };
  })();

  // 综合策略：间距风险 × 密度 两维交叉
  // 综合策略：关闭决策看 redundancy（基于关店流失率），加密决策看 density（基于覆盖密度）
  const strategy = (() => {
    const rl = redundancy.level;

    if (rl === 'high' || rl === 'extreme') {
      return { key: 'overlap', label: '过度加密', advice: '存在冗余门店或铺位级加密，建议关闭流失率最低者，或改为差异店型' };
    }
    if (rl === 'mid') {
      return { key: 'cluster', label: '轻度拥挤', advice: '部分门店间距偏近但尚可吸收，建议店型分化或摊开加密资源，暂不建议关店' };
    }
    if (density <= THRESHOLDS.density.mid) {
      return { key: 'under', label: '覆盖不足', advice: '关闭任一门店都会损失大量客流，且整体密度偏低，建议加密而非关店' };
    }
    return { key: 'balanced', label: '健康均匀', advice: '间距与密度均在合理区间，维持现状即可' };
  })();
  return {
    stores: enriched,
    matrix,
    minPair: Number.isFinite(minPair) ? minPair : null,
    maxPair: pairCount ? maxPair : null,
    avgPair: pairCount ? pairSum / pairCount : null,
    minPairNames,
    areaKm2,
    density,
    competitorCount,
    counts,
    verdict: worst,
    closeRank,
    redundancy,
    densityLevel,
    strategy,
    total: enriched.length
  };
}

/** 数字格式化 */
function fmt(n, digits = 0) {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return n.toLocaleString('zh-CN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
}

/** 距离格式化：不足 1 公里显示米，否则显示公里 */
function fmtDist(m) {
  if (!Number.isFinite(m)) return '—';
  return m < 1000 ? `${Math.round(m)} 米` : `${(m / 1000).toFixed(2)} 公里`;
}

/** 百分比格式化 */
function fmtPct(x, digits = 1) {
  if (!Number.isFinite(x)) return '—';
  return `${(x * 100).toFixed(digits)}%`;
}

/* ============================================================
   自蚕食分流模型
   ------------------------------------------------------------
   思路：把「关店」视作一次需求再分配。
   1. 被关门店携带着一份需求（以其位置为代表）
   2. 剩余每家店按 Huff 引力权重承接：w = A · exp(-β·d)
      A 为门店吸引力（店型差异），β 为距离衰减系数
   3. 承接到的需求还要再乘一个「到店意愿」g(d)，
      距离越远越可能干脆不买了 —— 这部分才是真正流失
   ============================================================ */

const MODEL_DEFAULTS = {
  beta: 0.0018,        // 距离衰减系数（每米），exp(-βd)
  reachBase: 900,      // 到店意愿的距离基准（米）
  typeWeight: {
    '商场高层型': 1.05,
    '通勤枢纽型': 1.20,
    '写字楼型': 1.10,
    '百货负一层型': 0.95,
    '商务混合型': 1.00,
    '步行街型': 1.00
  }
};

/** 门店吸引力权重：店型优先，缺省 1.0 */
function attractivenessOf(store) {
  if (Number.isFinite(store.attractiveness)) return store.attractiveness;
  const w = MODEL_DEFAULTS.typeWeight[store.type];
  return Number.isFinite(w) ? w : 1.0;
}

/** 到店意愿：位移 d 米后，客人仍愿意进店的概率 */
function reachProbability(d, base = MODEL_DEFAULTS.reachBase) {
  return Math.exp(-((d / base) ** 2));
}

/**
 * 模拟关闭第 closeIdx 家门店
 * @param {Array} stores 已带 grade 的门店数组
 * @param {number} closeIdx
 * @param {object} opts  { beta, reachBase }
 */
function simulateClose(stores, closeIdx, opts = {}) {
  const beta = opts.beta ?? MODEL_DEFAULTS.beta;
  const reachBase = opts.reachBase ?? MODEL_DEFAULTS.reachBase;

  const total = stores.length;
  if (total < 2) return null;

  const target = stores[closeIdx];
  const others = stores
    .map((s, i) => ({ ...s, idx: i }))
    .filter(s => s.idx !== closeIdx);

  // 1. Huff 权重（按距离衰减）
  const weights = others.map(s => {
    const d = haversine(target.lnglat, s.lnglat);
    return {
      store: s,
      distance: d,
      weight: attractivenessOf(s) * Math.exp(-beta * d)
    };
  });

  const wSum = weights.reduce((a, b) => a + b.weight, 0);

  // 2. 分流份额 + 有效承接（乘以到店意愿）
  const detail = weights
    .map(w => {
      const share = wSum > 0 ? w.weight / wSum : 0;
      const reach = reachProbability(w.distance, reachBase);
      return {
        name: w.store.name,
        type: w.store.type,
        distance: w.distance,
        share,
        reach,
        effective: share * reach   // 真正被接住的需求
      };
    })
    .sort((a, b) => b.effective - a.effective);

  const retained = detail.reduce((a, b) => a + b.effective, 0);
  const lossRate = Math.max(0, 1 - retained);

  return {
    closedName: target.name,
    closedType: target.type,
    totalStores: total,
    detail,
    top: detail.slice(0, 3),
    retained,
    lossRate,
    // 全网口径：这家店占 1/total 的需求，其中 lossRate 的部分流失
    networkLoss: lossRate / total
  };
}

/**
 * 对所有门店做「关掉它」的模拟，按流失率升序排序
 * 流失率越低 = 关掉越不心疼
 */
function rankCloseCandidates(stores, opts = {}) {
  if (stores.length < 2) return [];
  return stores
    .map((s, i) => {
      const sim = simulateClose(stores, i, opts);
      return {
        idx: i,
        name: s.name,
        type: s.type,
        nearest: s.nearest,
        grade: s.grade,
        lossRate: sim.lossRate,
        topReceiver: sim.top[0] || null,
        sim
      };
    })
    .sort((a, b) => a.lossRate - b.lossRate);
}

/* ============================================================
   自然语言摘要（供复制与 AI 解读使用）
   ============================================================ */
function buildSummaryText(result, center, brand) {
  const lines = [];
  const r = result;
  lines.push(`【门店加密诊断】${brand} · 半径 ${Math.round(r.areaKm2 ? Math.sqrt(r.areaKm2 / Math.PI) * 1000 : 0)} 米`);
  lines.push(`分析中心：${center[0].toFixed(5)}, ${center[1].toFixed(5)}`);
  lines.push('');
  lines.push(`同品牌门店：${r.total} 家`);
  if (r.competitorCount !== null) lines.push(`周边咖啡店：${r.competitorCount} 家`);
  lines.push(`门店密度：${fmt(r.density, 1)} 家 / 平方公里`);
  if (r.minPair !== null) {
    lines.push(`最近两店间距：${fmtDist(r.minPair)}`);
    lines.push(`  ${r.minPairNames.join('  ↔  ')}`);
  }
  if (r.avgPair !== null) {
    lines.push(`平均两两间距：${fmtDist(r.avgPair)}`);
    lines.push(`全网跨度：${fmtDist(r.maxPair)}`);
  }

  if (Array.isArray(r.closeRank) && r.closeRank.length > 1) {
    const best = r.closeRank[0];
    lines.push('');
    lines.push(`【关店模拟】最不心疼的是「${best.name}」`);
    lines.push(`关掉它后 ${fmtPct(best.lossRate)} 的需求会流失，其余分流到：`);
    if (best.topReceiver) {
      lines.push(`  ${best.topReceiver.name} 承接 ${fmtPct(best.topReceiver.share)}`);
    }
  }
  lines.push('');
  lines.push(`诊断结论：${r.verdict.label}（${r.verdict.rule}）`);
  lines.push(r.verdict.advice);
  return lines.join('\n');
}
