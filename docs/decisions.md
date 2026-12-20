# 決定記録（Decision Log）

> 「なぜこうなっているのか」を後から追えるように、運用・設計上の決定を日付つきで残す。
> **いつ読むか**: 既存の仕組みを変える前／「これは意図的か？」と迷ったとき
> **書き方**: 新しい決定は**一番上**に追加する。過去の決定を覆すときは、元の項目を消さずに「→ YYYY-MM-DD に変更」と追記する。

| 項目 | 内容 |
|---|---|
| 日付 | 決めた日 |
| 決定 | 何を決めたか（1行） |
| 理由 | なぜそうしたか |
| 影響 | 関係するファイル・テーブル・運用 |

---

## 2026-12-20 稲毛区の取引データは、町ごとに分けて保存する（W3）
| 項目 | 内容 |
|---|---|
| 決定 | `fetch-inage-properties.js` で隣の町を主要12町にまとめるのをやめる。まとめるのは同じ町の表記ゆれ（作草部町→作草部 など）だけ。地図にない町は国交省の町名のまま保存する |
| 理由 | 「長沼町」の数字に長沼原町・高品町などの取引が入り、町の数字として誤解される（北極星：誤情報を出さない）。区全体の件数は変わらない |
| 影響 | `inage_properties.town_name`（次回の取得で入れ替え）、`inage/map.html` の注記、`scripts/d0-audit.js`。地図の12町の件数は減る。`inage/area-naganuma.html` の固定の数字は従来の範囲のままで、注記もそのまま |


## 2026-12-12 法改正レーダーの定期タスクを再開する（役割エージェントの判定つき）
- **決定**: 運営者の指示で、毎週土曜の定期タスクを再開する。ただし書くかどうかは、執筆者ではなく strategy の調査役・批判役・判定役が決める。1回最大1本、既存の解説と重ならない中身があるものだけ。事実確認・レビューを通して dev まで入れる。本番は運営者の「マージして」のときだけ
- **理由**: 運営者「定期タスクは止めなくていい。決めている方針に則って」「私のレビューはいらない。役割エージェントで議論したものを進めて」
- **影響**: `.claude/skills/law-radar/SKILL.md`・`CLAUDE.md`

## 2026-12-12 取引データ取得の修正（D0-3）
- 監査（`scripts/d0-audit.js` / `d0-audit.yml`）で、町名の表にない取引を捨てていたことが判明。12四半期の住宅系の取引のうち、中央区は約75%（926/1233件）、花見川区は約50%、若葉区は約34%、美浜区は約26% が DB に入っていなかった
- 修正: 表にない町は「○区その他」として残す。稲毛区も他区と同じ直近12四半期に（以前は5四半期）。1四半期でも取得に失敗したら、既存データを消す前に止める。API が 200 以外を返したら失敗扱い
- 地図は表にある町だけを表示するので「○区その他」は画面に出ない。区全体の集計は欠けなくなる
- 毎月のデータ更新ワークフロー（エリア単価・金利・公示地価・月次レポート・GeoJSON）が main に直接書き込んでいたのを、dev に書き込むよう変更（CLAUDE.md のルール2「無人実行では main に触れない」）。反映は運営者の「マージして」で行う

## 2026-12-12 法改正レーダーを休止し、公開した記事を直す（事業レビューの判定）
- **決定**: 毎週の定期タスク（法改正記事の自動作成）を止める（運営者の指示 12/12）。記事は1本ずつ、既存の解説と重ならないことを確かめてから書く（新しい記事を書くこと自体は禁止しない＝運営者 12/12）。公開済みの3ページは URL を残し、言い過ぎ（「ほとんど説明されてこなかった」「DMの多くは」）・確かめられない記述（照会の開始時期）・未検査のページ（AI査定・地図）へのリンク・町名の差し込みを直す。住所変更登記の記事は既存の公的資料・解説と重なるため、導線とサイトマップから外す（URL は残す）。作り方の説明に AI を使っていることを書く
- **理由**: 非公開の事業レビューの判定（事実確認エージェントを通した後も言い過ぎが残っていたこと。既存の解説との重複。無人で記事が dev に入ると、確認しないまま本番に混ざるおそれ）
- **今後**: 方針・新しい施策は、非公開の事業レビューで決めてから始める（CLAUDE.md に明記）
- **影響**: `inage/kaisei.html`・`inage/kaisei-uketsukecho.html`・`inage/kaisei-jusho-touki.html`・`inage/index.html`・`sitemap.xml`・`data/law-radar.json`・`CLAUDE.md`・`.claude/skills/law-radar/SKILL.md`

## 2026-12-12 法改正レーダーを始める（稲毛区の制度改正ガイド）
- **決定**: 法改正の直後に、業者の手法が変わり困った人が検索を始める「すき間」に向けて、稲毛区の所有者向け解説を `inage/kaisei*.html` に置く。別サイトは作らず今のサイトに載せる。収集（`law-scout`）・判定と執筆（本人）・事実確認（`fact-checker`）・コード点検（`reviewer`）を分ける。手順は `.claude/skills/law-radar/`、台帳は `data/law-radar.json`
- **理由**: アクセスを1つのサイトに集める。全国向けの法改正解説は大手と競合するが、地域に落とした解説は重ならない。書いた本人が事実確認をしない
- **ルール**: 根拠は国の一次資料（go.jp）のみ。各ページに確認日と一次資料のリンクを必須とし、`check-site.js` で点検する。個別の法的判断・税額・登記代理・鑑定は扱わない
- **影響**: `inage/kaisei.html`・`inage/kaisei-uketsukecho.html`・`inage/kaisei-jusho-touki.html`・`inage/index.html`・`inage/souzoku.html`・`sitemap.xml`・`scripts/dev/check-site.js`・`.claude/agents/`・`.claude/skills/law-radar/`

## 2026-12-12 壊れたら気づく仕組み（C-1・C-3）
- C-1: `scripts/dev/check-site.js` を PR チェックに追加（リンク切れ・onclick 等の未定義関数・載せてはいけない語・地図ページの必須部品）。初回の実行で tools/5 の積算評価カード（関数が未定義で動かない）を発見し修正
- C-3: `live-check.yml` で毎朝本番の30ページをブラウザで開き、HTTP・JSエラー・地図の描画を確認。問題があれば Issue（直れば自動で閉じる）。通知メールの Secrets がなくても動くよう Issue を使う

## 2026-11-30 個人情報を受け取らない（入力窓口をすべて閉じる・問い合わせ窓口も置かない）
- **決定**: メール通知・物件登録・投資家登録・Q&A 投稿・ツール入力の送信・AI査定の相談フォームとメール保存・アカウント登録を止める。notify/sell ページは「受付終了」だけの noindex ページにし、サイトマップとリンクから外す。プライバシーポリシーを実態（GA4・匿名の利用記録・端末内保存）に合わせて書き直し、問い合わせ窓口は置かない
- **理由**: 運営者の決定（問い合わせは受け付けない／保有している個人情報はない）。個人情報を預からなければ、開示請求などの窓口を置く必要もない。旧ポリシーは「アクセス解析なし」「外部送信なし」と書いており、実態と違っていた
- **残した入力**: 匿名の利用記録（card_usage_log）のみ
- **影響**: 各区 `notify.html`・`sell.html`・`qa.html`、`tools/1`・`tools/3`、`supabase-client.js`（`sbSaveToolSubmission`・`sbInsertBuyerInterest`・`sbRenderAuthBar`・`sbShowAuthModal` を無効化）、`privacy.html`、`sitemap.xml`。DB 側は `scripts/stop-pii-inputs.sql`（本番反映後に実行）。Supabase の新規登録（Authentication の Allow new users to sign up）もオフにする。メール送信の定期実行（send-confirmations・match-notify・inage-email-notify）も止めた（手動実行のみ残す）。稲毛区の「買い手候補数」は根拠のない固定値だったため表示を終了

## 2026-11-29 開発体制をガイドライン（記憶の外部化・グラウンディング・スキル化・検証ループ）に沿って整備
- **決定**: CLAUDE.md を「地図」にし、内容を `docs/` に分割。DB の実構成を週1で自動書き出し。定型作業を `.claude/skills/` に、レビュー担当を `.claude/agents/` に定義。PR 時に自動チェックを実行
- **理由**: 782行の単一ファイルでは必要な情報に辿り着きにくく、DB 定義も実態と乖離していた。スマホ運用ではチャットで毎回手順を説明するコストが大きい
- **採用しなかったもの**: tmux による複数 AI の対話（PC 常駐が前提でスマホ運用に合わない。Claude のサブエージェントで代替）／組織のインセンティブ設計（1人運営のため対象外）
- **影響**: `CLAUDE.md` / `docs/*` / `.claude/skills/*` / `.claude/agents/*` / `scripts/dev/check.js` / `.github/workflows/pr-check.yml` / `.github/workflows/db-schema-snapshot.yml`

## 2026-11-29 「マージして」と指示されたときは Claude が dev→main をマージしてよい
- **決定**: 運営者がチャットで明示的に指示した場合に限り、Claude が dev→main の PR を作成・マージする。指示がなければ PR 作成まで。無人実行では main に触れない
- **理由**: スマホ運用で毎回 GitHub を開いてマージするのは手間。最終判断（指示）は人間が持つので Human-in-the-Loop は保たれる
- **影響**: `docs/dev-workflow.md`（実装ルール）、`docs/architecture.md`（ブランチ運用）

## 2026-11-29 Google Apps Script を廃止し、ツールの入力は Supabase `tool_submissions` に保存
- **決定**: ツール1・2・3・5の送信先を GAS（スプレッドシート）から `tool_submissions` に変更。GAS とスプレッドシートは削除済み
- **理由**: GAS はスマホから保守できず、公開 URL に誰でも書き込めた。データの置き場所を Supabase に一本化
- **影響**: `supabase-client.js`（`sbSaveToolSubmission`）、`scripts/create-tool-submissions.sql`（実行済み）

## 2026-11-29 夜間の自動改善は当面停止
- **決定**: ローカル cron 削除後のクラウド移行は保留。再開するときは `docs/nightly-automation.md` と `docs/dev-workflow.md` の実装ループを使う
- **理由**: 運営者判断（まず手動の開発体制を固める）
- **影響**: なし（再開時は Claude の予定タスクとして作成する）

## 2026-11-29 見た目確認用の `scripts/dev/preview.py` は「標準ライブラリのみ」ルールの例外
- **決定**: 開発専用ツールに限り Playwright を使ってよい。GitHub Actions からは使わない
- **理由**: GitHub Pages は main しか公開しないため、本番前の見た目をスマホで確認する手段が他にない

## 2026-11-28 公開前セキュリティ修正
- **決定**: 通知登録者・投資家の表は anon から読めないようにし、件数は RPC（`count_active_subscribers` / `count_town_demand`）で返す。登録はダブルオプトイン（確認メール）＋ワンクリック配信停止。Q&A 投稿は `pending` のみ受付。投稿・登録は文字数・形式を RLS で制限
- **理由**: 登録者のメールアドレスが誰でも読める状態だった（実害なし・登録0件）。Q&A は直接公開＋XSS が可能だった
- **影響**: `scripts/security-fix-2026-11.sql`（実行済み）、`subscription.html`、`scripts/send-confirmations.js`、PR #11

## 2026-11-28 ローカル crontab を削除し、バッチは GitHub Actions のみに
- **決定**: PC 常駐の処理をなくす。データ生成系ワークフローは bot が main に直接 push する（人間・Claude の main 直コミット禁止の例外）
- **理由**: 環境依存をなくし、どこからでも同じ状態で開発できるようにする
- **影響**: `docs/architecture.md`、`docs/dev-workflow.md`（セッション開始時に main を dev に取り込む手順）

## 2026-06-03 GitHub Organization `terra-realty-jp` へ移行
- **決定**: 公開 URL から個人名を除き、TERRA REALTY に統一
- **影響**: 公開 URL は `https://terra-realty-jp.github.io/real-estate/`
