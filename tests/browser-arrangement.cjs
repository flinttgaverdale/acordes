'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const os = require('node:os');
const { chromium } = require('playwright');

const repo = path.resolve(__dirname, '..');
const base = process.env.ACORDES_TEST_URL || 'http://127.0.0.1:3000/acordes/';
const old = process.env.ACORDES_V18_DIR;
const legacy = process.env.ACORDES_V17_DIR;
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
    assert.equal(await page.locator('#soloView').getAttribute('aria-pressed'),'true');
    assert.ok(await page.locator('#shapes .diag').count()>=3);
    assert.equal(await preset.locator('option').count(),5);
    await preset.selectOption('openG');
    assert.equal((await page.locator('#strings').innerText()).replace(/\s/g,''),'DGDGBD');
    await preset.selectOption('standard');
    await page.locator('#circle [data-key="G"][data-mode="maj"]').click();
    await page.locator('#duoView').click();
    const reference=page.locator('[data-voicing="standard:3-2-0-4-x-x"]');
    assert.match(await reference.innerText(),/3–2–0–4–×–×/);
    await reference.locator('summary').click();
    assert.match(await reference.innerText(),/G2 · B2 · D3 · B3/);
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
    assert.equal(await page.locator('#motionPanel').isVisible(),false);
    await page.locator('#circle [data-key="C"][data-mode="maj"]').click();
    assert.equal(await page.locator('#motionPanel').getAttribute('open'),null);
    assert.match(await page.locator('#motionLabel').innerText(),/G → C/);
    assert.equal(await page.locator('#motionPanel input').count(),0);
    const diagrams = await page.locator('#duoPairs svg.diag').evaluateAll(nodes=>nodes.map(svg=>({
      start:Number(svg.dataset.start), frets:[...svg.querySelectorAll('g[data-string]')].map(g=>g.dataset.fret),
      visible:svg.getBoundingClientRect().width,
    })));
    assert.ok(diagrams.length>=4 && diagrams.every(d=>d.frets.length===6 && d.visible>=90));
    assert.ok(diagrams.some(d=>d.start>1 && d.frets.includes('0')));
    if (axe) {
      await page.addScriptTag({path:axe});
      const violations=await page.evaluate(async () => (await axe.run({
        runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','best-practice']},
      })).violations.map(({id,nodes})=>[id,nodes.map(node=>node.target)]));
      assert.deepEqual(violations,[]);
    }
    if (shots) await page.screenshot({path:shots+'/acordes-390-cgdggd.png',fullPage:true});
    await page.context().setOffline(true);
    await page.reload();
    assert.equal(await preset.inputValue(),'cgdggd');
    assert.ok(await page.locator('#shapes .diag').first().isVisible());
    await page.locator('#duoView').click();
    assert.ok(await page.locator('#duoPairs .duo-main .diag').isVisible());
    assert.deepEqual(errors,[]);
    console.log('PASS cinco afinaciones, G de referencia, consulta y enlace contextual, PWA instalable y dúo offline');
  } finally {
    await persistent.close();
    await fs.rm(profile,{recursive:true,force:true});
  }
}

async function update() {
  if (!old) return;
  let revision=legacy ? 17 : 18;
  const server=http.createServer(async (req,res)=>{
    const url=new URL(req.url,'http://localhost');
    if (url.pathname==='/health') { res.writeHead(200,{'Content-Type':'text/html'}).end('<title>Ready</title>'); return; }
    if (!url.pathname.startsWith('/acordes/')) { res.writeHead(404).end(); return; }
    const asset=url.pathname.slice('/acordes/'.length)||'index.html';
    try {
      const body=await fs.readFile(path.join(revision===17?legacy:revision===18?old:repo,asset));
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
    if (legacy) {
      assert.ok(await page.evaluate(async ()=>(await caches.keys()).includes('acordes-circulo-v17')));
      revision=18;
      await page.evaluate(async ()=>(await navigator.serviceWorker.getRegistration()).update());
      await page.waitForFunction(async ()=>(await navigator.serviceWorker.getRegistration()).waiting);
      await page.close();
      control=await context.newPage();
      await control.goto(new URL('/health',local).href);
      await control.waitForFunction(async scope=>{
        const registration=await navigator.serviceWorker.getRegistration(scope);
        return registration?.active?.state==='activated' && !registration.waiting &&
          !(await caches.keys()).includes('acordes-circulo-v17');
      },local);
      page=await launchInstalled(control);
      await control.close();
    }
    await page.waitForFunction(async ()=>(await caches.keys()).includes('acordes-circulo-v18'));
    assert.equal(await page.locator('#preset').inputValue(),'dadgad');
    revision=19;
    await page.evaluate(async ()=>(await navigator.serviceWorker.getRegistration()).update());
    await page.locator('#updateApp').click();
    await page.waitForFunction(async ()=>(await caches.keys()).includes('acordes-circulo-v19') &&
      !(await caches.keys()).includes('acordes-circulo-v18'));
    const upgraded=await context.newCDPSession(page);
    assert.equal((await upgraded.send('Page.getAppManifest')).manifest.id,manifestId);
    await context.setOffline(true);
    await page.goto(local+'index.html?offline=1');
    assert.equal(await page.locator('#preset').inputValue(),'dadgad');
    assert.ok(await page.locator('#shapes .diag').first().isVisible());
    console.log('PASS PWA instalada en Chromium, actualización '+(legacy?'v17→v18→v19':'v18→v19')+' con ID y afinación persistentes e inicio offline');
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
