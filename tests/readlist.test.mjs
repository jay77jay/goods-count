import test from 'node:test';
import assert from 'node:assert/strict';
import {page, book, XLSX} from './lib.mjs';
const {readTable, readList, packCols, findSaved} = page();
const read = (...sheets) => { const t = readTable(book(...sheets)); return readList(t, t.h, t.c); };
const pick = r => r.items.map(x => [x.sku, x.name, x.qty]);

test('畇成格式的進貨單：不用選欄位就讀得到，位置和明細備註也帶著', () => {
  const r = read([['單號', '商品編號', '商品名稱', '規格', '位置', '數量', '明細備註'], [1, 'A-001', '紅色杯子', '盒', 'B-3', 30, '小心輕放'], [1, 'A-002', '藍色杯子', '', '', '1,060', '']]);
  assert.deepEqual(pick(r), [['A-001', '紅色杯子', 30], ['A-002', '藍色杯子', 1060]]);
  assert.deepEqual([r.items[0].spec, r.items[0].loc, r.items[0].memo], ['盒', 'B-3', '小心輕放']);
});
test('客戶自己的格式：標題不在第一列、欄位名稱不同、最下面有合計', () => {
  const r = read([['某公司出貨單'], ['日期', '12/24'], [], ['品名', '貨號', '顏色', '尺寸', '出貨數量'], ['上衣', 'T1', '黑', 'M', 5], ['上衣', 'T2', '黑', 'L', 6], ['合計', '', '', '', 11]]);
  assert.deepEqual(pick(r), [['T1', '上衣', 5], ['T2', '上衣', 6]]);
  assert.deepEqual([r.items[1].spec, r.items[1].size], ['黑', 'L']);
});
test('沒有貨號也能點：用品名當代號，標成待補；同名不同規格要分開', () => {
  const r = read([['品名', '規格', '數量'], ['杯子', '紅', 3], ['杯子', '藍', 4], ['杯子', '紅', 2]]);
  assert.deepEqual(r.items.map(x => [x.name, x.spec, x.qty, x.nosku]), [['杯子', '紅', 5, true], ['杯子', '藍', 4, true]]);
  assert.notEqual(r.items[0].sku, r.items[1].sku);
});
test('同一個貨號出現兩列：數量相加，不同的備註都留著', () => {
  const r = read([['商品編號', '商品名稱', '數量', '備註'], ['A', '杯子', 1, '甲'], ['A', '杯子', 2, '乙'], ['A', '杯子', 3, '甲']]);
  assert.equal(r.items.length, 1); assert.equal(r.items[0].qty, 6); assert.equal(r.items[0].memo, '甲；乙');
});
test('數量空白或 0 的列不放進去，但要告訴人是哪幾列', () => {
  const r = read([['商品編號', '商品名稱', '數量'], ['A', '杯子', 1], ['B', '盤子', ''], ['C', '碗', 0]]);
  assert.deepEqual(pick(r), [['A', '杯子', 1]]);
  assert.deepEqual(r.skipped, ['第 3 列 盤子', '第 4 列 碗']);
});
test('數量看不懂：列出第幾列，整份不收', () => {
  assert.throws(() => read([['商品編號', '商品名稱', '數量'], ['A', '杯子', '十個'], ['B', '盤子', 1.5]]), /第 2 列 杯子：數量「十個」[\s\S]*第 3 列 盤子：數量「1.5」/);
});
test('合併儲存格：品名往下帶，數量不能跟著重複算', () => {
  const ws = XLSX.utils.aoa_to_sheet([['品名', '貨號', '數量'], ['上衣', 'T1', 5], ['', 'T2', '']]);
  ws['!merges'] = [XLSX.utils.decode_range('A2:A3'), XLSX.utils.decode_range('C2:C3')];
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'x');
  const t = readTable(new Uint8Array(XLSX.write(wb, {type:'array', bookType:'xlsx'}))), r = readList(t, t.h, t.c);
  assert.deepEqual(pick(r), [['T1', '上衣', 5]]); assert.deepEqual(r.skipped, ['第 3 列 上衣']);
});
test('猜不到數量欄：請人選，不會亂猜；人選了就能讀', () => {
  const t = readTable(book([['甲', '乙', '丙'], ['A', '杯子', 7]]));
  assert.throws(() => readList(t, t.h, t.c), /請選.*數量/);
  assert.deepEqual(pick(readList(t, 0, {...t.c, sku:0, name:1, qty:2})), [['A', '杯子', 7]]);
});
test('有好幾個工作表：先用看得懂的那一個，也能指定別的', () => {
  const b = book([['說明'], ['請看下一頁']], [['貨號', '品名', '數量'], ['A', '杯子', 7]]), t = readTable(b);
  assert.equal(t.sheet, 1); assert.equal(t.sheets.length, 2); assert.equal(readTable(b, 0).sheet, 0);
});
test('記住同一家的欄位：欄位換位置也找得到；欄位名稱不見了就不套用', () => {
  const a = readTable(book([['甲', '乙', '丙'], ['A', '杯子', 7]])), saved = packCols(a.rows[0], {...a.c, sku:0, name:1, qty:2});
  const b = readTable(book([['某公司'], ['丙', '甲', '新欄', '乙'], [9, 'B', 'x', '盤子']])), f = findSaved(b, saved);
  assert.deepEqual(pick(readList(b, f.h, f.c)), [['B', '盤子', 9]]);
  assert.equal(findSaved(readTable(book([['甲', '乙', '丁'], ['A', '杯子', 7]])), saved), null);
});
test('兩個工作表都像進貨單：用第一個，並說出還有哪一個也有商品', () => {
  const t = readTable(book([['商品編號', '商品名稱', '', '數量'], ['A', '杯子', '報3', 815]], [['商品編號', '商品名稱', '規格', '位置', '數量', '明細備註'], ['B', '盤子', '', '', 25, '']]));
  assert.equal(t.sheet, 0); assert.deepEqual(t.others, ['表2']);
  assert.deepEqual(readTable(book([['貨號', '數量'], ['A', 1]], [['貨號', '數量']])).others, []); // 空白範本不算
});
test('畇成範本裡的「範例」工作表：不會被當成進貨單', () => {
  const wb = XLSX.utils.book_new(), H = ['單號', '商品編號', '商品名稱', '數量'];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([H, [1, '', '', '']]), '入庫單匯入'); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([H, [1, 'X', '範例商品', 9]]), '範例(請勿將資料填入此頁)');
  const t = readTable(new Uint8Array(XLSX.write(wb, {type:'array', bookType:'xlsx'})));
  assert.equal(t.sheet, 0); assert.deepEqual(t.others, []); assert.throws(() => readList(t, t.h, t.c), /沒有讀到任何商品/);
});
