---
name: release
description: 作業ブランチを dev に入れる、または dev を main（本番）に反映するときに使う。PR の作成、運営者の「マージして」指示でのマージ、デプロイ確認までの手順。
---

# 反映（作業ブランチ → dev → main）

## 前提ルール
- main に直接 push しない
- **dev → main のマージは、運営者がチャットで「マージして」と明示的に指示したときだけ**。指示がなければ PR を作って URL を伝えるまで
- 無人実行（予定タスクなど）では main に触れない
- GitHub の操作は REST API（`gh api`）で行う（この環境では GraphQL が使えないため `gh pr create` は不可）

## A. 作業ブランチ → dev
1. 合格基準を満たしていることを確認（`CLAUDE.md` の「検証の合格基準」）
2. push: `git -c push.negotiate=true push -u origin <ブランチ>`
3. PR 作成:
   ```bash
   gh api repos/terra-realty-jp/real-estate/pulls -f title='<種別>: <内容>' -f head='<ブランチ>' -f base='dev' -F body=@/tmp/pr.md --jq '.number'
   ```
   本文には「概要／主な変更／確認したこと／マージ後に必要な作業（SQL の実行など）」を書き、末尾に生成元の行を付ける
4. PR チェック（`pr-check.yml`）の結果を確認: `gh api repos/terra-realty-jp/real-estate/commits/<sha>/check-runs --jq '.check_runs[] | [.name,.conclusion] | @tsv'`
5. チェックが通れば dev にマージしてよい: `gh api -X PUT repos/terra-realty-jp/real-estate/pulls/<番号>/merge -f merge_method=merge`

## B. dev → main（本番）
1. 反映内容を確認: `git fetch origin && git log --oneline origin/main..origin/dev`
   - 自分の知らないコミットが含まれていたら、内容を運営者に伝える
2. **DB の SQL が必要な変更なら、運営者が実行済みかを先に確認**（未実行のまま本番に出すと動かない）
3. dev → main の PR を作り、URL を運営者に伝える
4. 運営者が「マージして」と言ったらマージする。言われていなければ待つ（スマホでは PR 画面の「Merge pull request」→「Confirm merge」で本人もマージできる、と添える）
5. デプロイ確認（1〜2分）:
   ```bash
   gh api "repos/terra-realty-jp/real-estate/actions/runs?per_page=8" --jq '.workflow_runs[] | select(.name=="pages build and deployment") | [.head_sha[0:7], .status, .conclusion] | @tsv' | head -2
   ```
   `completed success` で完了。失敗したらログを見て原因を報告する
6. 運営者に「反映した内容」と「本人に確認してほしいこと（1〜3点）」を短く伝える

## 補足
- main には bot（データ更新系のワークフロー）が直接コミットする。dev に取り込むときは `git merge origin/main`
- 反映後に問題が出たら、`git revert` のコミットを作って同じ手順で戻す（main の履歴を書き換えない）
