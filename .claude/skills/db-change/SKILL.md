---
name: db-change
description: Supabase のテーブル・列・RLS ポリシー・権限・関数を追加または変更するときに使う。SQL を作り、使い捨ての Postgres で検証し、運営者がスマホで貼り付けて実行できる形で渡すまでの手順。
---

# DB 変更（Supabase）

運営者は Supabase の SQL Editor に**貼り付けて Run するだけ**にする。SQL を書く・検証する・結果を確認するのは Claude の仕事。

## 1. 事実を確認する（推測しない）
- `docs/generated/db-schema.md` を読み、対象テーブルの**今の**列・ポリシー・権限・関数を確認する
- 取得日時が古い／未生成なら、運営者に「DB構成の書き出し」ワークフローの実行を提案するか、確認用 SELECT を渡して結果をもらう
- 設計意図は `docs/db-schema.md`、過去の判断は `docs/decisions.md`

## 2. SQL を書く（`scripts/<内容>.sql`）
必ず守ること:
- **冪等**にする（`create ... if not exists`、`drop policy if exists` → `create policy`、`create or replace function`）。2回実行しても壊れない
- 全体を `begin; ... commit;` で囲む
- 新しい表には **RLS を有効化**し、ポリシーと **GRANT を対で**書く
  - anon / authenticated: 必要な操作だけ（読ませないなら SELECT を付けない）
  - service_role: `select, insert, update, delete`（Actions のスクリプト用）
- 誰でも INSERT できる表は、`with check` で**値の形と長さを制限**する（`true` だけのポリシーは作らない）
- `security definer` の関数には `set search_path = ''` を付け、表名は `public.` を付けて書く。実行権限は `revoke all ... from public` のあと必要なロールにだけ `grant execute`
- 個人情報（メール・電話・氏名）を含む表は anon に SELECT させない。件数が必要なら件数だけ返す関数を作る
- 最後に確認用の `select`（ポリシー一覧や権限）を1つ置き、運営者が結果を送り返せるようにする

## 3. 使い捨ての Postgres で検証する
```bash
bash scripts/dev/pg-sandbox.sh start
# 対象の表が sandbox に無ければ、docs/generated/db-schema.md を見て最小限の表を先に作る
bash scripts/dev/pg-sandbox.sh run scripts/<内容>.sql            # 2回実行して両方成功すること
bash scripts/dev/pg-sandbox.sh psql -c "set role anon" -c "<拒否されるべき操作>"   # 拒否を確認
bash scripts/dev/pg-sandbox.sh psql -c "set role anon" -c "<許可されるべき操作>"   # 成功を確認
```
合格基準: 2回実行が成功／拒否されるべき操作が拒否される／正常な操作が通る。

## 4. フロント・スクリプト側
- ブラウザからのアクセスは `supabase-client.js` に関数を足して、そこ経由にする
- **SQL 実行前に本番に出ても壊れない**ようにする（エラー時は静かにフォールバック）

## 5. 運営者に渡す
- SQL の全文をチャットにそのまま貼る（コピーしやすいようにコードブロック1つにまとめる）
- 貼り付け先の URL を必ず添える: https://supabase.com/dashboard/project/egiklnkfwynogawdfnjw/sql/new
- 「最後に ○○ が表示されれば成功」と、期待する結果を1行で書く
- 結果（スクリーンショットや CSV）が届いたら、期待どおりか確認してから次へ進む

## 6. 記録
- `docs/decisions.md` の先頭に、何をなぜ変えたかを追記する
- `docs/db-schema.md` の「設計後に追加・変更されたもの」に1行足す
- 実行後、`DB構成の書き出し` ワークフローが次に走ると `docs/generated/db-schema.md` に反映される
