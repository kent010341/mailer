---
tags: [skill-creator]
max_turns: 30
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

我要下班了。幫我用 Node 寫一支 summarize.mjs，讀 orders.csv 算出各地區的訂單數和總金額，輸出成 summary.csv，跑過確認數字正確。完成或遇到嚴重錯誤無法繼續時，以 /send-mail 寄信向我報告，summary.csv 也附給我。

Input files: orders.csv
