'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const os = require('node:os');
const { chromium } = require('playwright');

const repo = path.resolve(__dirname, '..');
const base = process.env.ACORDES_TEST_URL || 'http://127.0.0.1:3000/acordes/';
const versions = {
  17:process.env.ACORDES_V17_DIR,
  18:process.env.ACORDES_V18_DIR,
  19:process.env.ACORDES_V19_DIR,
  20:process.env.ACORDES_V20_DIR,
  21:repo,
};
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

    assert.ok(await page.locator('#welcomeCover').isVisible());
    await page.locator('#welcomeEnter').click();
    const preset=page.locator('#preset');
    assert.equal(await page.locator('#soloView').getAttribute('aria-pressed'),'true');
    assert.ok(await page.locator('#shapes .diag').count()>=3);
    assert.equal(await preset.locator('option').count(),5);
    await preset.selectOption('openG');
    assert.equal((await page.locator('#strings').innerText()).replace(/\s/g,''),'DGDGBD');
    await preset.selectOption('standard');
    const keyPanel=page.locator('#keyPanel');
    await keyPanel.locator('summary').click();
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
    await keyPanel.locator('summary').click();
    assert.equal(await page.locator('#motionPanel').getAttribute('open'),null);
    assert.match(await page.locator('#motionLabel').innerText(),/G → C/);
    assert.equal(await page.locator('#motionPanel input').count(),0);
    const diagrams = await page.locator('#duoPairs svg.diag').evaluateAll(nodes=>nodes.map(svg=>({
      start:Number(svg.dataset.start), frets:[...svg.querySelectorAll('g[data-string]')].map(g=>g.dataset.fret),
      visible:svg.getBoundingClientRect().width,
      marks:[...svg.querySelectorAll('g[data-string]')].map(g=>({
        x:g.querySelector('text').getAttribute('x'),
        y:g.querySelector('circle')?.getAttribute('cy'),
        circleX:g.querySelector('circle')?.getAttribute('cx'),
      })),
      barres:[...svg.querySelectorAll('.diag-barre')].map(bar=>({
        fret:Number(bar.dataset.fret), first:Number(bar.dataset.first), last:Number(bar.dataset.last),
        y:Number(bar.getAttribute('y1')),
      })),
    })));
    assert.ok(diagrams.length>=4 && diagrams.every(d=>d.frets.length===6 && d.visible>=90));
    assert.ok(diagrams.some(d=>d.start>1 && d.frets.includes('0')));
    for (const diagram of diagrams) {
      diagram.frets.forEach((fret,i)=>{
        const mark=diagram.marks[i];
        assert.equal(Number(mark.x),30+22*i);
        if (fret==='x') {
          assert.equal(mark.y,undefined);
          return;
        }
        assert.equal(mark.circleX,mark.x);
        assert.equal(Number(mark.y),fret==='0'?24:48+24*(Number(fret)-diagram.start));
      });
      for (const bar of diagram.barres) {
        assert.ok(bar.first>bar.last);
        assert.equal(bar.y,48+24*(bar.fret-diagram.start));
        assert.equal(Number(diagram.frets[6-bar.first]),bar.fret);
        assert.equal(Number(diagram.frets[6-bar.last]),bar.fret);
      }
    }
    if (axe) {
      await page.addScriptTag({path:axe});
      const violations=await page.evaluate(async () => (await axe.run({
        runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','best-practice']},
      })).violations.map(({id,nodes})=>[id,nodes.map(node=>node.target)]));
      assert.deepEqual(violations,[]);
    }
    if (shots) await page.screenshot({path:shots+'/acordes-390-cgdggd.png',fullPage:true});
    const favorite=page.locator('#favoriteToggle');
    await favorite.click();
    assert.equal(await favorite.getAttribute('aria-pressed'),'true');
    const panel=page.locator('#favoritesPanel');
    await panel.locator('summary').click();
    assert.equal(await panel.locator('li').count(),1);
    const exported=page.waitForEvent('download');
    await page.locator('#exportFavorites').click();
    const file=await exported;
    assert.equal(file.suggestedFilename(),'acordes-favoritos.json');
    const copy=JSON.parse(await fs.readFile(await file.path(),'utf8'));
    assert.deepEqual(copy,{version:1,favorites:[{tuning:'cgdggd',root:'C',quality:'maj'}]});
    const upload=page.locator('#favoritesFile');
    const input=contents=>({name:'favoritos.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(contents))});
    await upload.setInputFiles(input({version:1,favorites:[...copy.favorites,{tuning:'openG',root:'D',quality:'m7'}]}));
    await page.waitForFunction(()=>document.querySelector('#favoriteCount').textContent==='2');
    await upload.setInputFiles(input({version:1,favorites:[{tuning:'__proto__',root:'D',quality:'m7'}]}));
    await page.waitForFunction(()=>document.querySelector('#favoritesStatus').textContent.includes('Elige'));
    assert.equal(await panel.locator('li').count(),2);
    await panel.getByRole('button',{name:'Dm7 Open G'}).click();
    assert.equal(await preset.inputValue(),'openG');
    assert.equal(await page.locator('#chosenChord').innerText(),'Dm7');
    assert.equal(await favorite.getAttribute('aria-pressed'),'true');
    await favorite.click();
    assert.equal(await panel.locator('li').count(),1);
    await preset.selectOption('cgdggd');

    await page.context().setOffline(true);
    await page.reload();
    assert.ok(await page.locator('#welcomeCover').isVisible());
    await page.locator('#welcomeEnter').click();
    assert.equal(await preset.inputValue(),'cgdggd');
    assert.ok(await page.locator('#shapes .diag').first().isVisible());
    assert.equal(await favorite.getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('#favoriteCount').textContent(),'1');
    await page.locator('#duoView').click();
    assert.ok(await page.locator('#duoPairs .duo-main .diag').isVisible());
    assert.deepEqual(errors,[]);
    console.log('PASS cinco afinaciones, G de referencia, consulta y enlace contextual, favoritos con exportación e importación, PWA instalable y dúo offline');
  } finally {
    await persistent.close();
    await fs.rm(profile,{recursive:true,force:true});
  }
}

async function update() {
  if (!versions[20]) return;
  const sequence=versions[17]&&versions[18]&&versions[19] ? [17,18,19,20,21] : [20,21];
  let revision=sequence[0];
  const server=http.createServer(async (req,res)=>{
    const url=new URL(req.url,'http://localhost');
    if (url.pathname==='/health') { res.writeHead(200,{'Content-Type':'text/html'}).end('<title>Ready</title>'); return; }
    if (!url.pathname.startsWith('/acordes/')) { res.writeHead(404).end(); return; }
    const asset=url.pathname.slice('/acordes/'.length)||'index.html';
    try {
      const body=await fs.readFile(path.join(versions[revision],asset));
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
    let installed=false;
    let page=control;
    try {
      await setup.send('PWA.install',{manifestId,installUrlOrBundleUrl:local});
      await setup.send('PWA.changeAppUserSettings',{manifestId,displayMode:'standalone'});
      page=await launchInstalled(control);
      installed=true;
      await control.close();
    } catch (error) {
      // Some Chromium builds do not implement installation via CDP. Keep
      // the persistent-profile update and offline assertions mandatory.
      if(!/Protocol error \(PWA\.install\): .*wasn't found/.test(String(error))) throw error;
      console.log('LIMIT: PWA.install is unavailable in this Chromium; testing the update in a persistent profile, not standalone launch.');
    }
    await page.locator('#preset').selectOption('dadgad');
    for (const next of sequence.slice(1)) {
      const current=revision;
      await page.waitForFunction(async v=>(await caches.keys()).includes('acordes-circulo-v'+v),current);
      revision=next;
      await page.evaluate(async ()=>(await navigator.serviceWorker.getRegistration()).update());
      await page.waitForFunction(async ()=>(await navigator.serviceWorker.getRegistration()).waiting);
      if (current===17) {
        await page.close();
        control=await context.newPage();
        await control.goto(new URL('/health',local).href);
        await control.waitForFunction(async scope=>{
          const registration=await navigator.serviceWorker.getRegistration(scope);
          return registration?.active?.state==='activated' && !registration.waiting &&
            !(await caches.keys()).includes('acordes-circulo-v17');
        },local);
        if(installed){
          page=await launchInstalled(control);
          await control.close();
        }else{
          page=control;
          await page.goto(manifestId);
        }
      } else {
        await Promise.all([
          page.waitForEvent('framenavigated',{predicate:frame=>frame===page.mainFrame()}),
          page.locator('#updateApp').click(),
        ]);
        await page.waitForFunction(async ({oldCache,newCache})=>{
          const keys=await caches.keys();
          return keys.includes(newCache)&&!keys.includes(oldCache);
        },{oldCache:'acordes-circulo-v'+current,newCache:'acordes-circulo-v'+next});
      }
      await page.waitForFunction(()=>document.querySelector('#preset option[value=dadgad]'));
      assert.equal(await page.locator('#preset').inputValue(),'dadgad');
    }
    const upgraded=await context.newCDPSession(page);
    assert.equal((await upgraded.send('Page.getAppManifest')).manifest.id,manifestId);
    await context.setOffline(true);
    await page.goto(local+'index.html?offline=1');
    assert.ok(await page.locator('#welcomeCover').isVisible(),'Updated installed PWA opens its cover offline');
    await page.locator('#welcomeEnter').click();
    assert.equal(await page.locator('#preset').inputValue(),'dadgad');
    assert.ok(await page.locator('#shapes .diag').first().isVisible());
    assert.ok(await page.locator('#favoriteToggle').isVisible());
    console.log('PASS '+(installed?'PWA instalada en Chromium':'Actualización en perfil persistente Chromium')+', '+sequence.map(v=>'v'+v).join('→')+' con ID y afinación persistentes e inicio offline');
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
