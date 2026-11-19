// Uso: NODE_PATH=$(npm root -g) node render.cjs
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  for (const [n, h, o] of [
    ['story', 1920, 'chino-workout-antropometria-story.png'],
    ['feed', 1350, 'chino-workout-antropometria-feed.png'],
  ]) {
    const f = path.join(__dirname, n + '.html');
    if (!require('fs').existsSync(f)) continue;
    const p = await b.newPage({ viewport: { width: 1080, height: h }, deviceScaleFactor: 1 });
    await p.goto('file://' + f);
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(__dirname, '..', o) });
    console.log(o);
  }
  await b.close();
})();
