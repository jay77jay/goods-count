import test from 'node:test';
import assert from 'node:assert/strict';
import {page, XLSX} from './lib.mjs';
const {inFile} = page();
const open = f => XLSX.utils.sheet_to_json(XLSX.read(f.bytes, {type:'array'}).Sheets.Sheet1, {header:1, defval:''});
const items = [{sku:'00123', name:'紅色杯子', qty:320, memo:'小心輕放'}, {sku:'A-002', name:'', qty:5, memo:''}, {sku:'A-003', name:'沒到貨', qty:0, memo:''}];

test('畇成：.xls、抬頭文字正確、沒有「位置」欄、沒點到的不放', () => {
  const f = inFile('yc', '測試客戶', '2026-12-24', items);
  assert.equal(f.name, '測試客戶1224入.xls');
  assert.deepEqual([...f.bytes.slice(0, 4)], [0xD0, 0xCF, 0x11, 0xE0]); // 真的是舊版 Excel，不是只改副檔名
  assert.deepEqual(open(f), [['單號', '商品編號', '商品名稱', '數量', '明細備註'], ['1224', '00123', '紅色杯子', 320, '小心輕放'], ['1224', 'A-002', 'A-002', 5, '']]);
});
test('畇成：全部都沒有備註時，不放明細備註欄', () => {
  assert.deepEqual(open(inFile('yc', '客', '2026-12-24', [items[1]]))[0], ['單號', '商品編號', '商品名稱', '數量']);
});
test('SG：跟現在手動做的入庫檔一樣的四欄', () => {
  const f = inFile('sg', '測試客戶', '2026-01-05', items);
  assert.equal(f.name, '測試客戶0105入.xlsx');
  assert.deepEqual(open(f), [['庫存SKU', '貨架', '數量變更', '批次'], ['00123', '', 320, ''], ['A-002', '', 5, '']]);
});
test('兩個品項補成同一個 SKU：併成一列', () => {
  assert.deepEqual(open(inFile('sg', '客', '2026-12-24', [{sku:'A', name:'x', qty:2, memo:''}, {sku:'A', name:'y', qty:3, memo:''}])).slice(1), [['A', '', 5, '']]);
});
test('客戶名稱裡不能當檔名的字要換掉', () => {
  assert.equal(inFile('sg', 'A/B:C', '2026-12-24', items).name, 'A_B_C1224入.xlsx');
});
