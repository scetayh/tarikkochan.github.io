# 幻想界域巡錄　～ Compendium of Tarikko's Realms

`tarikkochan.top` 的靜態目録頁。收錄 tarikko、scetayh 與友人的個人網站、部落格、相簿與各類界域入口，提供排序、篩選、檢索、篇録分組、隨機巡遊與干支曆法更新時間顯示。

## 本地開發

需要 Node.js 20+ 與 pnpm。

```bash
pnpm install          # 安裝 http-server
pnpm exec http-server # 或 pnpm start，預設 http://localhost:8080
```

頁面是純靜態 ES Modules，沒有打包步驟，直接編輯檔案重新整理即可。

### 常用指令

| 指令 | 說明 |
| --- | --- |
| `pnpm start` | 以 `http-server` 啟動本地伺服器（關閉快取） |
| `pnpm run validate` | 檢查 `assets/json/domains.json` 的格式、唯一性與專輯索引 |
| `pnpm test` | 以 Node 內建測試執行排序、篩選、檢索與日期邏輯測試 |
| `pnpm run check` | 同時執行資料檢查與單元測試（CI 使用同一組） |
| `pnpm run build:font` | 依目前頁面／資料／腳本用字重新抓取並自託管 Noto Serif SC 字型子集 |
| `pnpm run update:meta` | 依最新 git commit 時間重寫 `assets/json/meta.json` |
| `pnpm run check:links` | 巡檢所有 `enabled: true` 的域名（加上 `--report link-report.md` 可輸出 Markdown） |

## 目録結構

```
index.html                  主頁
404.html                    主題化 404 頁
assets/
  css/                      base / toolbar / list / responsive / fonts / error
  fonts/                    自託管 Noto Serif SC 可變字型子集（400–700）與 OFL.txt 授權
  images/                   背景圖（webp / 小尺寸 webp / jpeg 回退）與 favicon
  js/
    config.js               預設値、常數、白名單
    sort.js                 純排序／篩選／檢索／資料預處理邏輯
    state.js                localStorage 與 URL 查詢參數同步
    date.js                 太歲紀年、農曆、時區換算
    ui.js                   工具列事件與 DOM 渲染
    main.js                 入口：初始化與最後更新時間
  json/
    domains.json            域名資料（唯一資料來源）
    meta.json               部署更新時間（由腳本或 Action 產生）
scripts/
  validate-data.mjs         資料驗證
  build-font.mjs            字型子集重建
  update-meta.mjs           更新 meta.json
  check-links.mjs           域名連結巡檢
tests/                      node --test 單元測試
.github/workflows/
  ci.yml                    推送／PR 時驗證資料與測試
  update-meta.yml           推送後更新 meta.json 並 [skip ci] 提交
  link-check.yml            每週一 UTC 03:00 巡檢，發現失聯域名時開 issue
```

## `domains.json` 資料規範

頂層必須是物件陣列。所有字串欄位都不可有首尾空白或連續空白；未知欄位會被 `validate-data.mjs` 拒絕。

| 欄位 | 類型 | 說明 |
| --- | --- | --- |
| `title` | string | 必填、非空。題銘（標題）。 |
| `subtitle` | string | 副銘（副標題），可為空字串。 |
| `domain` | string | 必填。小寫主機名（不含 `https://` 或路徑），全表唯一。 |
| `album` | string | 所屬篇録名稱；與 `index` 必須同時為空或同時設定。 |
| `index` | string | 篇録內序號，正整數字串（如 `"1"`）。同一 `album` 內不可重複。 |
| `author` | string | 篇録作者；僅在 `album` 非空時可填，同一 `album` 的所有條目必須一致。 |
| `enabled` | boolean | `true` 現存、`false` 廃遺。廃遺條目不可點擊並以灰暗樣式顯示。 |
| `desc` | string | 備考／日期／停用原因，僅在滑鼠移至條目（或鍵盤聚焦）時以浮動提示顯示；亦可按條目右側的 i 按鈕展開（便於觸控裝置）。 |
| `badge` | string | 選填的自訂徽標文字（如「重定向」）。「本站」徽標由頁面自動依域名判定。 |
| `aliases` | string[] | 選填的檢索別名陣列（如中文關鍵詞、羅馬字、英文名），不可重複、不可為空字串。 |

預設篇録（`album` 為空字串）會歸入「幻想界域伝說　～ Gateway to the Wandering Tales.」，依資料順序自動編號。

新增或修改條目後執行：

```bash
pnpm run check
```

若新增了先前未出現過的漢字／假名等字元，請再執行 `pnpm run build:font`，讓自託管字型子集涵蓋新字。

## 功能與行為

- **排序**：篇録（分組）／元順（収録順）／題銘／副銘／響源（域名）／廃項居末，搭配昇順・降順。文字排序使用 `Intl.Collator`，篇録分組內固定依 `index` 昇順。
- **篩選**：全覧／現存／廃遺；與檢索條件同時套用。
- **檢索**：比對題銘、副銘、域名、作者、篇録、備考、徽標與 `aliases`；支援以空白分隔的多關鍵字（AND）與全半形正規化，匹配文字會高亮顯示。按 `/` 聚焦、`↑`/`↓` 選擇結果、`Enter` 開啟選中項、`Esc` 清除，右側 `×` 亦可清除。
- **狀態同步**：排序／方向／篩選存入 `localStorage`（白名單校驗）；排序、篩選與檢索字串同步至 URL（`?sort=album&dir=desc&filter=enabled&q=...`），可分享亦可重置。搜尋字串不寫入 `localStorage`。
- **狀態徽標與備考**：`desc` 不出現在頁面正文，只在滑鼠懸停或鍵盤聚焦條目時以浮動提示顯示；每條附帶 `desc` 的條目也有 `i` 按鈕，點按後在條目下方展開備註（觸控裝置可用）。自訂徽標與自動「本站」徽標顯示在條目下方；現存外鏈附「另開新視窗」提示。標題與域名預設同行，寬度不足時域名自動折到下一行。
- **隨機巡遊**：從目前顯示範圍內的現存條目中隨機另開一條。
- **最後更新時間**：優先讀取 `assets/json/meta.json`；失敗時退回 GitHub API（`per_page=1`）並快取至 `localStorage`；全部失敗才顯示「時日未詳」。日期固定以 `Asia/Shanghai` 時區換算，農曆不支援時自動省略農曆部分。太歲年名依太歲紀年法（歲陽＋歲陰）由年份即時推算，不限年份。
- **404 頁**：主題化提示並連回首頁（不再自動重新導向而遺失路徑）。
- **效能與隱私**：背景圖提供 WebP（1200px／800px）與壓縮 JPEG 回退；自託管單一可變字型子集（覆蓋 400–700 字重），不再連線 Google Fonts；meta CSP 僅允許同一來源資源與 `api.github.com` 備援請求。
- **可存取性**：`h1` 標題結構、語意化頁尾、`<ul>/<li>` 正確巢狀、工具列 `aria-pressed` 與 `role="group"`、`aria-live` 結果計數、清晰焦點框、`prefers-reduced-motion`、`noscript` 提示與螢幕閱讀器專用文字。

## 需要維護者處理的事項

1. **提交並推送本次變更**：工作區目前尚未 commit；推送至 `main` 後 GitHub Pages 才會更新。
2. **檢查 GitHub Actions 權限**：到 repo `Settings → Actions → General → Workflow permissions` 確認允許 workflow 讀寫（`update-meta.yml` 需要推送 `meta.json`，`link-check.yml` 需要建立 issue）。若 `update-meta` 無法推送，頁面仍會退回 GitHub API 取得更新時間。
3. **確認 Actions 已啟用**：`.github/workflows/` 內三個 workflow（CI、更新 meta、每週連結巡檢）會在推送後生效；連結巡檢會實際以 HTTP 請求訪問所有現存域名，403/429 只列為「需確認」，404/410 或連線失敗才視為失聯。
4. **年表視圖**：目前暫不實作；若日後要做，建議在 `domains.json` 新增結構化的 `launchedAt`／`retiredAt` 欄位（不要直接解析 `desc` 裡的中文日期），並同步更新 `scripts/validate-data.mjs` 允許欄位與文件，再補 UI。
