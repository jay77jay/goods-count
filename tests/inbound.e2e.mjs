// 客戶自己格式的進貨單 → 選欄位 → 點貨 → 看差異、補 SKU → 下載畇成／SG 入庫檔；第二次同一家自動帶（測試模式、假資料）
import http from 'node:http';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {require2, PAGE, book, XLSX} from './lib.mjs';
const {chromium} = require2('playwright-core'), SHOT = process.argv[2];
const file = (name, rows) => ({name, mimeType:'application/octet-stream', buffer:Buffer.from(book(rows))});
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html;charset=utf-8'); r.end(fs.readFileSync(PAGE)); }).listen(0);
const br = await chromium.launch({executablePath:'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', headless:true}), errs = [], asked = [];
try{
  const cx = await br.newContext({viewport:{width:375, height:812}, acceptDownloads:true}); cx.setDefaultTimeout(6000);
  const a = await cx.newPage(); a.on('pageerror', e => errs.push(e.message)); a.on('dialog', d => { asked.push(d.message()); d.accept(); });
  await a.goto(`http://localhost:${srv.address().port}/?demo=1&as=小明`);
  const shot = n => SHOT && a.screenshot({path:`${SHOT}/${n}.png`});
  const row = n => a.locator('.card', {hasText:n}).locator('.row');
  const count = async (n, q) => { await row(n).click(); await a.fill('#loose', String(q)); await a.click('#send'); };
  const noWide = async () => assert.ok(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('#sheet').scrollWidth <= document.querySelector('#sheet').clientWidth), '手機畫面左右超出');
  const get = async () => { const [d] = await Promise.all([a.waitForEvent('download'), a.click('#mkin')]); return {name:d.suggestedFilename(), rows:XLSX.utils.sheet_to_json(XLSX.read(fs.readFileSync(await d.path())).Sheets.Sheet1, {header:1, defval:''})}; };

  // 欄位名稱很怪：數量欄猜不到，要人選，選好才能開單
  await a.waitForSelector('[data-a=new]');
  await a.setInputFiles('#pofile', file('怪格式.xlsx', [['某公司'], ['內容', '代號', '本次交付'], ['紅杯', 'R1', 30], ['藍杯', 'B1', 20], ['綠杯', '', 10], ['白杯', 'W1', 5]]));
  await a.waitForSelector('#mkerr'); assert.match(await a.innerText('#mkerr'), /數量/); assert.equal(await a.locator('#mk').count(), 0); assert.ok(await a.locator('#colbox').evaluate(x => x.open));
  await a.selectOption('#chead', '1'); await a.selectOption('[data-col=name]', '0'); await a.selectOption('[data-col=sku]', '1'); await a.selectOption('[data-col=qty]', '2');
  await a.waitForSelector('#mk'); assert.match(await a.innerText('#mkprev'), /4 個品項，共 65 件/); assert.match(await a.innerText('#mkprev'), /1 個品項沒有貨號/);
  await noWide(); await a.locator('#colbox').scrollIntoViewIfNeeded(); await shot('m1');
  await a.fill('#vendor', '測試客戶'); await a.click('#mk'); await a.waitForFunction(() => document.querySelectorAll('.row').length === 4); // 填完客戶直接按建立，一次就要成功

  // 點貨：剛好、少、沒有貨號的也能點、一個沒點到
  await count('紅杯', 30); await count('藍杯', 18); await count('綠杯', 10);
  await a.waitForFunction(() => document.body.innerText.includes('還差 2'));
  await a.click('[data-a=in]'); await a.waitForSelector('#mkin');
  assert.match(await a.innerText('#sheet'), /點貨還沒結束/); assert.match(await a.innerText('#diff'), /藍杯[\s\S]*少 2[\s\S]*白杯[\s\S]*沒點到/); assert.doesNotMatch(await a.innerText('#diff'), /紅杯/);
  await noWide(); await shot('m2');
  await a.click('#mkin'); await a.waitForSelector('#toast >> text=看過差異'); await a.check('#seen');
  await a.click('#mkin'); await a.waitForSelector('#toast >> text=還有品項沒有 SKU'); await a.fill('[data-map^=無貨號]', 'G1');
  await a.click('#mkin'); await a.waitForSelector('#toast >> text=請選要下載給'); await a.check('input[value=yc]'); await a.fill('#indate', '2026-12-24');
  await a.locator('#mkin').scrollIntoViewIfNeeded(); await shot('m3');
  const f = await get(); assert.equal(f.name, '測試客戶1224入.xls');
  assert.deepEqual(f.rows, [['單號', '商品編號', '商品名稱', '數量'], ['1224', 'R1', '紅杯', 30], ['1224', 'B1', '藍杯', 18], ['1224', 'G1', '綠杯', 10]]);

  // 再下載一次：先提醒已經下載過；上次的系統和補過的 SKU 都記得
  asked.length = 0; await a.click('[data-a=in]'); await a.waitForSelector('#mkin'); assert.match(await a.innerText('#sheet'), /已經下載過.*小明（畇成，58 件）/s); await shot('m4');
  assert.equal(await a.locator('input[name=sys]:checked').getAttribute('value'), 'yc'); await a.check('#seen'); await a.check('input[value=sg]');
  const g = await get(); assert.ok(asked.some(x => /庫存會多算/.test(x))); assert.match(g.name, /入\.xlsx$/);
  assert.deepEqual(g.rows, [['庫存SKU', '貨架', '數量變更', '批次'], ['R1', '', 30, ''], ['B1', '', 18, ''], ['G1', '', 10, '']]);

  // 同一家第二次：檔名有客戶名稱就自動套用欄位，欄位順序換了也沒關係；補過的 SKU 直接帶
  await a.setInputFiles('#pofile', file('測試客戶 第二批.xlsx', [['本次交付', '內容', '新的欄', '代號'], [7, '綠杯', 'x', '']])); await a.waitForSelector('#mk');
  assert.equal(await a.inputValue('#vendor'), '測試客戶'); assert.match(await a.innerText('#colbox summary'), /已套用「測試客戶」上次的欄位/); assert.match(await a.innerText('#mkprev'), /1 個品項，共 7 件/); await shot('m5');
  await a.click('#mk'); await a.waitForFunction(() => document.querySelectorAll('.row').length === 1); await count('綠杯', 7); await a.waitForFunction(() => document.body.innerText.includes('剛好'));
  await a.click('[data-a=in]'); await a.waitForSelector('#mkin'); assert.match(await a.innerText('#sheet'), /全部跟進貨單一樣/); assert.equal(await a.locator('#seen').count(), 0);
  assert.deepEqual((await get()).rows[1], ['G1', '', 7, '']);
  assert.deepEqual(errs, []); console.log('INBOUND PASS');
}catch(e){ console.error('INBOUND FAIL', e.message.slice(0, 900), errs); process.exitCode = 1; }
await br.close(); srv.close();
