// 修改、刪除：點貨紀錄、品項、整張點貨單（測試模式、假資料）
import http from 'node:http';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {require2, PAGE, book} from './lib.mjs';
const {chromium} = require2('playwright-core'), SHOT = process.argv[2];
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html;charset=utf-8'); r.end(fs.readFileSync(PAGE)); }).listen(0);
const br = await chromium.launch({executablePath:'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', headless:true}), errs = [];
try{
  const cx = await br.newContext({viewport:{width:375, height:812}}); cx.setDefaultTimeout(6000);
  const open = async as => { const p = await cx.newPage(); p.say = true; p.dlg = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { p.dlg.push(d.message()); p.say === false ? d.dismiss() : p.say === true ? d.accept() : d.accept(p.say); }); await p.goto(`http://localhost:${srv.address().port}/?demo=1&as=${as}`); return p; };
  const row = (p, n) => p.locator('.card', {hasText:n}).locator('.row'), has = (p, t) => p.waitForFunction(t => document.body.innerText.includes(t), t);
  const count = async (p, n, q) => { await row(p, n).click(); await p.fill('#loose', String(q)); await p.click('#send'); await p.waitForSelector('#mask', {state:'hidden'}); };
  const shot = (p, n) => SHOT && p.screenshot({path:`${SHOT}/${n}.png`});
  const a = await open('小明'), b = await open('小華');
  await a.waitForSelector('#hlist'); await a.setInputFiles('#pofile', {name:'甲.xlsx', mimeType:'application/octet-stream', buffer:Buffer.from(book([['貨號', '品名', '數量'], ['A1', '紅杯', 10], ['A2', '藍杯', 20], ['A3', '綠杯', 5]]))});
  await a.waitForSelector('#mk'); await a.fill('#vendor', '甲客戶'); await a.click('#mk'); await a.waitForSelector('.row'); await b.click('.hp'); await b.waitForSelector('.row');

  // 改自己填錯的數量：總數跟著變，不會加成兩筆；原本那筆留著看得到
  await count(b, '紅杯', 100); await row(b, '紅杯').click(); await b.click('[data-edit]'); assert.equal(await b.inputValue('#loose'), '100'); await has(b, '正在修改'); await shot(b, 'e1');
  await b.fill('#loose', '10'); await b.click('#send'); await a.waitForFunction(() => /10 ／ 應有 10/.test(document.querySelector('.row').innerText));
  await row(b, '紅杯').click(); assert.match(await b.innerText('#hist'), /改成 10 件/); assert.equal(await b.locator('#hist [data-edit]').count(), 1);
  // 點了修改又反悔：回到一般新增
  await b.click('[data-edit]'); await b.click('[data-a=noedit]'); assert.equal(await b.inputValue('#loose'), ''); await b.click('[data-a=shut]');
  // 不是自己的、也不是開單的人：不能改別人的；開單的人可以，而且名字還是原本那位
  await count(a, '藍杯', 7); await row(b, '藍杯').click(); await b.waitForSelector('#hist .e'); assert.equal(await b.locator('#hist [data-edit], #hist [data-void], [data-a=item]').count(), 0); await b.click('[data-a=shut]');
  await row(a, '紅杯').click(); await a.click('[data-edit]'); await a.fill('#loose', '9'); await a.click('#send'); await a.waitForSelector('#mask', {state:'hidden'});
  await a.click('[data-tab=ppl]'); assert.match((await a.innerText('#body')).replace(/\s+/g, ' '), /小華 1 筆 9/); await a.click('[data-tab=list]');

  // 改品項：品名和應有數量
  await row(a, '藍杯').click(); await a.click('[data-a=item]'); await a.fill('#izh', '深藍杯'); await a.fill('#ineed', '7'); await shot(a, 'e2'); await a.click('[data-a=itemok]');
  await b.waitForFunction(() => document.body.innerText.includes('深藍杯') && document.body.innerText.includes('應有 7'));
  // 刪品項：有人點過的不能刪；沒點過的可以
  await row(a, '深藍杯').click(); await a.click('[data-a=item]'); await a.click('[data-a=itemdel]'); await a.waitForSelector('#toast >> text=已經有人點'); await a.click('[data-a=shut]');
  await row(a, '綠杯').click(); await a.click('[data-a=item]'); await a.click('[data-a=itemdel]'); await b.waitForFunction(() => document.querySelectorAll('.row').length === 2);
  await a.click('[data-tab=log]'); assert.match(await a.innerText('#body'), /小明[\s\S]*刪除品項[\s\S]*綠杯/); assert.match(await a.innerText('#body'), /應有 20 → 7/); await a.click('[data-tab=list]');

  // 改點貨單名稱和客戶；不是開單的人看不到
  assert.equal(await b.locator('[data-mg]').count(), 0); await a.click('[data-a=home]'); await a.click('[data-mg]'); await a.fill('#pname', '甲改名'); await a.fill('#vendor', '乙客戶'); await a.check('input[value=min]'); await shot(a, 'e3'); await a.click('[data-a=projok]');
  await b.waitForFunction(() => document.querySelector('#title').innerText === '甲改名' && document.body.innerText.includes('至少 7')); await has(a, '乙客戶');

  // 刪整張：進行中的要打字確認；打錯不刪；刪了別人回首頁，開單的人可以還原，紀錄都在
  a.say = '不要'; await a.click('[data-mg]'); await a.click('[data-a=projdel]'); await a.waitForTimeout(200); assert.ok(await b.locator('.row').count());
  a.say = '刪除'; await a.click('[data-a=projdel]'); await b.waitForSelector('#hlist'); await has(b, '目前沒有點貨單'); assert.equal(await b.locator('#hgone').count(), 0);
  await a.click('#hgone summary'); await shot(a, 'e4'); a.say = true; await a.click('[data-undel]'); await b.click('.hp'); await b.waitForFunction(() => /^\S+\s+9 ／/.test(document.querySelector('.row')?.innerText || ''));
  await count(b, '紅杯', 1); // 還原後照原本狀態，可以繼續點
  assert.ok(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '手機畫面左右超出');
  assert.deepEqual(errs, []); console.log('EDIT PASS');
}catch(e){ console.error('EDIT FAIL', e.message.slice(0, 700), errs); process.exitCode = 1; }
await br.close(); srv.close();
