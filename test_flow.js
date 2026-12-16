import fs from 'node:fs';
import vm from 'node:vm';

const ctx = { console, window: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('js/data.js', 'utf8'), ctx);
vm.runInContext(fs.readFileSync('js/core.js', 'utf8'), ctx);

const S = ctx.window.SAMPLE_DATA.stores.map(s => ({
  name: s.name, address: s.address, type: s.type, lnglat: s.lnglat
}));

const r = ctx.summarize(S, 400, null);

console.log('=== 关店模拟：哪家最不心疼（按流失率升序） ===\n');

r.closeRank.forEach((c, i) => {
  console.log(`${i + 1}. ${c.name}`);
  console.log(`   店型 ${c.type} | 最近同牌 ${Math.round(c.nearest)} 米 | 规则判定 ${c.grade.label}`);
  console.log(`   关掉后流失率 ${(c.lossRate * 100).toFixed(1)}%`);
  c.sim.top.forEach(t => {
    console.log(`     → ${t.name.slice(0, 22)}  承接 ${(t.share * 100).toFixed(1)}%  (${Math.round(t.distance)} 米, 到店意愿 ${(t.reach * 100).toFixed(0)}%)`);
  });
  console.log('');
});

const best = r.closeRank[0];
const worst = r.closeRank[r.closeRank.length - 1];

console.log('=== 结论 ===');
console.log(`建议优先评估关闭：${best.name}（流失仅 ${(best.lossRate * 100).toFixed(1)}%）`);
console.log(`最不该关的是：${worst.name}（流失 ${(worst.lossRate * 100).toFixed(1)}%）`);
console.log(`两者差 ${((worst.lossRate - best.lossRate) * 100).toFixed(1)} 个百分点`);

console.log('\n=== 可复制摘要 ===');
console.log(ctx.buildSummaryText(r, [113.322671, 23.132407], '瑞幸咖啡'));
