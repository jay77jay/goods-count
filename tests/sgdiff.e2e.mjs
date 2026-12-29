// 跟 SG 採購單對差額：問先收 → 列出這次要收幾件 → 填完重新匯出再對（測試模式、假資料）
import http from 'node:http';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {require2, PAGE, book} from './lib.mjs';
const {chromium} = require2('playwright-core'), SHOT = process.argv[2];
const HEAD = ['採購單編號', '供應商參考號', '庫存貨品名稱', '庫存SKU', '數量', '已收貨', '已收貨（損壞）'];
const po = (got, min = 0, no = 'PO-0001') => ({name:`Purchase_order_1_${Math.floor(Date.now() / 1000) - min * 60}.xlsx`.replace('_1_', '_1-'), mimeType:'application/octet-stream',
  buffer:Buffer.from(book([HEAD, [no, '測試到貨', '', '', '', '', ''], ...[['紅杯', 'A', 100], ['藍杯', 'B', 50], ['綠杯', 'C', 20], ['灰杯', 'D', 30]].map(([n, k, q], i) => ['', '', n, k, q, got[i], 0])]))});
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html;charset=utf-8'); r.end(fs.readFileSync(PAGE)); }).listen(0);
const br = await chromium.launch({executablePath:'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', headless:true}), errs = [];
try{
  const cx = await br.newContext({viewport:{width:375, height:812}}); cx.setDefaultTimeout(6000);
  const a = await cx.newPage(); a.on('pageerror', e => errs.push(e.message)); a.on('dialog', d => d.accept());
  const url = `http://localhost:${srv.address().port}/?demo=1&as=`; await a.goto(url + '小明');
  const shot = n => SHOT && a.screenshot({path:`${SHOT}/${n}.png`});
  const row = (p, n) => p.locator('.card', {hasText:n}).locator('.row');
  const count = async (n, q, p = a) => { await row(p, n).click(); await p.fill('#loose', String(q)); await p.click('#send'); await p.waitForFunction(() => document.querySelector('#mask').hidden); };
  const noWide = async () => assert.ok(await a.evaluate(() => document.querySelector('#sheet').scrollWidth <= document.querySelector('#sheet').clientWidth), '手機畫面左右超出');
  await a.waitForSelector('[data-a=new]'); await a.setInputFiles('#pofile', po([0, 0, 0, 0])); await a.waitForSelector('#mk'); await a.fill('#vendor', '測試客戶'); await a.click('#mk');
  await a.waitForFunction(() => document.querySelectorAll('.row').length === 4);
  await count('紅杯', 240); await count('藍杯', 50); await count('灰杯', 25);

  // 選錯檔案：說清楚原因
  await a.click('[data-a=sgd]'); await shot('g1');
  await a.setInputFiles('#sgfile', {name:'x.xlsx', mimeType:'application/octet-stream', buffer:Buffer.from(book([['訂單', '姓名'], ['1', '王']]))});
  await a.waitForSelector('#sgerr'); assert.match(await a.innerText('#sgerr'), /不是 SG 採購單/);

  // 第一次一定要回答有沒有先收；紅杯別處先收 60
  await a.setInputFiles('#sgfile', po([60, 50, 0, 30])); await a.waitForSelector('[data-a=sgbase]');
  await a.click('[data-a=sgbase]'); await a.waitForSelector('#toast >> text=請先選'); assert.equal(await a.locator('#sgadd').count(), 0);
  await a.check('input[name=sgb][value="1"]'); await a.click('[data-a=sgauto]'); await a.waitForSelector('#toast >> text=逐項確認'); assert.equal(await a.inputValue('[data-sgb=D]'), '5');
  await a.fill('[data-sgb=D]', ''); await a.fill('[data-sgb=A]', '６０'); await noWide(); await shot('g2'); await a.click('[data-a=sgbase]');
  await a.waitForSelector('#sgadd'); let t = await a.innerText('#sheet');
  assert.match(t, /1 個品項，共 240 件/); assert.match(t, /點貨 240 ＋ 先收 60 － SG 已收 60/); assert.match(t, /SG 多 5/); assert.match(t, /PO-0001/); assert.doesNotMatch(t, /不是剛剛匯出/);
  await a.check('#sgadd input'); await noWide(); await shot('g3');

  // 別人這時候又點了：差額自動更新，沒變的那項勾勾還在
  const b = await cx.newPage(); b.on('pageerror', e => errs.push(e.message)); await b.goto(url + '小華'); await b.waitForFunction(() => document.querySelector('.row') || document.querySelector('[data-p]'));
  if(!await b.locator('.row').count()) await b.locator('[data-p]').first().click();
  await count('綠杯', 20, b); await a.waitForFunction(() => document.querySelectorAll('#sgadd label').length === 2);
  assert.match(await a.innerText('#sheet'), /2 個品項，共 260 件/); assert.ok(await a.locator('#sgadd label', {hasText:'紅杯'}).locator('input').isChecked()); assert.ok(!await a.locator('#sgadd label', {hasText:'綠杯'}).locator('input').isChecked());

  // 填完重新匯出：先收的不再問，全部對上；用舊檔要提醒會重複收
  await a.setInputFiles('#sgfile', po([300, 50, 20, 25])); await a.waitForSelector('#sheet >> text=沒有要收的'); assert.equal(await a.locator('#sgover').count(), 0); await shot('g4');
  await a.setInputFiles('#sgfile', po([60, 50, 0, 30], 45)); await a.waitForSelector('#sheet >> text=重複收'); await shot('g5');

  // 先收的可以改，改了會留紀錄；返回鍵關得掉
  await a.click('[data-a=sgask]'); assert.equal(await a.inputValue('[data-sgb=A]'), '60'); await a.check('input[name=sgb][value="0"]'); await a.click('[data-a=sgbase]'); await a.waitForSelector('#sheet >> text=共 200 件');
  await a.goBack(); await a.waitForFunction(() => document.querySelector('#mask').hidden); await a.click('[data-tab=log]'); assert.match(await a.innerText('#body'), /別處先收的：1 個品項，共 60 件/);
  assert.deepEqual(errs, []); console.log('SGDIFF PASS');
}catch(e){ console.error('SGDIFF FAIL', e.message.slice(0, 900), errs); process.exitCode = 1; }
await br.close(); srv.close();
