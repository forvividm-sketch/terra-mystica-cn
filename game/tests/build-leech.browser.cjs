'use strict';
const assert = require('node:assert/strict');
const { access, mkdir } = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

// Uses the installed Playwright CLI's package on Windows, without an npm install.
function installedPlaywright() {
  try { return require('playwright'); } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND' || !process.env.APPDATA) throw error;
    return require(path.join(process.env.APPDATA,'npm','node_modules','playwright'));
  }
}

const entry = path.resolve(process.argv[2] || path.join(__dirname,'../slices/build-leech-v1/index.html'));
const captures = process.argv[3] && path.join(path.resolve(process.argv[3]),
  'build-leech-' + new Date().toISOString().replace(/[:.]/g,'-'));

async function verifyLayout(page,width,height) {
  await page.setViewportSize({width,height});
  const layout = await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const rect = sel => document.querySelector(sel).getBoundingClientRect().toJSON();
    return { width: innerWidth, scroll: document.documentElement.scrollWidth,
      board:rect('#board'), actions:rect('.action-panel'), players:rect('#players'), log:rect('#logList') };
  });
  assert.ok(layout.scroll <= width + 1, 'Horizontal overflow: ' + JSON.stringify(layout));
  for (const rect of [layout.board,layout.actions,layout.players,layout.log]) {
    assert.ok(rect.width > 100 && rect.height > 15 && rect.left >= -1 && rect.right <= width+1,
      'Panel clipped or empty: ' + JSON.stringify(layout));
  }
  assert.ok(width <= 760 ? layout.board.bottom <= layout.actions.top + 1 :
    layout.board.right <= layout.actions.left + 1, 'Map/controls overlap: ' + JSON.stringify(layout));
}

async function main() {
  await access(entry);
  if (captures) await mkdir(captures,{recursive:true});
  const {chromium} = installedPlaywright(), browser = await chromium.launch({headless:true});
  try {
    const context = await browser.newContext({viewport:{width:1440,height:960},offline:true});
    const page = await context.newPage(), errors = [];
    page.setDefaultTimeout(6000);
    page.on('pageerror',err => errors.push(String(err)));
    page.on('requestfailed',req => errors.push(req.url() + ' ' + req.failure()?.errorText));
    page.on('request',req => { if (/^https?:/i.test(req.url())) errors.push('External URL: ' + req.url()); });
    const capture = async name => { if (captures) await page.screenshot({path:path.join(captures,name + '.png'),fullPage:true}); };
    const cell = id => page.locator('#board [data-cell="' + id + '"]');
    const mainAction = page.locator('#mainAction'), decline = page.locator('#declineAction');
    const log = () => page.locator('#logList li').allTextContents();
    const waitLog = pattern => page.locator('#logList li').filter({hasText:pattern}).first().waitFor();
    const balance = side => page.locator('[data-faction="' + side + '"]').evaluate(card => [
      ...Array.from(card.querySelectorAll('[data-resource] b'),el => Number(el.textContent)),
      ...Array.from(card.querySelectorAll('[data-bowl]'),el => Number(el.textContent.match(/\d+$/)[0]))
    ]);
    const snapshot = async () => ({ log:await log(), players:await page.locator('#players').innerText(),
      title:await page.locator('#actionTitle').innerText(), detail:await page.locator('#actionDetail').innerText() });

    await page.goto(pathToFileURL(entry).href,{waitUntil:'load'});
    await cell('C4').waitFor();
    assert.equal(await page.locator('#board [data-cell]').count(),27);
    const images = await page.evaluate(async () => {
      const sources = [...new Set(Array.from(document.querySelectorAll('img[src],svg image'),
        img => img.currentSrc || img.getAttribute('src') || img.getAttribute('href') || img.getAttribute('xlink:href'))
        .filter(s => s && !s.startsWith('#')).map(s => new URL(s,document.baseURI).href))];
      return Promise.all(sources.map(async src => {
        const img = new Image(); img.src = src;
        await img.decode();
        return {src, width:img.naturalWidth, height:img.naturalHeight};
      }));
    });
    assert.ok(images.length >= 5 && images.every(img => img.width && img.height &&
      img.src.startsWith('file:') && img.src.includes('/assets/classic-v1.0.1/')), 'Unexpected art: ' + JSON.stringify(images));
    await verifyLayout(page,1440,960);
    await capture('01-opening-desktop');
    console.log('PASS opening, 27 hexes,',images.length,'decoded local assets, desktop layout');

    const before = await log();
    await cell('B4').click({force:true});
    assert.ok(await mainAction.isDisabled(),'Invalid river build should be unavailable.');
    assert.match(await page.locator('#actionDetail').innerText(),/河/);
    assert.deepEqual(await log(),before);
    await cell('C4').click();
    assert.ok(await mainAction.isEnabled());
    await mainAction.click();
    await waitLog(/工程师.*D2/);
    await decline.waitFor();
    const offer = await snapshot();
    assert.equal(offer.log.length,4);
    assert.ok(offer.log.some(line => /女巫.*C4/.test(line)));
    assert.ok(offer.log.some(line => /工程师.*接受.*3.*2/.test(line)));
    assert.deepEqual(await balance('witches'),[5,2,20,2,5,5]);
    assert.deepEqual(await balance('engineers'),[5,2,13,0,5,7]);
    assert.ok(await mainAction.isEnabled() && await decline.isEnabled());
    console.log('PASS invalid river, C4 build, CPU charge and D2 build, pending human response');

    await page.reload({waitUntil:'load'});
    await decline.waitFor();
    assert.deepEqual(await snapshot(),offer);
    await verifyLayout(page,390,844);
    await capture('02-offer-mobile');
    await verifyLayout(page,320,740);
    await verifyLayout(page,1440,960);
    await capture('03-offer-desktop');
    console.log('PASS saved response survived reload, 390px and 320px layouts');

    await mainAction.click();
    await waitLog(/女巫.*接受.*2.*1/);
    assert.equal((await log()).length,5);
    assert.ok(!await decline.isVisible());
    assert.deepEqual(await balance('witches'),[5,2,19,0,7,5]);
    await page.locator('#undo').click();
    await decline.waitFor();
    assert.deepEqual(await snapshot(),offer);
    await decline.click();
    await waitLog(/女巫.*放弃.*2/);
    assert.equal((await log()).length,5);
    assert.deepEqual(await balance('witches'),[5,2,20,2,5,5]);
    assert.ok(!await decline.isVisible());
    await capture('04-decline-desktop');
    console.log('PASS accept, undo, decline');

    const saveKey = 'tm.build-leech.v1';
    const readSave = () => page.evaluate(key => localStorage.getItem(key),saveKey);
    page.on('dialog',dialog => dialog.accept());
    await page.locator('#restart').click();
    await cell('C2').focus();
    await page.keyboard.press('Enter');
    await mainAction.click();
    await decline.waitFor();
    assert.match(await page.locator('#actionTitle').innerText(),/3 魔力/);
    const pendingSave = await readSave();
    const downloaded = page.waitForEvent('download');
    await page.locator('#exportSave').click();
    const file = await downloaded;
    assert.match(file.suggestedFilename(),/\.json$/);
    await decline.click();
    assert.notEqual(await readSave(),pendingSave);
    await page.locator('#saveFile').setInputFiles(await file.path());
    await decline.waitFor();
    assert.equal(await readSave(),pendingSave);

    await page.locator('#saveFile').setInputFiles({
      name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{"version":999}')
    });
    await page.getByText('导入失败 · 原局保留').waitFor();
    assert.equal(await readSave(),pendingSave);
    await page.evaluate(key => localStorage.setItem(key,'{broken'),saveKey);
    await page.reload({waitUntil:'load'});
    await page.getByText('旧档保留 · 请手动导出').waitFor();
    await cell('B3').click();
    await mainAction.click();
    await decline.waitFor();
    assert.equal(await readSave(),'{broken');
    assert.deepEqual(errors,[],'Browser load/runtime errors');
    console.log('PASS keyboard, alternate opening, JSON roundtrip, corrupt save protection; zero HTTP(S) requests or browser errors');
    if (captures) console.log('Screenshots:',captures);
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
