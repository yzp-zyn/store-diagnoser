/* ============================================================
   门店加密诊断器 · 主程序
   依赖：config.js（配置）、data.js（样例数据）、core.js（算法）
   ============================================================ */

const state = {
  mode: 'live',          // live | sample
  center: [113.322671, 23.132407],
  radius: 1200,
  brand: '瑞幸咖啡',
  model: { beta: 0.0018, reachBase: 900 },
  city: '全国',
  province: '',
  result: null,
  map: null,
  markers: [],
  circle: null,
  placeSearch: null,
  amapReady: false,
  activeSimIdx: null,
  apiLog: []
};


const $ = id => document.getElementById(id);
/* ---------------- 分析流水线 ---------------- */

const KIND_CLASS = { '高德API': 'api', '返回': 'ret', '计算': 'calc', 'AI': 'ai', '样例': 'ret' };

/** 记录一条分析流水线事件并刷新面板 */
function logStep(kind, title, detail) {
  state.apiLog.push({
    t: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
    kind, title, detail: detail || ''
  });
  renderPipeline();
}

/** 渲染分析流水线：时间 / 类型 / 标题 / 详情 */
function renderPipeline() {
  const el = $('pipeline');
  if (!el) return;
  if (!state.apiLog.length) { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML =
    '<div class="pipe-head">分析流水线</div>' +
    state.apiLog.map(s => `
      <div class="pipe-row">
        <span class="pipe-time">${s.t}</span>
        <span class="pipe-kind ${KIND_CLASS[s.kind] || ''}">${s.kind}</span>
        <span class="pipe-title">${s.title}</span>
        <span class="pipe-detail" title="${s.detail}">${s.detail}</span>
      </div>`).join('');
}
/* ---------------- 初始化 ---------------- */

document.addEventListener('DOMContentLoaded', () => {
  bindUI();
  initMap();
});

/** 绑定全部界面交互：模式切换、定位、参数、按钮 */
function bindUI() {
  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', () => switchMode(btn.dataset.mode));
  });

  $('btnRun').addEventListener('click', runDiagnose);
  $('btnAddr').addEventListener('click', locateByAddress);
  const provSel = $('province');
  if (provSel) {
    provSel.addEventListener('change', e => loadCities(e.target.value));
    loadProvinces();
  }
  $('addr').addEventListener('keydown', e => { if (e.key === 'Enter') locateByAddress(); });
  $('radius').addEventListener('change', e => { state.radius = Number(e.target.value); });
  bindModelInput('beta', 'beta', 0.0005, 0.005, 0.0018);
  bindModelInput('reach', 'reachBase', 300, 1500, 900);

  $('btnResetParams').addEventListener('click', () => {
    state.model = { beta: 0.0018, reachBase: 900 };
    $('beta').value = 0.0018;
    $('reach').value = 900;
    updateParamSummary();
    recomputeSimulation();
    showBanner('已恢复默认参数：β = 0.0018，步行距离 = 900 米', false);
    setTimeout(hideBanner, 2500);
  });
  $('brandKw').addEventListener('input', e => { state.brand = e.target.value.trim() || '瑞幸咖啡'; });
  $('btnCopy').addEventListener('click', copySummary);
  $('btnPrint').addEventListener('click', () => window.print());
  $('btnAI').addEventListener('click', runAIInterpret);
}

/** 切换实况模式与样例模式 */
function switchMode(mode) {
  state.mode = mode;
  document.querySelectorAll('.mode-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.mode === mode);
  });

  if (mode === 'sample') {
    showBanner('样例模式：使用 V1 在千屿平台实测的 3 家门店数据（数据基准日 2026-12-06），不消耗任何 API 配额。', false);
    state.center = window.SAMPLE_DATA.center.slice();
    if (state.map) state.map.setZoomAndCenter(16, state.center);
    updateCenterInfo();
    runSampleDiagnose();
  } else {
    hideBanner();
  }
}

/* ---------------- 地图 ---------------- */

/* 高德 JS API 加载器
   策略：主库只加载一次，插件全部通过 AMap.plugin() 动态注册，
        并在注册完成后逐个校验，确保 new 之前构造函数一定存在。 */
let amapLoading = null;   // 加载中的 Promise，避免并发重复加载

/** 加载高德 JS API，主库只加载一次、插件动态注册 */
function loadAMap(plugins = []) {
  // 已加载完成，直接校验插件
  if (window.AMap && state.amapReady) {
    return ensurePlugins(plugins);
  }

  // 正在加载中，等它完成
  if (amapLoading) {
    return amapLoading.then(() => ensurePlugins(plugins));
  }

  const cfg = window.AMAP_CONFIG;
  if (!cfg || !cfg.key || cfg.key === "YOUR_JS_API_KEY") {
    return Promise.reject(new Error("尚未配置高德 Key，请打开 js/config.js 填写 key 与 securityJsCode"));
  }

  amapLoading = new Promise((resolve, reject) => {
    window._AMapSecurityConfig = { securityJsCode: cfg.securityJsCode };

    const script = document.createElement("script");
    // 不传 plugin 参数，所有插件后续用 AMap.plugin() 注册
    script.src = `https://webapi.amap.com/maps?v=${cfg.version}&key=${cfg.key}`;

    script.onload = () => {
      state.amapReady = true;
      resolve(window.AMap);
    };
    script.onerror = () => {
      amapLoading = null;
      reject(new Error("高德 JS API 加载失败，请检查网络或 Key 的域名白名单"));
    };
    document.head.appendChild(script);
  });

  return amapLoading.then(() => ensurePlugins(plugins));
}

/* 逐个注册插件，注册完全部可用后才 resolve
   高德的 AMap.plugin 批量注册有概率互相覆盖，因此一次只注册一个。 */
function ensurePlugins(plugins) {
  return new Promise(resolve => {
    if (!window.AMap || !plugins.length) return resolve(window.AMap);

    const list = plugins.map(p => p.indexOf("AMap.") === 0 ? p : "AMap." + p);
    let idx = 0;
    let guard = 0;

    const step = () => {
      if (idx >= list.length) return resolve(window.AMap);

      const plugin = list[idx];
      const name = plugin.split(".").pop();

      // 已存在，跳过
      if (typeof window.AMap[name] !== "undefined") {
        idx++;
        return step();
      }

      // 防止死循环
      guard++;
      if (guard > list.length * 3) {
        console.warn("[AMap] 插件注册超限，放弃:", plugin);
        idx++;
        return step();
      }

      window.AMap.plugin([plugin], () => {
        if (typeof window.AMap[name] === "undefined") {
          console.warn("[AMap] 注册后仍不可用:", plugin);
        } else {
          console.log("[AMap] 插件就绪:", name);
        }
        idx++;
        step();
      });
    };

    step();
  });
}

/** 初始化地图、范围圆与点击事件；失败时降级到样例模式 */
async function initMap() {
  try {
    const AMap = await loadAMap(['AMap.PlaceSearch', 'AMap.Geocoder', 'AMap.Circle', 'AMap.DistrictSearch']);

    state.map = new AMap.Map('map', {
      zoom: 15,
      center: state.center,
      viewMode: '2D',
      mapStyle: 'amap://styles/whitesmoke'
    });

    state.map.on('click', e => {
      state.center = [e.lnglat.getLng(), e.lnglat.getLat()];
      updateCenterInfo();
      detectCity(state.center);
      if (state.mode === 'sample') switchMode('live');
    });

    drawCircle();
    state.placeSearch = new AMap.PlaceSearch({
      city: state.city,
      citylimit: false,
      pageSize: 25,
      extensions: 'all'
    });

    hideBanner();
  } catch (err) {
    // 降级：地图不可用时仍让样例诊断跑起来，保证演示不中断
    switchMode('sample');
    showBanner(err.message + ' ｜ 已自动切换到样例模式，结果面板仍可使用。', true);
    $('btnRun').disabled = false;
  }
}

/** 按当前中心点与分析半径绘制范围圆 */
function drawCircle(radius) {
  if (!state.map || !window.AMap) return;
  const r = radius || state.radius;
  if (state.circle) state.map.remove(state.circle);
  state.circle = new AMap.Circle({
    center: state.center,
    radius: r,
    strokeColor: '#2E6DA4',
    strokeWeight: 2,
    strokeOpacity: 0.85,
    strokeStyle: 'dashed',
    fillColor: '#2E6DA4',
    fillOpacity: 0.06
  });
  state.map.add(state.circle);
}

/** 刷新侧栏显示的中心点坐标 */
function updateCenterInfo() {
  $('centerInfo').textContent =
    `中心点：${state.center[0].toFixed(5)}, ${state.center[1].toFixed(5)}`;
}

/* ---------------- 地址定位 ---------------- */

/* 三级定位：省份 + 城市 + 地点，消除重名歧义 */
async function locateByAddress() {
  const province = $('province') ? $('province').value : '';
  const city = $('citySel') ? $('citySel').value : '';
  const addr = $('addr').value.trim();

  if (!addr) {
    showBanner('请输入具体地点，例如「天河城」「珠江新城」', true);
    return;
  }

  const fullAddr = [province, city, addr].filter(Boolean).join('');

  try {
    const AMap = await loadAMap(['AMap.Geocoder']);
    const geocoder = new AMap.Geocoder({ city: city || province || '全国' });

    geocoder.getLocation(fullAddr, (status, result) => {
      if (status === 'complete' && result.geocodes.length) {
        const geo = result.geocodes[0];
        const loc = geo.location;
        state.center = [loc.getLng(), loc.getLat()];
        state.map.setZoomAndCenter(15, state.center);
        updateCenterInfo();
        drawCircle();

        const comp = geo.addressComponent || {};
        const realCity = comp.city || comp.province || city || '全国';
        state.city = realCity;
        const cityEl = $('cityInfo');
        if (cityEl) cityEl.textContent = '识别城市：' + realCity;

        if (state.mode === 'sample') switchMode('live');
        showBanner('已定位到：' + (geo.formattedAddress || fullAddr), false);
        setTimeout(hideBanner, 3000);
      } else {
        showBanner(
          '未能解析「' + fullAddr + '」。请检查省份/城市是否选对，或在地图上单击选点。',
          true
        );
      }
    });
  } catch (err) {
    showBanner(err.message, true);
  }
}

/* 根据坐标反查城市 */
async function detectCity(lnglat) {
  try {
    const AMap = await loadAMap(['AMap.Geocoder']);
    const geocoder = new AMap.Geocoder({ city: '全国' });
    geocoder.getAddress(lnglat, (status, result) => {
      if (status === 'complete' && result.regeocode) {
        const comp = result.regeocode.addressComponent || {};
        const c = comp.city || comp.province || '全国';
        state.city = c;
        state.province = comp.province || '';
        const el = $('cityInfo');
        if (el) el.textContent = '识别城市：' + c;
      } else {
        state.city = '全国';
      }
    });
  } catch {
    state.city = '全国';
  }
}

/* 加载省份列表 */
async function loadProvinces() {
  const sel = $('province');
  if (!sel) return;
  try {
    const AMap = await loadAMap(['AMap.DistrictSearch']);
    const ds = new AMap.DistrictSearch({ level: 'country', subdistrict: 1 });
    ds.search('中国', (status, result) => {
      if (status === 'complete' && result.districtList && result.districtList[0]) {
        const provinces = result.districtList[0].districtList || [];
        provinces.forEach(p => {
          const opt = document.createElement('option');
          opt.value = p.name;
          opt.textContent = p.name;
          sel.appendChild(opt);
        });
      }
    });
  } catch (e) {
    console.warn('省份列表加载失败', e);
  }
}

/* 省份变化时加载城市 */
async function loadCities(provinceName) {
  const sel = $('citySel');
  if (!sel) return;
  sel.innerHTML = '<option value="">-- 加载中 --</option>';
  if (!provinceName) {
    sel.innerHTML = '<option value="">-- 先选省份 --</option>';
    return;
  }
  try {
    const AMap = await loadAMap(['AMap.DistrictSearch']);
    const ds = new AMap.DistrictSearch({ level: 'province', subdistrict: 1 });
    ds.search(provinceName, (status, result) => {
      sel.innerHTML = '<option value="">-- 选择城市 --</option>';
      if (status === 'complete' && result.districtList && result.districtList[0]) {
        const cities = result.districtList[0].districtList || [];
        cities.forEach(c => {
          const opt = document.createElement('option');
          opt.value = c.name;
          opt.textContent = c.name;
          sel.appendChild(opt);
        });
      }
    });
  } catch (e) {
    sel.innerHTML = '<option value="">-- 加载失败 --</option>';
  }
}
/* ---------------- 诊断主流程 ---------------- */


/** 实况诊断主流程：检索门店 → 计算 → 渲染 → 记录流水线 */
async function runDiagnose() {
  if (state.mode === 'sample') { runSampleDiagnose(); return; }

  if (!state.map || !state.placeSearch) {
    showBanner('地图尚未就绪。请检查 js/config.js 中的 Key 与安全密钥，或先切换到样例模式体验。', true);
    return;
  }

  const btn = $('btnRun');
  btn.disabled = true;
  btn.textContent = '诊断中…';
  showBanner('正在检索周边门店，请稍候…', false);

  state.apiLog = [];
  logStep('高德API', 'PlaceSearch.searchNearBy',
    `keyword="${state.brand}" radius=${state.radius}m`);

  try {
    await loadAMap(['AMap.PlaceSearch', 'AMap.Geocoder', 'AMap.Circle', 'AMap.DistrictSearch']);
    drawCircle();
    const t0 = performance.now();
    const [ownStores, others] = await Promise.all([
      searchPOI(state.brand, state.center, state.radius),
      searchCompetitors(state.center, state.radius)
    ]);
    const apiMs = Math.round(performance.now() - t0);

    logStep('返回', '门店检索完成',
      `命中 ${ownStores.length} 家 · 竞品 ${others.length} 家 · ${apiMs}ms`);

    if (!ownStores.length) {
      showBanner(
        `半径 ${state.radius} 米内未检索到「${state.brand}」门店。可尝试放大半径、更换关键词，或切换到样例模式。`,
        true
      );
      resetResults('未检索到同品牌门店，无法进行加密诊断。');
      return;
    }

    const result = summarize(ownStores, state.radius, Math.max(others.length - ownStores.length, 0), state.model);
    state.result = result;

    const n = result.total;
    logStep('计算', 'Haversine 距离矩阵',
      `${n}×${n} → 最近 ${fmtDist(result.minPair)}`);
    logStep('计算', '风险分级',
      `极高 ${result.counts.extreme || 0} · 高 ${result.counts.high || 0} · 中 ${result.counts.medium || 0} · 低 ${result.counts.low || 0}`);
    logStep('计算', 'Huff 分流模拟',
      `${result.closeRank.length} 个关店方案 · 最优流失 ${fmtPct(result.closeRank[0] ? result.closeRank[0].lossRate : 0)}`);

    renderMap(ownStores, others);
    renderResults(result);
    renderSummary(result);
    hideBanner();
  } catch (err) {
    showBanner(err.message || '诊断失败，请稍后重试', true);
    console.error(err);
  } finally {
    btn.disabled = false;
    btn.textContent = '开始诊断';
  }
}
/** 样例诊断：使用 V1 实测的离线数据，不消耗任何 API 配额 */
function runSampleDiagnose() {
  const data = window.SAMPLE_DATA;
  const stores = data.stores.map(s => ({
    name: s.name,
    address: s.address,
    type: s.type,
    lnglat: s.lnglat.slice()
  }));

  state.apiLog = [];
  logStep('样例', '载入离线案例数据',
    `${data.label} · 基准日 2026-12-06`);

  const sampleRadius = 400;
  const t0 = performance.now();
  const result = summarize(stores, sampleRadius, null, state.model);
  const calcMs = Math.round(performance.now() - t0);

  logStep('计算', 'Haversine 距离矩阵',
    `${result.total}×${result.total} → 最近 ${fmtDist(result.minPair)} · ${calcMs}ms`);
  logStep('计算', '风险分级',
    `极高 ${result.counts.extreme || 0} · 高 ${result.counts.high || 0} · 中 ${result.counts.medium || 0} · 低 ${result.counts.low || 0}`);
  logStep('计算', 'Huff 分流模拟',
    `${result.closeRank.length} 个关店方案 · 最优流失 ${fmtPct(result.closeRank[0] ? result.closeRank[0].lossRate : 0)}`);

  state.result = result;
  renderSampleMap(stores, sampleRadius);
  renderResults(result);
  renderSummary(result);
}


/* ---------------- POI 检索 ---------------- */

/* 检索同品牌门店：用中文名和英文名各搜一次，合并去重
   原因：高德 POI 中，部分瑞幸门店主名称为 "luckin coffee"，
        部分为「瑞幸咖啡」，单关键词只能覆盖其中一半。 */
function searchPOI(keyword, center, radius) {
  const [cnKey, enKey] = buildBrandKeys(keyword);

  return Promise.all([
    searchByKeyword(cnKey, center, radius),
    searchByKeyword(enKey, center, radius)
  ]).then(([cnList, enList]) => {
    // 合并去重：按坐标 30 米内视为同一家
    const merged = [...cnList];
    enList.forEach(e => {
      const dup = merged.some(m =>
        Math.abs(m.lnglat[0] - e.lnglat[0]) < 0.0003 &&
        Math.abs(m.lnglat[1] - e.lnglat[1]) < 0.0003
      );
      if (!dup) merged.push(e);
    });
    return merged;
  });
}

/* 生成两个搜索关键词：中文名 + 英文名 */
/* 生成两个搜索关键词：中文名 + 英文名
   高德 POI 中部分门店主名称为英文（如 "luckin coffee 瑞幸咖啡"），
   单用中文关键词会漏检，必须中英各搜一次。 */
function buildBrandKeys(keyword) {
  const dict = [
    { cn: '瑞幸', en: 'luckin' },
    { cn: '星巴克', en: 'starbucks' },
    { cn: '库迪', en: 'cotti' },
    { cn: '喜茶', en: 'heytea' },
    { cn: '奈雪', en: 'nayuki' },
    { cn: '蜜雪', en: 'mixue' }
  ];
  for (const item of dict) {
    if (keyword.indexOf(item.cn) !== -1) return [item.cn, item.en];
  }
  // 英文品牌名直传
  const lower = keyword.toLowerCase();
  if (lower === 'luckin') return ['瑞幸', 'luckin'];
  // 未知品牌：两个都用原关键词
  return [keyword, keyword];
}

/* 单个关键词的分页检索 */
/* 单个关键词的分页检索
   每个关键词使用独立的 PlaceSearch 实例，避免并发时分页索引互相覆盖 */
function searchByKeyword(kw, center, radius) {
  return new Promise((resolve, reject) => {
    const ps = new AMap.PlaceSearch({
      city: state.city || '全国',
      citylimit: false,
      pageSize: 25,
      extensions: 'all'
    });

    const all = [];
    let page = 1;
    const MAX_PAGE = 1;

    const fetchPage = () => {
      ps.setPageIndex(page);
      ps.searchNearBy(kw, center, radius, (status, result) => {
        if (status === 'complete') {
          const pois = (result.poiList && result.poiList.pois) || [];
          pois.forEach(p => all.push({
            name: p.name,
            address: p.address || (p.pname || '') + (p.cityname || '') + (p.adname || ''),
            lnglat: [p.location.getLng(), p.location.getLat()]
          }));
          const total = result.poiList && result.poiList.count ? result.poiList.count : 0;
          if (pois.length === 25 && all.length < total && page < MAX_PAGE) {
            page++;
            fetchPage();
          } else {
            resolve(all);
          }
        } else if (status === 'no_data') {
          resolve(all);
        } else {
          // 单页失败不中断整体检索，保留已有结果
          console.warn("检索「" + kw + "」第 " + page + " 页失败，使用已获取的 " + all.length + " 条");
          resolve(all);
        }
      });
    };

    fetchPage();
  });
}
/** 检索圈内全部咖啡店，用于竞品数量统计 */
function searchCompetitors(center, radius) {
  return new Promise(resolve => {
    state.placeSearch.setPageIndex(1);
    // 关键词「咖啡」覆盖咖啡厅品类
    state.placeSearch.searchNearBy('咖啡', center, radius, (status, result) => {
      const pois = status === 'complete'
        ? ((result.poiList && result.poiList.pois) || [])
        : [];
      resolve(pois);
    });
  });
}
/* ---------------- 地图渲染 ---------------- */

function clearMap() {
  if (!state.map) return;
  state.markers.forEach(m => state.map.remove(m));
  state.markers = [];
}

/** 在地图上绘制本品牌门店、竞品点与风险标记 */
function renderMap(ownStores, others) {
  if (!state.map || !window.AMap) return;
  clearMap();

  others.slice(0, 60).forEach(poi => {
    const m = new AMap.CircleMarker({
      center: [poi.location.getLng(), poi.location.getLat()],
      radius: 4,
      fillColor: '#E67E22',
      fillOpacity: 0.55,
      strokeColor: '#fff',
      strokeWeight: 1
    });
    m.setMap(state.map);
    state.markers.push(m);
  });

  const enriched = state.result.stores;
  enriched.forEach(s => {
    const color = s.grade.color;
    const m = new AMap.CircleMarker({
      center: s.lnglat,
      radius: 7,
      fillColor: color,
      fillOpacity: 1,
      strokeColor: '#fff',
      strokeWeight: 2
    });
    m.setMap(state.map);
    m.setExtData({ name: s.name, grade: s.grade.label, nearest: s.nearest });
    m.on('click', () => showPopup(s));
    state.markers.push(m);
  });

  state.map.setFitView(state.markers, false, [40, 40, 40, 40]);
}

/** 样例模式的地图渲染（固定半径与门店高亮） */
function renderSampleMap(stores, radius) {
  const enriched = state.result.stores;

  if (state.map) {
    clearMap();
    enriched.forEach(s => {
      const m = new AMap.CircleMarker({
        center: s.lnglat,
        radius: 8,
        fillColor: s.grade.color,
        fillOpacity: 1,
        strokeColor: '#fff',
        strokeWeight: 2
      });
      m.setMap(state.map);
      state.markers.push(m);
    });
    state.center = window.SAMPLE_DATA.center.slice();
    drawCircle(radius);
    state.map.setFitView(state.markers, false, [80, 80, 80, 80]);
  }
}

/** 点击门店标记时弹出信息窗 */
function showPopup(s) {
  const html = `<div style="font-size:12px;line-height:1.7;padding:2px 4px">
    <b>${s.name}</b><br>
    风险等级：<span style="color:${s.grade.color};font-weight:600">${s.grade.label}</span><br>
    最近门店：${fmtDist(s.nearest)}（${s.nearestName}）
  </div>`;
  const info = new AMap.InfoWindow({ content: html, offset: new AMap.Pixel(0, -10) });
  info.open(state.map, s.lnglat);
}

/* ---------------- 结果面板 ---------------- */

function resetResults(text) {
  $('results').innerHTML = `<div class="empty-state">${text}</div>`;
}

/** 渲染结果面板：综合策略、冗余判定、风险概览、关店排序、间距矩阵 */
function renderResults(r) {
  const parts = [];
  // 网络冗余度判定（最重要的结论，放最上面）
  if (r.redundancy) {
    const lv = r.redundancy.level;
    const color = lv === 'extreme' ? '#8E1B10'
      : lv === 'high' ? '#C0392B'
      : lv === 'mid' ? '#E67E22'
      : lv === 'low' ? '#C79A16'
      : '#27AE60';
    parts.push(`
      <div class="verdict-box" style="border-left-color:${color}">
        <div class="verdict-label" style="color:${color}">${r.redundancy.label}</div>
        <div class="verdict-advice">${r.redundancy.advice}</div>
      </div>
    `);
  }
    // 综合策略（间距 × 密度双维度）
  if (r.strategy) {
    const sk = r.strategy.key;
    const sc = sk === 'overlap' ? '#C0392B'
      : sk === 'cluster' ? '#E67E22'
      : sk === 'balanced' ? '#27AE60'
      : '#2E6DA4';
    parts.push(`
      <div class="verdict-box" style="border-left-color:${sc}">
        <div class="verdict-label" style="color:${sc}">综合策略：${r.strategy.label}</div>
        <div class="verdict-advice">${r.strategy.advice}</div>
      </div>
      <div class="hint" style="margin:-6px 0 14px">
        间距维度：${r.verdict.label}（${r.verdict.rule}）｜密度维度：${r.densityLevel.label}（${r.density.toFixed(2)} 家/平方公里）
      </div>
    `);
  }

  // 风险概览
  parts.push('<div class="res-title">风险分布</div>');
  parts.push('<div class="section-gap"></div>');
  r.stores.forEach(s => {
    parts.push(`
      <div class="store-item" style="border-left-color:${s.grade.color}">
        <div class="name">${s.name}</div>
        <div class="addr">${s.address}</div>
        <div class="meta">
          <span class="tag risk" style="background:${s.grade.color}">${s.grade.label}</span>
          <span class="tag">${s.grade.rule}</span>
          <span class="tag">最近 ${fmtDist(s.nearest)}</span>
        </div>
        <div class="nearest">↔ ${s.nearestName}</div>
      </div>
    `);
  });

  // 关店候选排序
  if (r.closeRank && r.closeRank.length > 1) {
    parts.push('<div class="section-gap"></div>');
    parts.push('<div class="res-title">关店后客流流失率（越低越可关）</div>');
    const maxRate = Math.max(...r.closeRank.map(c => c.lossRate), 0.01);
    const bars = r.closeRank.map((c, i) => {
      const w = Math.max((c.lossRate / maxRate) * 100, 4);
      const receiver = c.topReceiver ? shortName(c.topReceiver.name) : '—';
      return `
        <div class="bar-row">
          <span class="lbl" title="${c.name}">#${i + 1}</span>
          <div class="track">
            <div class="fill" style="width:${w}%;background:${lossColor(c.lossRate)}"></div>
          </div>
          <span class="num">${fmtPct(c.lossRate, 1)}</span>
        </div>
        <div class="hint" style="margin:-2px 0 8px 60px">${shortName(c.name)} → 主要流向 ${receiver}</div>
      `;
    }).join('');
    parts.push(bars);
    parts.push('<div class="hint">流失率越低，说明这家店的需求越容易被同品牌其他门店吸收，冗余度越高。左侧「关店模拟」可查看逐店分流明细。</div>');
  }

  // 间距矩阵
  if (r.stores.length > 1 && r.stores.length <= 10) {
    parts.push('<div class="section-gap"></div>');
    parts.push('<div class="res-title">两两间距（米）</div>');
    let tbl = '<table class="matrix"><thead><tr><th>门店</th>';
    r.stores.forEach((_, i) => tbl += `<th>${i + 1}</th>`);
    tbl += '</tr></thead><tbody>';
    r.stores.forEach((s, i) => {
      tbl += `<tr><th>${i + 1}</th>`;
      r.stores.forEach((_, j) => {
        tbl += i === j
          ? '<td class="self">—</td>'
          : `<td>${Math.round(r.matrix[i][j])}</td>`;
      });
      tbl += '</tr>';
    });
    tbl += '</tbody></table>';
    tbl += '<div class="hint">编号对应上方门店列表顺序</div>';
    parts.push(tbl);
  }

  // 密度条形
  parts.push('<div class="section-gap"></div>');
  parts.push('<div class="res-title">网络密度</div>');
  const barMax = Math.max(r.density * 1.4, 10);
  parts.push(`
    <div class="bars">
      <div class="bar-row">
        <span class="lbl">门店密度</span>
        <div class="track">
          <div class="fill" style="width:${Math.min(r.density / barMax * 100, 100)}%;background:${r.verdict.color}"></div>
        </div>
        <span class="num">${fmt(r.density, 1)}</span>
      </div>
    </div>
    <div class="hint">单位：家 / 平方公里。分析面积 ${fmt(r.areaKm2, 2)} 平方公里。</div>
  `);

  $('results').innerHTML = parts.join('');
}

/** 渲染侧栏诊断结论摘要，并解锁 AI 解读按钮 */
function renderSummary(r) {
  const v = r.verdict;
  const counts = r.counts;
  const parts = [];

  parts.push(`
    <div class="verdict" style="background:${v.color}">
      <strong>${v.label}</strong>
      <span>${v.rule}</span>
    </div>
  `);

  parts.push(`<div class="kv"><span>同品牌门店</span><b>${r.total} 家</b></div>`);
  if (r.competitorCount !== null) {
    parts.push(`<div class="kv"><span>周边咖啡店</span><b>${r.competitorCount} 家</b></div>`);
  }
  parts.push(`<div class="kv"><span>门店密度</span><b>${fmt(r.density, 1)} /km²</b></div>`);
  if (r.minPair !== null) {
    parts.push(`<div class="kv"><span>最近两店</span><b>${fmtDist(r.minPair)}</b></div>`);
  }
  if (r.avgPair !== null) {
    parts.push(`<div class="kv"><span>平均两两间距</span><b>${fmtDist(r.avgPair)}</b></div>`);
    parts.push(`<div class="kv"><span>全网跨度</span><b>${fmtDist(r.maxPair)}</b></div>`);
  }
  parts.push(`<div class="kv"><span>极高风险</span><b style="color:#C0392B">${counts.extreme || 0}</b></div>`);
  parts.push(`<div class="kv"><span>高风险</span><b style="color:#E67E22">${counts.high || 0}</b></div>`);
  parts.push(`<div class="kv"><span>中 / 低风险</span><b>${(counts.medium || 0)} / ${(counts.low || 0)}</b></div>`);

  parts.push(`<div class="hint" style="margin-top:10px">${v.advice}</div>`);

  $('summary').innerHTML = parts.join('');

  // 诊断完成，解锁 AI 解读
  const aiBtn = $('btnAI');
  aiBtn.disabled = false;
  aiBtn.textContent = '生成 AI 解读';

  renderSimulation(r);
}

/* ---------------- 关店模拟 ---------------- */

function renderSimulation(r) {
  const list = $('simList');
  const detail = $('simDetail');
  state.activeSimIdx = null;

  if (!r.closeRank || r.closeRank.length < 2) {
    list.className = 'sim-empty';
    list.textContent = '门店少于 2 家，无需做关店模拟。';
    detail.hidden = true;
    return;
  }

  list.className = '';
  list.innerHTML = r.closeRank.map((c, i) => `
    <div class="sim-row" data-idx="${i}">
      <span class="sim-rank">${i + 1}</span>
      <div class="sim-body">
        <div class="sim-name">${c.name}</div>
        <div class="sim-meta">
          <span>${c.type || '—'}</span>
          <span>最近 ${fmtDist(c.nearest)}</span>
        </div>
      </div>
      <div class="sim-loss" style="color:${lossColor(c.lossRate)}">
        ${fmtPct(c.lossRate)}
        <small>流失</small>
      </div>
    </div>
  `).join('');

  list.querySelectorAll('.sim-row').forEach(row => {
    row.addEventListener('click', () => selectSim(Number(row.dataset.idx)));
  });

  detail.hidden = true;
}
/* ---------------- 可调参数 ---------------- */

/* 绑定参数输入框：校验 + 夹范围 + 重算 */
function bindModelInput(inputId, stateKey, min, max, fallback) {
  const el = $(inputId);
  if (!el) return;
  el.addEventListener('change', () => {
    let v = Number(el.value);
    if (!isFinite(v) || v <= 0) {
      v = fallback;
      showBanner('输入无效，已恢复默认值 ' + fallback, true);
      setTimeout(hideBanner, 2500);
    }
    if (v < min) v = min;
    if (v > max) v = max;
    el.value = v;
    state.model[stateKey] = v;
    updateParamSummary();
    recomputeSimulation();
  });
}

/* 折叠标题上的参数摘要 */
function updateParamSummary() {
  const el = $('paramSummary');
  if (el) el.textContent = 'β=' + state.model.beta + ' · ' + state.model.reachBase + 'm';
}

/* 参数变化后只重算分流，不重新检索门店 */
function recomputeSimulation() {
  const r = state.result;
  if (!r || !r.stores || r.stores.length < 2) return;

  const newResult = summarize(
    r.stores.map(s => ({
      name: s.name,
      address: s.address,
      type: s.type,
      lnglat: s.lnglat.slice()
    })),
    state.mode === 'sample' ? 400 : state.radius,
    r.competitorCount,
    state.model
  );

  state.result = newResult;
  renderResults(newResult);
  renderSummary(newResult);
  renderSimulation(newResult);
}

/** 按关店流失率返回告警色（红 / 橙 / 绿） */
function lossColor(rate) {
  if (rate >= 0.15) return '#C0392B';
  if (rate >= 0.08) return '#E67E22';
  return '#27AE60';
}

/** 选中某家门店，展示关店后的客流分流明细 */
function selectSim(rankIdx) {
  const r = state.result;
  if (!r || !r.closeRank[rankIdx]) return;

  state.activeSimIdx = rankIdx;

  document.querySelectorAll('.sim-row').forEach((row, i) => {
    row.classList.toggle('active', i === rankIdx);
  });

  const c = r.closeRank[rankIdx];
  const detail = $('simDetail');

  const flows = c.sim.top.map(t => `
    <div class="flow-item">
      <span class="to" title="${t.name}">${shortName(t.name)}</span>
      <span class="bar"><i style="width:${Math.max(t.share * 100, 2)}%"></i></span>
      <span class="pct">${fmtPct(t.share, 0)}</span>
    </div>
  `).join('');

  detail.hidden = false;
  detail.innerHTML = `
    <h3>关掉「${shortName(c.name)}」</h3>
    <div class="hint" style="margin:0 0 9px">
      ${fmtPct(c.lossRate)} 的客流无处可去，其余按距离衰减分流：
    </div>
    ${flows}
    <div class="hint" style="margin:9px 0 0">
      全网口径下，这家店约占总需求的 ${fmtPct(1 / r.total, 1)}，
      关掉后净流失约 <b>${fmtPct(c.sim.networkLoss, 2)}</b>。
    </div>
  `;

  highlightClosed(c);
}

/** 去掉店名中的品牌前缀与括号，便于表格显示 */
function shortName(name) {
  return name
    .replace(/^瑞幸咖啡[（(]/, '')
    .replace(/[）)]$/, '')
    .replace(/^luckin coffee\s*/i, '');
}

/** 在地图上圈出被模拟关闭的门店 */
function highlightClosed(c) {
  if (!state.map || !window.AMap) return;
  const store = state.result.stores[c.idx];
  if (!store) return;

  if (state.ghostMarker) state.map.remove(state.ghostMarker);
  state.ghostMarker = new AMap.CircleMarker({
    center: store.lnglat,
    radius: 12,
    fillColor: 'transparent',
    fillOpacity: 0,
    strokeColor: '#C0392B',
    strokeWeight: 3,
    strokeStyle: 'dashed'
  });
  state.ghostMarker.setMap(state.map);
}

/* ---------------- AI 业务解读 ---------------- */

async function runAIInterpret() {
  const r = state.result;
  if (!r) { showBanner('请先运行诊断', true); return; }

  const btn = $('btnAI');
  const out = $('aiOut');

  btn.disabled = true;
  btn.classList.add('loading');
  btn.textContent = '分析中…';
  out.className = 'ai-out';
  out.innerHTML = `<div class="ai-loading"><span class="dot"></span><span class="dot"></span><span class="dot"></span><span>正在识别异常</span></div>`;

  const payload = {
    brand: state.brand,
    center: state.center,
    radius: state.mode === 'sample' ? 400 : state.radius,
    stores: r.stores.map(s => ({
      name: s.name,
      address: s.address,
      nearest: s.nearest,
      grade: { label: s.grade.label, rule: s.grade.rule }
    })),
    competitorCount: r.competitorCount,
    density: r.density,
    minPair: r.minPair,
    minPairNames: r.minPairNames,
    avgPair: r.avgPair,
    maxPair: r.maxPair,
    verdict: { label: r.verdict.label, rule: r.verdict.rule },
    redundancy: r.redundancy,
    densityLevel: r.densityLevel,
    strategy: r.strategy,
    closeRank: (r.closeRank || []).map(c => ({
      name: c.name,
      type: c.type,
      lossRate: c.lossRate,
      topReceiver: c.topReceiver ? { name: c.topReceiver.name, share: c.topReceiver.share } : null
    }))
  };

  const callAI = async (stage, extra) => {
    const resp = await fetch('./api/interpret', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stage, payload, ...(extra || {}) })
    });
    const data = await resp.json();
    if (!resp.ok || !data.ok) throw new Error(data.error || `请求失败（${resp.status}）`);
    return data.text;
  };

  try {
    const t1 = performance.now();
    const anomaly = await callAI('detect');
    logStep('AI', '异常识别', `${Math.round(performance.now() - t1)}ms`);

    out.innerHTML = `<div class="ai-loading"><span class="dot"></span><span class="dot"></span><span class="dot"></span><span>正在生成处置建议</span></div>`;

    const t2 = performance.now();
    const advice = await callAI('advise', { anomaly });
    logStep('AI', '处置建议', `${Math.round(performance.now() - t2)}ms`);

    out.className = 'ai-out has-content';
    out.innerHTML =
      `<div class="ai-stage"><span class="ai-badge">① 异常识别</span><p>${anomaly}</p></div>` +
      `<div class="ai-stage"><span class="ai-badge">② 处置建议</span><p>${advice.replace(/\n/g, '<br>')}</p></div>`;
  } catch (err) {
    out.className = 'ai-out error';
    out.textContent =
      'AI 不可用：' + (err.message || '未知错误') +
      '\n\n本地：确认 .env 有 ZHIPU_API_KEY 并重启 node server.js；线上：确认 Cloudflare Pages 环境变量已配置并重新部署。';
  } finally {
    btn.disabled = false;
    btn.classList.remove('loading');
    btn.textContent = '重新分析';
  }
}

/* ---------------- 导出 ---------------- */

async function copySummary() {
  if (!state.result) { showBanner('请先运行诊断', true); return; }
  const text = buildSummaryText(state.result, state.center, state.brand);
  try {
    await navigator.clipboard.writeText(text);
    showBanner('诊断摘要已复制到剪贴板。', false);
    setTimeout(hideBanner, 2200);
  } catch {
    showBanner('复制失败，请手动选中结果区文字。', true);
  }
}

/* ---------------- 提示条 ---------------- */

function showBanner(msg, isError) {
  const b = $('banner');
  b.textContent = msg;
  b.className = 'banner' + (isError ? ' error' : '');
  b.hidden = false;
}

/** 隐藏顶部提示条 */
function hideBanner() {
  $('banner').hidden = true;
}
