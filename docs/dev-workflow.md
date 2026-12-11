# 開発の進め方

> セッション開始手順、実装ループ、検証（構文チェック・見た目確認）、コミット、実装ルール。
> **いつ読むか**: コードを変更するときは毎回
> 最終更新: 2026-11-29（CLAUDE.md から分割。本文は分割前の内容をそのまま移したもの。各節の日付はその節を書いた時点）

---

## セッション開始時の確認手順（ローカル / クラウド共通）

どの環境でも同じコマンドで通るように、**絶対パスを使わずリポジトリのルートからの相対パス**で書く。

```bash
# 0. リポジトリのルートに移動（ローカルでもクラウドのワークスペースでも同じ）
cd "$(git rev-parse --show-toplevel)"

# 1. 現在地と未コミットの変更を確認
git status && git branch --show-current

# 2. リモートの最新を取得
git fetch origin

# 3. dev の最新と、main に未反映のコミットを確認
git log origin/dev --oneline -10
git log origin/main..origin/dev --oneline   # 出力が空なら本番反映済み

# 4. 直近の作業内容を確認
tail -50 improvement-log.md

# 5. bot が main に積んだ生成物を dev に取り込む（これを忘れると dev が遅れ続ける）
git checkout dev && git pull origin dev
git merge origin/main

# 6. 作業ブランチを dev から切る
git checkout -b feature/<機能名>            # 整理作業なら chore/<内容>
```

### GitHub Actions は `main` に直接 push する

`schedule` 起動のワークフローは `actions/checkout` が既定ブランチ（`main`）を取得するため、
生成物は `github-actions[bot]` 名義で **`main` に直接コミットされる**。これは意図した挙動で、
データ更新や月次レポートが人間のマージ待ちにならないようにするため。

その代わり **`dev` は放っておくと `main` から遅れ続ける**（実際に 2026-06-11〜11-28 で
203コミット遅れた）。上の手順 5 で毎回取り込むこと。

`main` への直接コミットが禁止なのは人間と Claude であり、bot はこの例外にあたる。

現在 `main` に push するワークフロー:
`update-area-prices` / `update-interest-rates` / `update-koji-prices` /
`monthly-market-report` / `fetch-yoto-geojson` / `fetch-ritchi-geojson`

実行環境の違いで変わるのは**環境変数だけ**（次節参照）。
確認手順・ディレクトリ構成・スクリプトの実行方法はローカルとクラウドで同一である。

---

## 実装ルール

- **Supabaseアクセスは `supabase-client.js` 経由のみ**。直接fetchでSupabaseを呼ばない
- **localStorageキー名・データ構造を変更しない**（既存ユーザーのデータが消えるため）
- **`git add` は個別ファイル指定**。`git add -A` や `git add .` は使わない
- **RLSを必ず設定**してからテーブルを公開する
- **1機能ずつコミット**。featureブランチ完成後にdevへマージ
- **mainへの直接コミット禁止**。必ずdev経由。`dev`→`main` のマージは人間が動作確認してから行う（Claude は、運営者がチャットで「マージして」と明示的に指示したときだけ代行する。無人実行ではしない）
- **どこかのサーバーにファイルをアップロードしない**

---

## dev に直接コミットする bot

`db-schema-snapshot`（週1回）は `docs/generated/db-schema.md` を **dev に直接コミット**する。
開発用の資料で本番には影響しないため。作業ブランチを切る前に `git pull origin dev` で取り込むこと。

---

## 構文チェック（コミット前に必ず実行）

```bash
node scripts/dev/check.js            # dev との差分で変わったファイルだけ検査（通常はこれ）
node scripts/dev/check.js --all      # 全ファイルを検査
node scripts/dev/check.js tools/1-ai-satei.html supabase-client.js   # ファイルを指定
node scripts/dev/check-site.js       # 全ページの点検（リンク切れ・未定義の関数・載せてはいけない語・必須の部品）
python3 scripts/dev/check-live.py    # 本番をブラウザで開いて点検（毎朝 live-check.yml でも自動実行）
```

- HTML 内のインラインスクリプト（JSON-LD を除く）、`.js`、`.gs` の構文を検査する。標準ライブラリのみで動く
- PR を `dev` / `main` に出すと GitHub Actions（`pr-check.yml`）でも同じ検査が自動で走る

---

## 見た目の確認（スマホ幅スクリーンショット）

GitHub Pages は `main` しか公開しないため、`dev` や作業ブランチの見た目は本番前に見られない。
UI を変えたら、マージ前に次のコマンドでスマホ幅（390px）の画像を撮り、チャットで運営者に送る。

```bash
python3 scripts/dev/preview.py inage/map.html inage/qa.html   # 出力先: .preview/（git 管理外）
python3 scripts/dev/preview.py --full inage/sell.html          # ページ全体
python3 scripts/dev/preview.py --width 1280 index.html         # PC 幅
```

- 開発専用（Actions では使わない）。Playwright と Chrome が必要で、`scripts/` の標準ライブラリのみルールの例外
- CDN（Leaflet・Chart.js・supabase-js）は npm から取ったローカルコピーで代替する。
  Supabase のデータ・地図タイル・Web フォントは届かないことがあり、その場合は「データなし」の見た目になる
  （レイアウト・文言・崩れの確認が目的）

---

## コミットメッセージ形式

```
feat: 稲毛区相場マップ ヒートマップ表示実装
feat: Q&A掲示板 投稿フォーム追加
feat: 稲毛団地チェッカー スコア計算ロジック実装
fix: Q&A一覧 カテゴリフィルターが動かないバグ修正
chore: Supabase inage_properties テーブルRLS設定
docs: CLAUDE.md ページ構造設計を追記
```

---

## 実装ループ（トークンが尽きるまで繰り返す）

**このセクションを毎ループ開始時に読み、次のアクションを自律判断すること。**

### ループ開始時の確認手順

```bash
cd "$(git rev-parse --show-toplevel)"
git status && git branch --show-current
git fetch origin
git log origin/dev --oneline -5
tail -50 improvement-log.md
```

### 優先順位（この順番を守る）

1. **重大バグ・動作不良** → 最優先で修正
2. **dev への反映確認** → 作業ブランチの成果を `dev` にマージする。`main` へのマージは**行わない**（人間が確認して判断する。未反映分があれば dev→main の PR を作って URL を報告する）
3. **Supabase権限(GRANT)の確認** → 新テーブルは `fix-*-grants.sql` で anon/service_role に付与（未付与だと公開ページに出ない）
4. **集客の初動支援** → SNSシェアボタン・OGP最適化・GBP素材・エリアページ量産（SEO長尾）
5. **notify 他区配信** → 登録者が増えたら `send-inage-notify` を ward 汎用化

（※「他5区の完全実装」「qa投入」「ai-satei Phase2」は2026-06-03までに完了済み。最新は「現在の実装状況」表を参照）

### 1サイクルの手順

1. 現在のfeatureブランチで作業中の機能を確認
2. 未実装の部分を1つ選んで実装
3. 検証（必須）: `node scripts/dev/check.js`。UI を変えたら `preview-ui` スキルで撮影。PR 前に `reviewer` エージェントでレビュー
4. `git add [ファイル名]` → `git commit` → `git push`
5. improvement-log.md に記録
6. 次の実装へ。**止まらない**

### レポートルール（必須）

- **「次のアクション」の箇条書きをレスポンス末尾に書かない**
- 何をやったかを1〜2文で簡潔に報告し、そのまま次の実装に移る
- 外部APIキーや認証が必要で詰まった場合のみユーザーに確認する
- それ以外は自律判断で実装を続ける

### 各サイクル後に必ず記録（improvement-log.md）

```
## YYYY-MM-DD HH:MM

- **対象**: ファイル名
- **施策**: 施策①〜⑤
- **実装内容**: 何をどう作ったか
```
