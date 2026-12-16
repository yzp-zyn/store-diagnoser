import fs from 'node:fs';
import vm from 'node:vm';

const ctx = { console, window: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('js/data.js', 'utf8'), ctx);
vm.runInContext(fs.readFileSync('js/core.js', 'utf8'), ctx);

const S = ctx.window.SAMPLE_DATA.stores;
const stores = S.map(s => ({ name: s.name, address: s.address, lnglat: s.lnglat }));
const { matrix, stores: enriched } = ctx.buildDistanceMatrix(stores);

console.log('--- 两两距离（V1 实测应为 231.1 / 200.3 / 153.0）---');
for (let i = 0; i < enriched.length; i++) {
  for (let j = i + 1; j < enriched.length; j++) {
    console.log(
      enriched[i].name.slice(7, 22), '<->', enriched[j].name.slice(7, 22),
      '=', matrix[i][j].toFixed(1), 'm'
    );
  }
}

console.log('\n--- 最近邻与风险分级 ---');
enriched.forEach(s => {
  console.log(s.name.slice(0, 24), '| nearest', s.nearest.toFixed(1), 'm |', s.grade.label, s.grade.rule);
});

const r = ctx.summarize(stores, 400, null);
console.log('\n--- 网络汇总（样例半径 400 米）---');
console.log('门店数     :', r.total);
console.log('分析面积   :', r.areaKm2.toFixed(2), 'km2');
console.log('门店密度   :', r.density.toFixed(2), '家/km2');
console.log('最近两店   :', r.minPair.toFixed(1), 'm');
console.log('   ', r.minPairNames.map(n => n.slice(0, 16)).join('  ↔  '));
console.log('平均间距   :', r.avgPair.toFixed(1), 'm');
console.log('全网跨度   :', r.maxPair.toFixed(1), 'm');
console.log('诊断结论   :', r.verdict.label, '/', r.verdict.rule);
console.log('风险分布   :', JSON.stringify(r.counts));

const ok = Math.abs(matrix[0][1] - 231.1) < 1 &&
  Math.abs(matrix[0][2] - 153.0) < 1 &&
  Math.abs(matrix[1][2] - 200.3) < 1;

console.log('\n--- 校验 ---');
console.log(ok ? '✓ 通过：与千屿平台实测值一致' : '✗ 失败：与实测值不符');
process.exit(ok ? 0 : 1);
