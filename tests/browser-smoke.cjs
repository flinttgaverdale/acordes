'use strict';

const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const base = process.env.ACORDES_TEST_URL || 'http://127.0.0.1:4253/';
const shots = process.env.ACORDES_SCREENSHOTS;
const axe = process.env.ACORDES_AXE_SCRIPT;

async function validateLayout(page, state) {
  const { viewport, documentWidth } = await page.evaluate(() => ({
    viewport: innerWidth,
    documentWidth: document.documentElement.scrollWidth,
  }));
  assert.ok(documentWidth <= viewport, state + ' must fit the viewport');
  if (axe) {
    await page.addScriptTag({ path: axe });
    const violations = await page.evaluate(async () => {
      const report = await window.axe.run({
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'] },
      });
      return report.violations.map(({ id, nodes }) => [id, nodes.map(node => node.target)]);
    });
    assert.deepEqual(violations, [], state + ' accessibility');
  }
}

async function smoke(browser, width, height) {
  const mobile = width < 1024;
  const context = await browser.newContext({
    viewport: { width, height }, hasTouch: mobile, isMobile: mobile,
  });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(new URL('manifest.json', base).href);
    await page.evaluate(() => caches.open('cinematico-studio-test'));
    await page.goto(base);
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    assert.ok(await page.evaluate(async () => (await caches.keys()).includes('cinematico-studio-test')));

    assert.ok(await page.locator('#welcomeCover').isVisible(),'Cover opens first');
    assert.equal(await page.locator('#studioShell').isVisible(),false);
    assert.ok((await page.locator('#welcomeEnter').boundingBox()).height>=48);
    assert.equal(await page.locator('meta[name="acordes-design"]').getAttribute('content'),'senda.2');
    await validateLayout(page,'Portada');
    if(shots) {
      await page.evaluate(()=>document.fonts.ready);
      await page.screenshot({path:shots+'/acordes-'+width+'-portada.png',fullPage:true});
    }
    await page.locator('#welcomeEnter').focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#welcomeCover').isVisible(),false);
    assert.equal(await page.locator('#preset').inputValue(), 'openD');
    await page.locator('#preset').selectOption('dadgad');
    assert.equal(await page.locator('#strings').innerText().then(text => text.replace(/\s/g, '')), 'DADGAD');
    await page.locator('#preset').selectOption('openD');
    await page.locator('#soloView').click();
    assert.ok(await page.locator('#shapes .diag').first().isVisible());
    await validateLayout(page, 'Guitarra individual');
    if (width < 430) {
      assert.equal(await page.locator('#keyPanel').evaluate(el=>el.open),false);
      const bounds = await page.locator('#shapes .diag').first().boundingBox();
      assert.ok(bounds.y < height && bounds.width >= 112,'First diagram should start in the first mobile viewport');
    }
    if (shots) {
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({path:shots+'/acordes-'+width+'-consulta.png',fullPage:true});
    }

    const keyPanel = page.locator('#keyPanel');
    if (!await keyPanel.evaluate(el => el.open)) await keyPanel.locator('summary').click();
    const sector = page.locator('#circle [data-key="G"][data-mode="maj"]');
    await sector.focus();
    await page.keyboard.press('Enter');
    assert.equal(await sector.getAttribute('aria-pressed'), 'true');
    assert.equal(await sector.evaluate(el => document.activeElement === el), true);
    if (width < 760) await keyPanel.locator('summary').click();
    const chord = page.locator('[data-degree="3"]');
    await chord.focus();
    await page.keyboard.press('Space');
    assert.equal(await chord.getAttribute('aria-pressed'), 'true');
    assert.equal(await chord.evaluate(el => document.activeElement === el), true);

    await page.locator('#duoView').click();
    assert.ok(await page.locator('#duoPairs .duo-main').isVisible());
    await page.locator('[data-degree="0"]').click();
    await page.locator('#motionPanel > summary').click();
    assert.match(await page.locator('#motionLabel').innerText(),/C → G/);
    assert.ok(await page.locator('#motionBody').isVisible());
    await validateLayout(page, 'Dúo y conducción de voces');
    if (shots) {
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: shots + '/acordes-' + width + '-guitarra.png', fullPage: true });
    }

    await page.locator('#extraToggle').click();
    await page.locator('#quality').selectOption('m7');
    await page.locator('#pianoTab').click();
    assert.equal(await page.locator('#quality').inputValue(), 'maj', 'Use an available quality after switching instruments');
    assert.equal(await page.locator('#pianoTab').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#tuningPanel').isVisible(), false);
    await page.locator('#extraToggle').focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#extraToggle').getAttribute('aria-expanded'), 'false');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#extraToggle').getAttribute('aria-expanded'), 'true');
    await page.locator('#root').selectOption('C');
    await page.locator('#quality').selectOption('7');
    assert.ok(await page.locator('.piano-card').count() > 1);
    assert.match(await page.locator('#notesLine').innerText(), /C · E · G · Bb/);
    await validateLayout(page, 'Piano e inversiones');
    if (shots) await page.screenshot({ path: shots + '/acordes-' + width + '-piano.png', fullPage: true });

    await page.locator('#welcomeHome').click();
    assert.ok(await page.locator('#welcomeCover').isVisible());
    await page.locator('#welcomeEnter').click();
    assert.ok(await page.locator('.piano-card').first().isVisible(),'Return to cover retains current instrument');
    await context.setOffline(true);
    await page.goto(new URL('./index.html?offline=1', base).href);
    assert.ok(await page.locator('#welcomeCover').isVisible(),'Cover available offline');
    await page.locator('#welcomeEnter').click();
    const fonts = await page.evaluate(async () => {
      const faces = await Promise.all([
        document.fonts.load('650 24px Manrope'),
        document.fonts.load('600 16px Inter'),
        document.fonts.load('400 12px "IBM Plex Mono"'),
      ]);
      return faces.map(family => family[0]?.status);
    });
    assert.deepEqual(fonts, ['loaded', 'loaded', 'loaded']);
    if (!await keyPanel.evaluate(el => el.open)) await keyPanel.locator('summary').click();
    assert.ok(await page.locator('#circle .wheel-sector').first().isVisible());
    await page.locator('#pianoTab').click();
    assert.ok(await page.locator('.piano-card').first().isVisible());
    assert.deepEqual(errors, []);
    console.log('PASS ' + width + ' × ' + height + ' · guitar, piano, keyboard, offline fonts and isolated caches');
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.ACORDES_CHROMIUM });
  try {
    for (const [width, height] of [[320, 740], [390, 844], [834, 1112], [1440, 1000]]) {
      await smoke(browser, width, height);
    }
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
