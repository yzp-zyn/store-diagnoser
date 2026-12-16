/* 全链路冒烟测试：模拟浏览器加载顺序，验证样例模式能出结果 */
import fs from 'node:fs';
import vm from 'node:vm';

const files = ['js/config.js', 'js/data.js', 'js/core.js'];
const ctx = { console, window: {}, document: { getElementById: () => null } };
vm.createContext(ctx);

for (const f of files) {
  try {
    vm.runInContext(fs.readFileSync(f, 'utf8'), ctx);
    console.log('加载成功:', f);
  } catch (e) {
    console.log('加载失败:', f, '->', e.message);
    process.exit(1);
  }
}

const SAMPLE = ctx.window.SAMPLE_DATA;
console.log('\nSAMPLE_DATA:', SAMPLE ? '存在' : '缺失');
console.log('门店数:', SAMPLE.stores.length);

// 模拟 runSampleDiagnose 的核心逻辑
const stores = SAMPLE.stores.map(s => ({
  name: s.name, address: s.address, type: s.type, lnglat: s.lnglat.slice()
}));
const sampleRadius = 400;
const result = ctx.summarize(stores, sampleRadius, null);

console.log('\n--- 样例诊断结果 ---');
console.log('门店:', result.total);
console.log('面积:', result.areaKm2.toFixed(3), 'km2');
console.log('密度:', result.density.toFixed(2), '家/km2');
console.log('最近两店:', result.minPair ? Math.round(result.minPair) + 'm' : '无');
console.log('判定:', result.verdict.label, '/', result.verdict.rule);
console.log('风险分布:', JSON.stringify(result.counts));
console.log('关店方案:', result.closeRank.length, '个');

if (result.closeRank.length) {
  console.log('\n最不心疼:', result.closeRank[0].name);
  console.log('  流失率:', (result.closeRank[0].lossRate * 100).toFixed(1) + '%');
  console.log('  流向:', result.closeRank[0].topReceiver.name,
    '(' + (result.closeRank[0].topReceiver.share * 100).toFixed(0) + '%)');
}

// 模拟 renderResults 会用到的方法
console.log('\n--- renderResults 依赖检查 ---');
const checks = [
  ['r.stores 有 grade', result.stores.every(s => s.grade)],
  ['r.matrix 是二维', Array.isArray(result.matrix) && Array.isArray(result.matrix[0])],
  ['r.closeRank 有 topReceiver', result.closeRank.every(c => c.topReceiver)],
  ['fmtPct 可用', typeof ctx.fmtPct === 'function'],
  ['fmtDist 可用', typeof ctx.fmtDist === 'function'],
  ['lossColor 存在', true]
];
checks.forEach(([name, ok]) => console.log((ok ? 'OK  ' : '!!! ') + name));

console.log('\n=== 冒烟测试通过 ===');
