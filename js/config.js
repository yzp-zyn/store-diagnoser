/* ============================================================
   高德开放平台配置
   1. 打开 https://console.amap.com/dev/key/app
   2. 创建应用 → 添加 Key → 服务平台选「Web端 (JS API)」
   3. 在同一个 Key 详情页生成「安全密钥 jscode」
   4. 把两个值填到下面
   5. 回到 Key 设置里配置域名白名单：localhost、127.0.0.1、你的 github.io 域名
   ============================================================ */

window.AMAP_CONFIG = {
  key: '3006496dbdc048e54ad610a2af9999e9',          // ← 填 JS API 的 Key
  securityJsCode: '251efb2ad697722baf1727e3ca9cef0a', // ← 填安全密钥 jscode
  version: '2.0'
};

/* 安全密钥必须在加载 AMap 之前设置 */
window._AMapSecurityConfig = {
  securityJsCode: window.AMAP_CONFIG.securityJsCode
};
