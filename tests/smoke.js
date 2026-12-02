// Browser smoke test for a built course: loads every page on desktop and phone
// widths and fails on JS errors, Mermaid syntax errors or horizontal overflow.
// Usage: node tests/smoke.js courses/<slug> [screenshot-dir]
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const site = path.resolve(process.argv[2]); const shots = process.argv[3];
  const data = require('fs').readFileSync(site + '/course-data.js', 'utf8');
  const ids = [...data.matchAll(/"id":"(m\d\d)","title"/g)].map(m => m[1]);
  const routes = ['', ...ids.map(i => i + '/preview'), 'map', 'glossary', 'review'];
  const browser = await chromium.launch(); const problems = [];
  for (const [vpName, viewport] of [['desktop', { width: 1280, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
    const page = await browser.newPage({ viewport });
    page.on('pageerror', e => problems.push(`${vpName} ${page.url().split('#')[1] || '/'}: ${e.message}`));
    for (const r of routes) {
      await page.goto('file://' + site + '/index.html#/' + r); await page.waitForTimeout(r.startsWith('m') ? 1500 : 300);
      const res = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        mermaidErrors: [...document.querySelectorAll('.mermaid')].filter(m => /Syntax error|Parse error/i.test(m.textContent)).length,
        blocks: document.querySelectorAll('article.block').length,
      }));
      if (res.overflow > 2) problems.push(`${vpName} #/${r}: horizontal overflow ${res.overflow}px`);
      if (res.mermaidErrors) problems.push(`${vpName} #/${r}: ${res.mermaidErrors} Mermaid diagram(s) failed to render`);
      if (r.startsWith('m') && !res.blocks) problems.push(`${vpName} #/${r}: no blocks rendered`);
      if (shots && (r === '' || r === ids[0] + '/preview')) await page.screenshot({ path: `${shots}/${vpName}-${r.replace(/\W/g, '') || 'home'}.png`, fullPage: true });
    }
    await page.close();
  }
  await browser.close();
  console.log(problems.length ? problems.join('\n') : `✓ ${routes.length} pages × 2 viewports OK`);
  process.exit(problems.length ? 1 : 0);
})();
