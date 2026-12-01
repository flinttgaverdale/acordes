'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const os = require('node:os');
const { chromium } = require('playwright');

const repo = path.resolve(__dirname, '..');
const base = process.env.ACORDES_TEST_URL || 'http://127.0.0.1:3000/acordes/';
const old = process.env.ACORDES_V17_DIR;
const shots = process.env.ACORDES_SCREENSHOTS;
const axe = process.env.ACORDES_AXE_SCRIPT;
const types = { '.html':'text/html', '.css':'text/css', '.mjs':'text/javascript', '.js':'text/javascript',
  '.json':'application/json', '.png':'image/png', '.woff2':'font/woff2' };

async function arrange() {
  const profile=await fs.mkdtemp(path.join(os.tmpdir(),'acordes-chromium-'));
  const persistent=await chromium.launchPersistentContext(profile,{
    headless:true,executablePath:process.env.ACORDES_CHROMIUM,
    viewport:{width:390,height:844},hasTouch:true,isMobile:true,
  });
  const page=persistent.pages()[0];
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  try {
    await page.goto(base);
    await page.waitForFunction(()=>navigator.serviceWorker.controller);
    const cdp = await page.context().newCDPSession(page);
    const {manifest} = await cdp.send('Page.getAppManifest');
    const {installabilityErrors} = await cdp.send('Page.getInstallabilityErrors');
    assert.match(manifest.display,/^(?:k)?standalone$/i);
    assert.ok(manifest.icons.some(icon=>icon.sizes==='512x512'));
    assert.equal(installabilityErrors.length,0,
      JSON.stringify(installabilityErrors));

    const preset=page.locator('#preset');
    assert.equal(await preset.locator('option').count(),5);
    await preset.selectOption('openG');
    assert.equal((await page.locator('#strings').innerText()).replace(/\s/g,''),'DGDGBD');
    await preset.selectOption('standard');
    await page.locator('#circle [data-key="G"][data-mode="maj"]').click();
    assert.match(await page.locator('#duoPairs').innerText(),/3 · 2 · 0 · 4 · × · ×/);
    assert.match(await page.locator('#duoPairs').innerText(),/G2 · B2 · D3 · B3/);
    const principal=page.locator('#principalShape');
    await principal.selectOption({index:1});
    assert.ok(await principal.evaluate(el=>document.activeElement===el));

    await page.locator('#extraToggle').click();
    await page.locator('#quality').selectOption('13');
    assert.match(await page.locator('#chosenChord').innerText(),/13$/);
    await page.locator('#pianoTab').click();
    assert.equal(await page.locator('#motionPanel').isVisible(),false);
    await page.locator('#guitarTab').click();
    assert.equal(await page.locator('#quality').inputValue(),'13');
    await page.locator('#extraToggle').click();

    await preset.selectOption('cgdggd');
    assert.deepEqual(await page.locator('#strings .stringnote').evaluateAll(nodes=>nodes.map(el=>el.title)),
      ['C2','G2','D3','G3','G3','D4']);
    if (!(await page.locator('#motionPanel').getAttribute('open')) && !(await page.locator('#motionPanel').evaluate(el=>el.open))) {
      await page.locator('#motionPanel > summary').click();
    }
    await page.locator('#motionPreset').selectOption('G D Em C');
    assert.equal(await page.locator('#motionSteps .motion-phase').count(),4);
    assert.equal(await page.locator('#motionRoute option').count(),3);
    const original = await page.locator('#motionSteps').innerText();
    await page.locator('#motionRoute').selectOption({index:1});
    assert.notEqual(await page.locator('#motionSteps').innerText(),original);
    await page.locator('#motionStyle').selectOption('bordones');
    assert.equal(await page.locator('#motionSteps .motion-phase').count(),4);
    if (axe) {
      await page.addScriptTag({path:axe});
      const violations=await page.evaluate(async () => (await axe.run({
        runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','best-practice']},
      })).violations.map(({id,nodes})=>[id,nodes.map(node=>node.target)]));
      assert.deepEqual(violations,[]);
    }
    if (shots) await page.screenshot({path:shots+'/acordes-390-cgdggd.png',fullPage:true});
    await page.locator('#motionChords').fill('G error');
    await page.locator('#motionForm button').click();
    assert.match(await page.locator('#motionStatus').innerText(),/dos y ocho/);
    await page.context().setOffline(true);
    await page.reload();
    assert.equal(await preset.inputValue(),'cgdggd');
    await page.locator('#motionPanel > summary').click();
    await page.locator('#motionPreset').selectOption('Em C G D');
    assert.equal(await page.locator('#motionSteps .motion-phase').count(),4);
    assert.deepEqual(errors,[]);
    console.log('PASS cinco afinaciones, G de referencia, controles de trayectorias, PWA instalable y dúo offline');
  } finally {
    await persistent.close();
    await fs.rm(profile,{recursive:true,force:true});
  }
}

async function update() {
  if (!old) return;
  let revision=17;
  const server=http.createServer(async (req,res)=>{
    const url=new URL(req.url,'http://localhost');
    if (url.pathname==='/health') { res.writeHead(200,{'Content-Type':'text/html'}).end('<title>Ready</title>'); return; }
    if (!url.pathname.startsWith('/acordes/')) { res.writeHead(404).end(); return; }
    const asset=url.pathname.slice('/acordes/'.length)||'index.html';
    try {
      let body=await fs.readFile(path.join(revision===17?old:repo,asset));
      if (revision===19 && asset==='service-worker.js') {
        body=body.toString().replace('acordes-circulo-v18','acordes-circulo-v19');
      }
      res.writeHead(200,{'Content-Type':types[path.extname(asset)]||'text/plain','Cache-Control':'no-store'}).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const local='http://127.0.0.1:'+server.address().port+'/acordes/';
  const profile=await fs.mkdtemp(path.join(os.tmpdir(),'acordes-upgrade-'));
  const context=await chromium.launchPersistentContext(profile,{
    headless:true,executablePath:process.env.ACORDES_CHROMIUM,
  });
  const manifestId=local+'index.html';
  async function launchInstalled(control) {
    const session=await context.newCDPSession(control);
    const opened=context.waitForEvent('page');
    const {targetId}=await session.send('PWA.launch',{manifestId});
    const page=await opened;
    const {targetInfo}=await session.send('Target.getTargetInfo',{targetId});
    assert.equal(targetInfo.url,manifestId);
    await page.waitForURL(manifestId);
    await page.waitForFunction(()=>matchMedia('(display-mode: standalone)').matches);
    return page;
  }
  try {
    let control=context.pages()[0];
    await control.goto(local);
    await control.waitForFunction(()=>navigator.serviceWorker.controller);
    const setup=await context.newCDPSession(control);
    assert.equal((await setup.send('Page.getAppManifest')).manifest.id,manifestId);
    await setup.send('PWA.install',{manifestId,installUrlOrBundleUrl:local});
    await setup.send('PWA.changeAppUserSettings',{manifestId,displayMode:'standalone'});
    let page=await launchInstalled(control);
    await control.close();
    await page.locator('#preset').selectOption('dadgad');
    assert.ok(await page.evaluate(async ()=>(await caches.keys()).includes('acordes-circulo-v17')));
    revision=18;
    await page.evaluate(async ()=>(await navigator.serviceWorker.getRegistration()).update());
    await page.waitForFunction(async ()=>(await navigator.serviceWorker.getRegistration()).waiting);
    assert.match(await page.locator('#engineInfo').innerText(),/v14/);
    await page.close();
    control=await context.newPage();
    await control.goto(new URL('/health',local).href);
    await control.waitForFunction(async scope=>{
      const registration=await navigator.serviceWorker.getRegistration(scope);
      return registration?.active?.state==='activated' && !registration.waiting &&
        !(await caches.keys()).includes('acordes-circulo-v17');
    },local);
    page=await launchInstalled(control);
    const upgraded=await context.newCDPSession(page);
    assert.equal((await upgraded.send('Page.getAppManifest')).manifest.id,manifestId);
    await control.close();
    await page.waitForFunction(()=>document.querySelector('#preset option[value=openG]'));
    assert.equal(await page.locator('#preset').inputValue(),'dadgad');
    await page.waitForFunction(async ()=>(await caches.keys()).includes('acordes-circulo-v18') &&
      !(await caches.keys()).includes('acordes-circulo-v17'));
    revision=19;
    await page.evaluate(async ()=>(await navigator.serviceWorker.getRegistration()).update());
    await page.locator('#updateApp').click();
    await page.waitForFunction(async ()=>(await caches.keys()).includes('acordes-circulo-v19') &&
      !(await caches.keys()).includes('acordes-circulo-v18'));
    await context.setOffline(true);
    await page.goto(local+'index.html?offline=1');
    assert.equal(await page.locator('#preset').inputValue(),'dadgad');
    assert.ok(await page.locator('#duoPairs .duo-main').isVisible());
    console.log('PASS PWA instalada y abierta con el lanzador de Chromium; actualización v17→v18 con ID y afinación persistentes; actualización posterior aceptada e inicio offline');
  } finally {
    await context.close();
    await fs.rm(profile,{recursive:true,force:true});
    await new Promise(resolve=>server.close(resolve));
  }
}

(async()=>{
  await arrange();
  await update();
})().catch(error=>{console.error(error);process.exitCode=1;});
