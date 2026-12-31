---
name: send-mail
description: 寄電子郵件給使用者本人，回報工作結果或無法繼續的問題，讓離開電腦的使用者遠端看到。使用者要求「寄信通知我」「完成後 mail 我」「下班了，結果寄給我」或在句中提到 /send-mail 時使用。一收到要求就先載入，不要等到要寄的時候，因為載入時會啟用中斷通知。只能寄給使用者本人；不用於撰寫給別人的信，也不用於開發程式的寄信功能。
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/mailer.mjs" *), PowerShell(node "${CLAUDE_PLUGIN_ROOT}/scripts/mailer.mjs" *)
---

!`node "${CLAUDE_PLUGIN_ROOT}/scripts/mailer.mjs" arm "${CLAUDE_SESSION_ID}" "${CLAUDE_PLUGIN_DATA}"`

`Interruption notice: enabled` 表示：若 Claude 因 API 錯誤（例如用量上限）停止，會自動寄一封簡短通知。其他情況都要由你寄。

## 何時寄

依使用者講的條件。沒講時，在所有工作都結束，或沒有使用者就無法繼續時寄。還沒到寄信的時機，就先去做工作。

使用者多半已經離開，每封信都可能打斷他，所以：

- 自己能解決的錯誤不寄，解決後在最後的信裡帶過即可。
- 無法繼續時，先把不受影響的部分做完再寄。
- 測試、commit、背景工作都結束後才寄完成報告，免得信裡的結果與事實不符。

## 信的內容

讀者可能只用手機看這封信，看不到對話和電腦上的檔案，所以信要能獨立看懂。

- **主旨**：先寫結果，再寫專案或任務，例如 `[成功] shop-api：訂單匯出已完成`、`[需要處理] shop-api：資料庫連不上，匯入未完成`。
- **內文**：第一句寫結論。接著寫做了什麼、怎麼驗證，以及失敗或略過的項目。需要使用者決定的事要寫清楚選項和你的建議。
- **錯誤**：節錄關鍵的幾行訊息，不要貼整份 log。

格式由你決定。短訊息用純文字就好；有表格或程式碼時加上 HTML 較好讀，用 inline style、單欄、不設固定寬度，才能在手機上正常顯示。

有助於遠端判斷的檔案（報告、截圖、log）可以附上。信會離開這台電腦，所以內文和附件都不能有密碼、金鑰或 token，附 log 前先檢查。

## 寄出

用 Write 工具在開頭印出的 `Draft folder` 建立 JSON 檔，每封信用新的檔名。HTML 檔也放在這裡。這個目錄已開放寫入，寫到別處可能會停在權限詢問，而使用者不在；寄完也不必刪除。

```json
{
  "senderName": "Claude Code",
  "subject": "主旨",
  "text": "純文字內文，用 HTML 時也要寫",
  "htmlFile": "body.html",
  "attachments": ["C:/path/to/report.pdf"]
}
```

`senderName` 是收件匣顯示的寄件人名稱，由你決定，省略時為 `Claude Code`；使用者有指定就照他的。`htmlFile` 和 `attachments` 也可省略。相對路徑以這個 JSON 檔的位置為準。然後單獨執行這個指令，不要串接其他指令：

```sh
node "${CLAUDE_PLUGIN_ROOT}/scripts/mailer.mjs" send "<JSON 檔的絕對路徑>"
```

印出 `Mail sent.` 才算寄出。失敗時依訊息修正後重試一次，仍失敗就在最後的回覆說明信沒有寄出和原因。寄信設定（`.env`）由使用者管理，內含 token，不要讀取。

由主 agent 寄信，不要交給 subagent，以免重複寄。
