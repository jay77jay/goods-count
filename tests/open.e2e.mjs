// 照同仁的操作走一遍：上傳採購單 → 預覽 → 選規則 → 開單 → 別人點貨（測試模式，不連線；用假資料）
import http from 'node:http';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {require2, PAGE, book} from './lib.mjs';
const {chromium} = require2('playwright-core'), SHOT = process.argv[2];
const OUT = ['採購單編號', '供應商參考號', '庫存貨品名稱', '庫存SKU', '數量', '已收貨'];
const po = (no, title, items) => ({name:'採購單.xlsx', mimeType:'application/octet-stream', buffer:Buffer.from(book([OUT, [no, title], ...items.map(([k, n, q, g = 0]) => ['', '', n, k, q, g])]))});
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html;charset=utf-8'); r.end(fs.readFileSync(PAGE)); }).listen(0);
const br = await chromium.launch({executablePath:'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', headless:true}), errs = [];
try{
  const cx = await br.newContext({viewport:{width:375, height:812}}); cx.setDefaultTimeout(6000);
  const open = async as => { const p = await cx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept()); await p.goto(`http://localhost:${srv.address().port}/?demo=1&as=${as}`); return p; };
  const shot = (p, n) => SHOT && p.screenshot({path:`${SHOT}/${n}.png`});
  const row = (p, i) => p.locator('.row').nth(i).innerText();
  const count = async (p, i, q) => { await p.locator('.row').nth(i).click(); await p.fill('#loose', String(q)); await p.click('#send'); };
  const a = await open('小明'), b = await open('小華'); // 都是一般同仁，不是管理員

  // 還沒有點貨單時，一般同仁就能開
  await a.waitForSelector('[data-a=new]'); await a.setInputFiles('#pofile', po('PO-0001', '測試客戶 一月到貨', [['A-001', '紅色杯子', 320, 300], ['A-002', '藍色杯子', 810]]));
  await a.waitForSelector('#mk'); let t = await a.innerText('#sheet');
  assert.match(t, /2 個品項/); assert.match(t, /1,130 件/); assert.match(t, /已經收過 300 件/); assert.match(t, /紅色杯子/);
  assert.equal(await a.inputValue('#pname'), '測試客戶 一月到貨'); assert.equal(await a.locator('input[name=rule]:checked').getAttribute('value'), 'exact');
  await shot(a, 'n1'); await a.click('#mk'); assert.equal(await a.locator('#mk').count(), 1, '沒填客戶名稱不能開單'); await a.fill('#vendor', '測試客戶'); await a.click('#mk');

  // 另一位同仁不用重新整理就看得到，而且能填
  await b.click('.hp'); await b.waitForFunction(() => document.querySelectorAll('.row').length === 2);
  assert.match(await row(b, 0), /應有 320/); assert.match(await b.innerText('.card .en'), /紅色杯子/);
  await count(b, 0, 321); await a.waitForFunction(() => document.querySelector('.row').innerText.includes('多 1，請複查')); if(SHOT){ await a.click('[data-a=tips]'); await a.waitForSelector('#toast', {state:'hidden'}); await shot(a, 'n2'); }
  // 開單的人可以結束，別人不行
  assert.equal(await a.locator('[data-a=close]').count(), 1); assert.equal(await b.locator('[data-a=close]').count(), 0);

  // 同一張採購單再開一次：先提醒
  await b.setInputFiles('#pofile', po('PO-0001', '測試客戶 一月到貨', [['A-001', '紅色杯子', 320]])); await b.waitForSelector('#mk');
  assert.match(await b.innerText('#sheet'), /已經開過.*測試客戶 一月到貨/s); await shot(b, 'n3'); await b.click('[data-a=shut]');

  // 至少要有：多一點算夠；兩張單的數量互不影響
  await b.setInputFiles('#pofile', po('PO-0002', '第二張', [['A-001', '紅色杯子', 50]])); await b.waitForSelector('#mk'); await b.fill('#vendor', '第二家'); await b.check('input[value=min]'); await b.click('#mk');
  await b.waitForFunction(() => document.querySelectorAll('.row').length === 1); assert.match(await row(b, 0), /^\S+\s+0 ／ 至少 50/); await count(b, 0, 55); await b.waitForFunction(() => document.querySelector('.row').innerText.includes('夠了，多 5'));
  assert.match(await row(a, 0), /321/); await b.click('[data-a=home]'); assert.equal(await b.locator('.hp').count(), 2);

  // 讀不懂的檔案：畫面留著說明，不會開單
  await b.setInputFiles('#pofile', po('PO-0003', '壞的', [['A-009', '杯子', '十個']])); await b.waitForSelector('#sheet >> text=第 3 列 A-009'); assert.equal(await b.locator('#mk').count(), 0); await shot(b, 'n4'); await b.click('[data-a=shut]');
  assert.equal(await b.locator('.hp').count(), 2);
  assert.ok(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '手機畫面左右超出');
  assert.deepEqual(errs, []); console.log('OPEN PASS');
}catch(e){ console.error('OPEN FAIL', e.message.slice(0, 700)); process.exitCode = 1; }
await br.close(); srv.close();
