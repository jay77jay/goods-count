# 線上點貨

多人同時點貨、自動加總。Firestore `count_projects/{pid}`（`entries` 每次填寫一筆、`assets/photos` 照片），只有 Hub 名單內的人能用。

- 公開 repo：**不可放客戶名稱、商品、數量**，一律用點貨匯入檔（.json）匯入。
- `?demo=1&as=名字`：假資料測試，不會連線。
- push 到 main 即部署。

## 測試

- `node --test tests/*.test.mjs`：讀進貨單、判斷數量夠不夠、產生 SG／畇成入庫檔。
- `node tests/open.e2e.mjs [截圖資料夾]`：照同仁的操作走一遍（測試模式，不連線）。
- `node tests/inbound.e2e.mjs [截圖資料夾]`：客戶格式進貨單 → 點貨 → 下載入庫檔。
- `node tests/sgdiff.e2e.mjs [截圖資料夾]`：跟 SG 採購單對差額（先收的件數、勾選、舊檔提醒、即時更新）。
- `node tests/home.e2e.mjs [截圖資料夾]`：首頁點貨單清單、返回鍵、重新整理。
- `node tests/edit.e2e.mjs [截圖資料夾]`：修改、刪除點貨紀錄、品項、整張點貨單，還原。
- 測試只用假資料；元件借用隔壁 `order-batcher/tests/node_modules`。
