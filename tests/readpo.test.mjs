import test from 'node:test';
import assert from 'node:assert/strict';
import {page, book, XLSX} from './lib.mjs';
const {readPo} = page();
const HEAD = ['庫存SKU', '庫存貨品名稱', '數量', '成本', '供應商SKU', '稅款'];

test('上傳到 SG 的採購單：得到商品清單和數量', () => {
  const r = readPo(book([HEAD, ['A-001', '紅色杯子', 320, 0], ['A-002', '藍色杯子', '1,040', 0]]));
  assert.deepEqual(r.items, [{sku:'A-001', name:'紅色杯子', qty:320}, {sku:'A-002', name:'藍色杯子', qty:1040}]);
});

const OUT = ['採購單編號', '供應商參考號', '備註', '庫存貨品名稱', '庫存SKU', 'UPC', '數量', '已收貨', '已收貨單位', '已收貨（損壞）', '狀態'];
test('從 SG 匯出的採購單：第一列只有單號，應有用「數量」，另外回報已經收過幾件', () => {
  const r = readPo(book([OUT,
    ['PO-0001', '測試客戶 一月到貨', '', '', '', '', '', '', '', '', ''],
    ['', '', '', '紅色杯子', 'A-001', '', 320, 300, 'Unit: 300', 0, '部分接收'],
    ['', '', '', '藍色杯子', 'A-002', '', 810, 0, 'Unit: 0', 0, '待接收']]));
  assert.deepEqual(r.items, [{sku:'A-001', name:'紅色杯子', qty:320}, {sku:'A-002', name:'藍色杯子', qty:810}]);
  assert.deepEqual(r.po, ['PO-0001']);
  assert.equal(r.title, '測試客戶 一月到貨');
  assert.equal(r.received, 300);
});

test('同一個 SKU 出現兩列：併成一項，數量相加', () => {
  const r = readPo(book([HEAD, ['A-001', '紅色杯子', 100], ['A-002', '藍色杯子', 5], ['A-001', '紅色杯子', 20]]));
  assert.deepEqual(r.items, [{sku:'A-001', name:'紅色杯子', qty:120}, {sku:'A-002', name:'藍色杯子', qty:5}]);
});

test('不是採購單：直接說缺哪些欄位', () => {
  assert.throws(() => readPo(book([['訂單編號', '收件人'], ['1', '王小明']])), /不是 SG 採購單.*庫存SKU.*數量/s);
});
test('有表頭但沒有商品：不能開空的點貨單', () => {
  assert.throws(() => readPo(book([HEAD])), /沒有任何商品/);
});
test('數量看不懂或漏了 SKU：整份不收，並列出 Excel 第幾列', () => {
  const f = book([['一月採購'], HEAD, ['A-001', '紅色杯子', 100], ['A-002', '藍色杯子', '十個'], ['A-003', '綠色杯子', ''], ['A-004', '白色杯子', 2.5], ['A-005', '黑色杯子', -3], ['', '黃色杯子', 7]]);
  assert.throws(() => readPo(f), e => {
    assert.match(e.message, /第 4 列 A-002：數量「十個」/);
    assert.match(e.message, /第 5 列 A-003：數量是空的/);
    assert.match(e.message, /第 6 列 A-004：數量「2.5」/);
    assert.match(e.message, /第 7 列 A-005：數量「-3」/);
    assert.match(e.message, /第 8 列 黃色杯子：沒有 SKU/);
    assert.doesNotMatch(e.message, /A-001/);
    return true;
  });
});
test('Excel 把 SKU 存成數字：開頭的 0 和 13 碼都要保留', () => {
  const ws = XLSX.utils.aoa_to_sheet([HEAD, [123, '甲', 1], [4711234567890, '乙', 2]]);
  ws.A2.z = '00000'; const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'x');
  const r = readPo(new Uint8Array(XLSX.write(wb, {type:'array', bookType:'xlsx'})));
  assert.deepEqual(r.items.map(x => x.sku), ['00123', '4711234567890']);
});
