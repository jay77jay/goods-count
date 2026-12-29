import test from 'node:test';
import assert from 'node:assert/strict';
import {page, book} from './lib.mjs';
const {readPo, sgDiff, sgTime} = page();
const OUT = ['採購單編號', '庫存貨品名稱', '庫存SKU', '數量', '已收貨', '已收貨（損壞）'];
const po = (...r) => readPo(book([OUT, ['PO-0001', '', '', '', '', ''], ...r.map(x => ['', ...x])]));

test('這次要收＝點貨總數－SG 已收；一樣的不列', () => {
  const r = sgDiff(po(['紅杯', 'A', 100, 60, 0], ['藍杯', 'B', 50, 50, 0], ['綠杯', 'C', 20, 0, 0]), {A:100, B:50}, {});
  assert.deepEqual(r.add, [{sku:'A', name:'紅杯', c:100, b:0, g:60, d:40}]); assert.equal(r.same, 2); assert.deepEqual(r.over, []); assert.deepEqual(r.miss, []);
});
test('別處先收的要加進來，不然會少收', () => {
  assert.equal(sgDiff(po(['紅杯', 'A', 100, 60, 0]), {A:240}, {A:60}).add[0].d, 240);
  assert.equal(sgDiff(po(['紅杯', 'A', 100, 60, 0]), {}, {A:60}).same, 1);
});
test('可以收超過採購數量', () => assert.equal(sgDiff(po(['便當盒', 'A', 200, 0, 0]), {A:1512}, {}).add[0].d, 1512));
test('SG 比較多：不能叫人收負的，另外列出來複點', () => {
  const r = sgDiff(po(['灰杯', 'A', 550, 180, 0]), {A:160}, {});
  assert.deepEqual(r.add, []); assert.equal(r.over[0].d, -20);
});
test('點到了但採購單沒有這個 SKU：要列出來', () => {
  assert.deepEqual(sgDiff(po(['紅杯', 'A', 1, 1, 0]), {A:1, Z:7, Y:0}, {}).miss, [{sku:'Z', c:7}]);
});
test('同一個 SKU 兩列：已收貨相加', () => assert.equal(sgDiff(po(['紅杯', 'A', 100, 60, 0], ['紅杯', 'A', 20, 20, 0]), {A:100}, {}).add[0].d, 20));
test('沒有已收貨欄、已收貨看不懂、一個檔兩張採購單：都要擋下', () => {
  assert.throws(() => sgDiff(readPo(book([['庫存SKU', '庫存貨品名稱', '數量'], ['A', '紅杯', 5]])), {}, {}), /已收貨/);
  assert.throws(() => sgDiff(po(['紅杯', 'A', 100, '六十', 0]), {}, {}), /已收貨.*A/);
  assert.throws(() => sgDiff(readPo(book([OUT, ['PO-1', '', '', '', '', ''], ['', '紅杯', 'A', 1, 1, 0], ['PO-2', '', '', '', '', ''], ['', '紅杯', 'A', 1, 1, 0]])), {}, {}), /一張/);
});
test('已收貨是空白當 0；有損壞件數要回報', () => {
  const p = po(['紅杯', 'A', 100, '', 3]); assert.equal(sgDiff(p, {A:5}, {}).add[0].d, 5); assert.equal(p.damaged, 3);
});
test('匯出時間：優先看 SG 檔名裡的時間', () => {
  assert.equal(sgTime('Purchase_order_9108_29-12-2026-1798524106.xlsx', 5), 1798524106000);
  assert.equal(sgTime('Purchase_order_9108_29-12-2026-1798524106 (1).xlsx', 5), 1798524106000);
  assert.equal(sgTime('改過名.xlsx', 5), 5);
});
