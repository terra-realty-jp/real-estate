---
name: preview-ui
description: 画面（HTML/CSS/表示用JS）を変更したあと、main に出す前にスマホ幅のスクリーンショットを撮って運営者に送るときに使う。
---

# 見た目の確認（スマホ幅スクリーンショット）

GitHub Pages は main しか公開しないため、dev の見た目は本番前に見られない。運営者はスマホで確認するので、**画像で見せる**。

## 手順
1. 変更したページを洗い出す（`git diff --name-only origin/dev...HEAD -- '*.html'`）。共通ファイル（`supabase-client.js` など）を変えたら、影響する代表ページ（`inage/map.html`、`inage/qa.html`、`tools/1-ai-satei.html` など）も含める
2. 撮影する
   ```bash
   python3 scripts/dev/preview.py inage/map.html inage/qa.html        # 390px（スマホ）
   python3 scripts/dev/preview.py --full inage/sell.html              # ページ全体
   python3 scripts/dev/preview.py --width 1280 index.html             # PC 幅（必要なときだけ）
   ```
   出力は `.preview/`（git 管理外）。`JSエラー:` が出たら、それは不具合なので直してから撮り直す
3. **自分で画像を見て**確認する（Read で開く）。合格基準:
   - 文字のはみ出し・重なり・横スクロールがない
   - ボタンが指で押せる大きさ（目安 44px 以上）で、詰まりすぎていない
   - 文言に誤り・誇張・根拠のない数字がない（`docs/strategy.md` の品質チェックリスト）
   - 変更した箇所が意図どおりに表示されている
4. 不合格なら直して 2 に戻る
5. 合格した画像を、変更点の説明1行と一緒に運営者へ送る（SendUserFile、表示は render）。Before/After が分かると良い場合は、変更前（`git stash` か dev のチェックアウト）も撮って並べる

## 制約（運営者にも一言伝える）
この環境からは Supabase のデータ・地図の背景タイル・Web フォントに届かないことがある。その部分は「データなし」の見た目になる。確認できるのはレイアウト・文言・崩れまで。
