import fs from 'node:fs';
import vm from 'node:vm';

const core = fs.readFileSync('js/core.js', 'utf8');

console.log('===== core.js 改动核实 =====');
console.log('spacingLevel 存在:', /spacingLevel/.test(core) ? '✓' : '✗ 改动A未应用');
console.log('order 数组存在:', /const order = \['extreme'/.test(core) ? '✓' : '✗');
console.log('strategy 支持 extreme:', /rl === 'extreme'/.test(core) ? '✓' : '✗ 改动B未应用');

const app = fs.readFileSync('js/app.js', 'utf8');
console.log('app.js 支持 extreme 颜色:', /lv === 'extreme'/.test(app) ? '✓' : '✗ 改动C未应用');

// 用 40 米场景实测
console.log('\n===== 逻辑实测：40 米间距 =====');
const ctx = { console, window: {} };
vm.createContext(ctx);
vm.runInContext(core, ctx);

const mk = (n, lng, lat, type) => ({ name: n, address: '', type: type || '商场高层型', lnglat: [lng, lat] });

// 两家店相距约 40 米（纬度差 0.00036 ≈ 40m）
const stores = [
  mk('瑞幸咖啡(富力盈凯店)', 113.32100, 23.13200),
  mk('瑞幸咖啡(珠江新城站C口店)', 113.32100, 23.13236),
  mk('瑞幸咖啡(远处店A)', 113.33000, 23.14000, '写字楼型'),
  mk('瑞幸咖啡(远处店B)', 113.31000, 23.12000, '通勤枢纽型')
];

const r = ctx.summarize(stores, 1200, 5, { beta: 0.0018, reachBase: 900 });
console.log('最近间距:', Math.round(r.minPair), '米');
console.log('redundancy.level:', r.redundancy.level);
console.log('redundancy.label:', r.redundancy.label);
console.log('spacingLevel:', r.redundancy.spacingLevel);
console.log('lossLevel:', r.redundancy.lossLevel);
console.log('strategy.label:', r.strategy.label);
console.log('density:', r.density.toFixed(2));
console.log('最低流失率:', (r.closeRank[0].lossRate * 100).toFixed(1) + '%');

const ok = r.redundancy.level === 'extreme' && r.strategy.label === '过度加密';
console.log('\n' + (ok ? '✓ 逻辑正确：40米 → 铺位级加密 → 过度加密' : '✗ 逻辑仍有问题'));
