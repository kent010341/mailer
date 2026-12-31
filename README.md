# mailer

讓 Claude Code 寄信向你回報工作結果的 plugin，透過 Cloudflare Email Service 寄送。

## 使用

在任何專案直接說，例如：

> 我即將下班，待執行成功或嚴重錯誤導致無法繼續，以 /send-mail 寄信向我報告

信只會寄到 `.env` 的 `DEST_ADDR`。Claude 若因用量上限或 API 錯誤中斷，會自動寄一封簡短通知（單次模式 `claude -p` 除外，它出錯後會立刻結束，來不及寄）。

以下情況收不到信：關機、斷網、Claude Code 被強制結束，或停在其他操作的權限詢問。

## 安裝

需要 Node.js 20.12 以上。

1. 複製 `.env.example` 為 `.env` 並填寫。
2. 在本目錄執行：

   ```sh
   npm install
   claude plugin marketplace add .
   claude plugin install mailer@mailer
   ```

3. 在 Claude Code 的 `settings.json` 的 `permissions.allow` 加入以下規則（路徑換成本目錄；Windows 上正反斜線兩種寫法都要加，`~` 是家目錄），無人看管時才不會停在權限詢問：

   ```json
   "Skill(mailer:send-mail)",
   "Edit(~/AppData/Local/Temp/mailer/**)",
   "Bash(node \"C:/Users/me/mailer/scripts/mailer.mjs\" *)",
   "PowerShell(node \"C:/Users/me/mailer/scripts/mailer.mjs\" *)",
   "Bash(node \"C:\\Users\\me\\mailer/scripts/mailer.mjs\" *)",
   "PowerShell(node \"C:\\Users\\me\\mailer/scripts/mailer.mjs\" *)"
   ```

本目錄是就地載入，修改後重開 session 或執行 `/reload-plugins` 即生效，不可移動或刪除。

## 測試

`npm test` 不會寄信。設定環境變數 `MAILER_OUTBOX=<目錄>` 時，信只存到該目錄，不會寄出。
