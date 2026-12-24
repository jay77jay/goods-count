// 首頁點貨單清單：自己選要點哪一張，重新整理或別人開新單都不會跳走（測試模式、假資料）
import http from 'node:http';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {require2, PAGE, book} from './lib.mjs';
const {chromium} = require2('playwright-core'), SHOT = process.argv[2];
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html;charset=utf-8'); r.end(fs.readFileSync(PAGE)); }).listen(0);
const br = await chromium.launch({executablePath:'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', headless:true}), errs = [];
try{
  const cx = await br.newContext({viewport:{width:375, height:812}}); cx.setDefaultTimeout(6000);
  const open = async as => { const p = await cx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept()); await p.goto(`http://localhost:${srv.address().port}/?demo=1&as=${as}`); return p; };
  const make = async (p, vendor, name, sku) => { await p.setInputFiles('#pofile', {name:name + '.xlsx', mimeType:'application/octet-stream', buffer:Buffer.from(book([['貨號', '品名', '數量'], [sku, '商品' + sku, 10]]))}); await p.waitForSelector('#mk'); await p.fill('#vendor', vendor); await p.click('#mk'); await p.waitForFunction(s => document.querySelector('.row') && document.body.innerText.includes('商品' + s), sku); };
  const title = p => p.innerText('#title'), cards = p => p.locator('.hp:visible').allInnerTexts();
  const a = await open('小明'), b = await open('小華');
  await a.waitForSelector('#hlist'); await make(a, '甲客戶', '甲一月', 'A1');

  // 別人開的單會出現在清單，但不會自動幫你選
  await b.waitForSelector('.hp'); assert.equal(await b.locator('.row').count(), 0); assert.match((await cards(b))[0], /甲客戶[\s\S]*甲一月[\s\S]*1 個品項[\s\S]*10 件/);
  await b.click('.hp'); await b.waitForSelector('.row'); assert.equal(await title(b), '甲一月');

  // 小華正在點甲，小明又開乙：小華留在甲；重新整理也還是甲
  await a.click('[data-a=home]'); await a.waitForSelector('#hlist'); await make(a, '乙客戶', '乙一月', 'B1');
  await b.waitForTimeout(300); assert.equal(await title(b), '甲一月'); await b.reload(); await b.waitForSelector('.row'); assert.equal(await title(b), '甲一月');

  // 手機返回鍵：先關填寫視窗，再回清單
  await b.click('[data-a=home]'); await b.waitForSelector('.hp'); await b.locator('.hp', {hasText:'乙一月'}).click(); await b.waitForSelector('.row');
  await b.locator('.row').first().click(); await b.waitForSelector('#send'); await b.goBack(); await b.waitForSelector('#mask', {state:'hidden'}); assert.equal(await title(b), '乙一月');
  await b.goBack(); await b.waitForSelector('#hlist'); assert.equal((await cards(b)).length, 2); assert.match((await cards(b))[0], /乙一月/); // 新的在上面
  if(SHOT) await b.screenshot({path:`${SHOT}/h1.png`});

  // 搜尋客戶
  await b.fill('#hq', '甲客'); assert.equal((await cards(b)).length, 1); await b.fill('#hq', '沒這家'); assert.match(await b.innerText('#hlist'), /沒有符合/); await b.fill('#hq', '');

  // 結束後收起來，搜尋找得到；下次打開不會停在已結束的單
  await a.click('[data-a=close]'); await b.waitForFunction(() => document.querySelector('#hlist').innerText.includes('已結束（1）')); assert.equal((await cards(b)).length, 1);
  await b.fill('#hq', '乙客戶'); assert.equal((await cards(b)).length, 1); if(SHOT) await b.screenshot({path:`${SHOT}/h2.png`});
  await a.reload(); await a.waitForSelector('#hlist'); assert.equal(await a.locator('.row').count(), 0);
  assert.ok(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '手機畫面左右超出');
  assert.deepEqual(errs, []); console.log('HOME PASS');
}catch(e){ console.error('HOME FAIL', e.message.slice(0, 700), errs); process.exitCode = 1; }
await br.close(); srv.close();
