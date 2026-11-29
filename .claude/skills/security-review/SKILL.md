---
name: security-review
description: 公開前や大きな変更のあとに、サイト全体または差分のセキュリティと堅牢性を点検するときに使う。2026-11-28 の公開前レビューで見つかった問題の型を再発させないためのチェックリスト。
---

# セキュリティ点検

2026-11-28 のレビューでは「登録者のメールアドレスが誰でも読める」「Q&A に直接公開して XSS」「自動メールに HTML を差し込める」などが見つかった（`docs/decisions.md`）。同じ型を中心に確認する。

## 1. 範囲を決める
- 差分だけ: `git diff origin/main...HEAD`
- 全体: リポジトリ全体＋ `docs/generated/db-schema.md`

## 2. 点検項目と確認方法

| # | 観点 | 確認方法 |
|---|---|---|
| 1 | **秘密情報** | `git log -p` と作業ツリーで `eyJhbGci`・`sb_secret_`・`re_`・`service_role` などを grep。`sb_publishable_` は公開してよい |
| 2 | **anon に読ませてはいけない表** | `docs/generated/db-schema.md` の「概要」で anon に SELECT がある表を列挙し、個人情報（email・電話・氏名・contact）を含む列がないか確認 |
| 3 | **誰でも書ける表の制限** | INSERT ポリシーが `with check (true)` だけになっていないか。状態列（status など）を利用者が任意に指定できないか |
| 4 | **XSS** | `innerHTML` / `insertAdjacentHTML` / テンプレート文字列に、Supabase 由来・URL パラメータ由来・入力欄由来の値がエスケープなしで入っていないか（`grep -n "innerHTML" -r --include=*.html`） |
| 5 | **メール本文** | `scripts/` のメール送信で、DB の値を HTML に入れる前にエスケープしているか。配信停止リンクがあるか。確認済み（`confirmed_at`）の人だけに送っているか |
| 6 | **SECURITY DEFINER 関数** | `search_path` が固定されているか。anon が実行できる関数が、個人情報や任意の更新を返さないか |
| 7 | **エラー処理** | 保存に失敗したのに「完了」と表示していないか（`.catch(function(){})` で握りつぶしていないか） |
| 8 | **外部スクリプト** | CDN の `<script>` に `integrity` があるか |
| 9 | **ワークフロー** | `run:` に `${{ github.event... }}` を直接埋め込んでいないか。`permissions` が最小か。DRY_RUN が正しく効くか |

## 3. 報告
「深刻度（高/中/低）・場所（ファイル:行）・何が起きうるか・直し方」の表にする。DB 側で未確認の項目は「要確認」とし、確定させる読み取り専用の SQL を添える（`db-change` スキルの「運営者に渡す」の形式で）。

## 4. 直す
- 修正は1件ずつ、`db-change`・`preview-ui`・`release` スキルの手順で
- 直したら `docs/decisions.md` に記録する
