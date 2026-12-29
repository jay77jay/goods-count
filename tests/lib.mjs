// 測試共用：從 index.html 取出「純計算」那一段來測，用假資料，不放客戶真實商品
import fs from 'node:fs';
import {createRequire} from 'node:module';
export const require2 = createRequire(new URL('../../order-batcher/tests/lib.cjs', import.meta.url)); // 借用已安裝的 xlsx、playwright-core
export const XLSX = require2('xlsx');
export const PAGE = new URL('../index.html', import.meta.url);
export function page(){
  const m = fs.readFileSync(PAGE, 'utf8').match(/\/\* <純計算> \*\/([\s\S]*?)\/\* <\/純計算> \*\//);
  if(!m) throw new Error('index.html 找不到「純計算」區塊');
  return new Function('XLSX', 'const nf = n => Number(n || 0).toLocaleString("en-US");' + m[1] + '\nreturn {' + ['readPo','status','readTable','readList','guessCols','packCols','findSaved','inFile','sgDiff','sgTime'].map(n => `${n}: typeof ${n} === "undefined" ? undefined : ${n}`).join() + '};')(XLSX);
}
export const book = (...sheets) => {
  const wb = XLSX.utils.book_new();
  sheets.forEach((rows, i) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), '表' + (i + 1)));
  return new Uint8Array(XLSX.write(wb, {type:'array', bookType:'xlsx'}));
};
