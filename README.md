# ATLAS 市場研究室

台股研究與跨市場資訊網站。網站採用 Cloudflare Worker、R2 持久化快取與免費公開資料來源。

## 本機開發

```bash
npm install
npm test
npm run build
```

## Gemini 與其他 AI 協作

所有修改都應建立 branch 與 Pull Request。GitHub Actions 會執行測試和建置。合併或直接推送到 `main` 後，部署工作流程會發布新版 Worker。

請先閱讀 [AGENTS.md](AGENTS.md)。

## 首次 Cloudflare 設定

1. 建立或登入 Cloudflare 帳號。
2. 建立 API Token，至少授予 Workers Scripts、Workers KV、R2 Storage 的編輯權限，以及帳號讀取權限。
3. 在 GitHub repository 的 Settings → Secrets and variables → Actions 建立兩個 Repository secrets。

   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`

4. 到 Actions 執行一次 `Set up ATLAS Cloudflare storage`，建立 R2 bucket。
5. 合併或推送到 `main`。`Deploy ATLAS` 會測試、建置並發佈 Worker。

Cloudflare 發佈後會提供 `workers.dev` 網址。可再於 Cloudflare 綁定自有網域。
