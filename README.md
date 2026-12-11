# Caveduck Class Reference

純靜態網站，用來查找 Caveduck 可直接使用的既有 CSS class。

## GitHub Pages 部署

這個 repo 不需要 `npm install`、build step 或 GitHub Actions。

部署方式：

1. 進入 GitHub repo `Prysline/caveduck-class-reference`
2. 打開 `Settings -> Pages`
3. `Build and deployment` 選 `Deploy from a branch`
4. Branch 選 `main`
5. Folder 選 `/ (root)`
6. 儲存後等待 GitHub Pages 發布

預期網址：

- `https://prysline.github.io/caveduck-class-reference/`

## 更新流程

1. 修改 repo 內的靜態檔案
2. commit 並 push 到 `main`
3. 等待 GitHub Pages 重新發布

## 快取注意事項

如果線上頁面沒有更新，先檢查：

- 瀏覽器快取
- `index.html` 內對資產的版本字串

查詢、預覽與 HTML 轉換器共同使用 `assets/caveduck-v2026-12-12.css`（公開角色頁載入的 `0mh_c567_ma_b.css`）。更新頁與轉換器使用 `assets/css-update-2026-12-12.json`。原 `assets/caveduck.css` 為比對的舊版基準，`assets/caveduck-v2026-12-08.css` 為 12 月 8 日快照。

本機預覽可執行 `python -m http.server 8000`，再開啟 `http://localhost:8000/`。

HTML 轉換器在瀏覽器本機解析原始文字。靜態站使用預先打包的 parse5 8.1.1（esbuild 0.28.2，入口為 `export { parse, parseFragment } from "parse5";`，輸出為 browser ESM）。授權保留於 `assets/parse5-licenses.txt`。

目前有版本字串的資產：

- `styles.css?v=2026-12-08-migration`
- `app.js?v=2026-12-12-font-audit`
- `css-update.js?v=2026-12-12-0mh`
- `class-selectors.js?v=2026-12-08-migration`
- `html-converter.js?v=2026-12-12-0mh`

如果樣式或腳本有更新但線上仍顯示舊內容，應同步更新對應的 query string。
