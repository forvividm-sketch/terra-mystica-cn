'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {pathToFileURL} = require('node:url');

function installedPlaywright() {
  try { return require('playwright'); }
  catch (err) {
    if (!process.env.APPDATA || err.code!=='MODULE_NOT_FOUND') throw err;
    return require(path.join(process.env.APPDATA,'npm/node_modules/playwright'));
  }
}

const entries = ['../slices/frontier-v2/index.html','../../game/slices/frontier-v2/index.html'];
const entry = process.argv[2] ? path.resolve(process.argv[2]) :
  entries.map(p=>path.resolve(__dirname,p)).find(p=>fs.existsSync(p));
if (!entry) throw Error('请提供新版游戏 HTML 的路径。');
const captureDir = process.argv[3] ? path.join(path.resolve(process.argv[3]),
  'offline-'+new Date().toISOString().replace(/[:.]/g,'-')) : null;

async function main() {
  const {chromium} = installedPlaywright();
  if (captureDir) fs.mkdirSync(captureDir,{recursive:true});
  const browser = await chromium.launch({headless:true});
  try {
    const ctx = await browser.newContext({offline:true,viewport:{width:1440,height:960}});
    const page = await ctx.newPage(), issues=[], requests=[];
    page.setDefaultTimeout(10000);
    page.on('dialog',d=>d.accept());
    page.on('request',r=>{if (/^https?:/.test(r.url())) requests.push(r.url());});
    page.on('requestfailed',r=>issues.push(r.url()+' '+r.failure()?.errorText));
    page.on('pageerror',error=>issues.push(error.message));
    const saved = () => page.evaluate(()=>localStorage.getItem('tm.frontier.v2'));
    const cell = id => page.locator('[data-cell="'+id+'"]');
    const balance = () => page.locator('[data-faction=witches] [data-resource] b').allTextContents().then(list=>list.map(Number));
    const log = () => page.locator('#logList li').allTextContents();
    const pass = page.locator('#pass'), perform = page.locator('#perform'), decline = page.locator('#decline');
    const waitInput = () => page.waitForFunction(()=>
      !document.querySelector('#pass').hidden || !document.querySelector('#decline').hidden ||
      document.querySelector('#actionTitle').textContent.includes('练习结束'));
    async function settle() {
      for (let i=0;i<50;i++) {
        await waitInput();
        if (!(await decline.isVisible())) return;
        await decline.click();
      }
      throw Error('过多连续待回应动作');
    }
    async function selectTransformBuild() {
      await cell('A3').focus();await page.keyboard.press('Enter');
      await page.locator('#choice').selectOption({label:'改造并建住宅'});
      assert.match(await page.locator('#actionDetail').innerText(),/2 钱币、4 工人/);
      await perform.click();
    }
    async function verifyLayout(width,height,name) {
      await page.setViewportSize({width,height});
      const rects=await page.evaluate(async()=>{
        await document.fonts.ready;
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const rect=s=>document.querySelector(s).getBoundingClientRect().toJSON();
        return {width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,
          board:rect('#board'),action:rect('.action-panel'),players:rect('#players'),log:rect('#logList')};
      });
      assert.ok(rects.scroll<=rects.width+1,'Overflow '+JSON.stringify(rects));
      for (const rect of [rects.board,rects.action,rects.players,rects.log]) {
        assert.ok(rect.width>120 && rect.height>18 && rect.left>=-1 && rect.right<=rects.width+1,'Clipping '+JSON.stringify(rects));
      }
      assert.ok(width<=760 ? rects.board.bottom<=rects.action.top : rects.board.right<=rects.action.left);
      if (captureDir && name) await page.screenshot({path:path.join(captureDir,name+'.png'),fullPage:true});
    }
    async function checkImages() {
      const images=await page.evaluate(async()=>{
        const urls=[...new Set([...document.querySelectorAll('img[src],svg image')].map(i=>i.currentSrc||i.getAttribute('src')||i.getAttribute('href')))];
        await Promise.all(urls.map(async u=>{const img=new Image();img.src=u;await img.decode();if (!img.naturalWidth) throw Error(u);}));
        return urls;
      });
      assert.ok(images.length>=15 && images.every(u=>u.startsWith('file:') && u.includes('/classic-v1.0.1/')));
      return images.length;
    }
    await page.goto(pathToFileURL(entry).href);
    await cell('C4').waitFor();
    assert.equal(await page.locator('#board [data-cell]').count(),27);
    const images=await checkImages();
    await verifyLayout(1440,960,'01-opening');
    assert.equal(await page.locator('#difficulty').inputValue(),'standard');
    await page.locator('#modeLan').click();
    assert.ok(await page.locator('#fileHelp').isVisible());
    assert.equal(await page.locator('#hostRoom').isVisible(),false);
    await page.locator('#closeRoom').click();

    await page.locator('#difficulty').selectOption('easy');await page.reload();
    assert.equal(await page.locator('#difficulty').inputValue(),'easy');
    await selectTransformBuild();await decline.waitFor();
    assert.match((await log()).join('\n'),/工程师在 D2 建造住宅/);
    assert.deepEqual(await balance(),[11,3,0,20]);
    const beforeReload=await saved(), logsBefore=await log();
    await page.reload();await decline.waitFor();
    assert.equal(await saved(),beforeReload);
    assert.deepEqual(await log(),logsBefore);
    assert.equal(await cell('A3').getAttribute('data-terrain'),'forest');
    assert.equal(await cell('A3').getAttribute('data-building'),'dwelling');
    await verifyLayout(390,844,'02-offer-390');
    await verifyLayout(320,740,'03-offer-320');
    await page.locator('#undo').click();await pass.waitFor();
    assert.deepEqual(await balance(),[13,7,0,20]);
    assert.equal(await cell('A3').getAttribute('data-terrain'),'lakes');
    assert.equal(await cell('A3').getAttribute('data-building'),'');
    console.log('PASS difficulty survives reload, easy opponent builds, pending response restored, transform and undo, 390/320 no overflow');

    // Replay the published v8 opening. Its opponent had no digging-track alternative.
    await page.evaluate(()=>{
      const game=JSON.stringify({version:8,scenario:'frontier-two-rounds',order:['witches','engineers'],actions:[]});
      localStorage.setItem('tm.frontier.v2',JSON.stringify({difficulty:'standard',game}));
    });
    await page.reload();await pass.waitFor();await verifyLayout(1440,960);
    await selectTransformBuild();await settle();
    assert.match((await log()).join('\n'),/工程师在 D4 升级贸易站/);
    await cell('B2').click();assert.match(await perform.innerText(),/升级贸易站/);
    assert.match(await page.locator('#actionDetail').innerText(),/6 钱币、2 工人/);
    await perform.click();await settle();
    assert.equal(await cell('B2').getAttribute('data-building'),'trading-post');
    assert.deepEqual(await balance(),[5,1,0,23]);
    await pass.click();await settle();
    assert.equal(await page.locator('[aria-current=step]').getAttribute('data-round'),'2');
    assert.deepEqual(await balance(),[7,3,1,23]);
    assert.match((await log()).join('\n'),/女巫收入：2 钱币、2 工人、1 祭司，充 1 魔力/);
    assert.equal(await cell('D4').getAttribute('data-owner'),'engineers');
    assert.equal(await cell('D4').getAttribute('data-building'),'temple');
    assert.equal(await page.locator('[data-faction="engineers"] [data-favor="favor-earth-1"]').count(),1);
    assert.ok((await log()).some(line=>line.includes('工程师领取铸币之城')));
    assert.ok((await log()).some(line=>line.includes('工程师执行一铲')));
    await cell('B3').click();await perform.click();await settle();
    assert.equal(await cell('B3').getAttribute('data-owner'),'witches');
    assert.equal(await cell('B3').getAttribute('data-building'),'dwelling');
    assert.deepEqual(await balance(),[5,2,1,25]);
    await verifyLayout(1440,960,'04-second-round');
    await pass.click();await settle();
    assert.match(await page.locator('#actionTitle').innerText(),/练习结束/);
    assert.equal((await log()).filter(l=>l.startsWith('女巫收入：')).length,1);
    const end=await saved();await page.reload();
    await page.getByRole('heading',{name:'两轮练习结束'}).waitFor();
    assert.equal(await saved(),end);
    await checkImages();
    assert.deepEqual(issues,[]);assert.deepEqual(requests,[]);
    console.log('PASS standard opponent upgrades, trading post score, round-two income, dwelling score, final reload; '+images+' opening assets, zero HTTP/console runtime failures');
    if (captureDir) console.log('Screenshots: '+captureDir);
  } finally {await browser.close();}
}

main().catch(error=>{console.error(error);process.exitCode=1;});
