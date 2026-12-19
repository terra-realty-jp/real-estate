---
name: law-radar
description: 法改正レーダーを回すときに使う。国の一次資料から不動産に関係する改正を集め（law-scout）、記事にするものを判定し、稲毛区の所有者向けの解説ページ（inage/kaisei-*.html）を書き、事実確認（fact-checker）とレビュー（reviewer）を通して dev に PR を出すまでの手順。
---

# 法改正レーダー

> **毎週土曜の定期タスクで回す（2026-12-12 運営者の指示で再開）**。書くかどうかは、執筆者ではなく strategy の役割エージェント（調査役・批判役・判定役）が決める。1回に書く記事は最大1本。条件を満たす候補がなければ書かない。

**目的**: 法改正の直後は、業者の古いやり方が使えなくなり、困った人が検索を始めるのに、地域に合わせた解説がまだない。その「すき間」に、稲毛区の所有者向けの正確な解説を最初に置く。北極星（業者だけが知っていたことを住民が自分で知れるようにする）に沿うものだけを扱う。

## 役割分担

| 役割 | 担当 | やること |
|---|---|---|
| 収集 | `law-scout`（real-estate） | 一次資料から候補を集め、ブリーフの JSON を返す |
| 調査 | `researcher`（strategy） | 候補ごとに、同じ問いに答える既存の解説（国・自治体・大手・士業）を出典つきで集める |
| 批判 | `critic`（strategy） | 重複・誇張・士業法・北極星の観点で、記事にした場合の穴を突く |
| 判定 | `judge`（strategy） | 書く候補を最大1つ選ぶ（または「今回は書かない」）。「既存の解説にない中身」を明記する |
| 執筆 | このセッション（司令塔） | 判定どおりに書く。判定にない中身を足さない |
| 事実確認 | `fact-checker`（real-estate） | 記事の事実を一次資料と突き合わせる |
| コードの点検 | `reviewer`（real-estate） | 差分の壊れ・安全・ルール違反 |

各役は別のエージェントにする。書いた本人が、書くかどうかの判定や確認をしない。strategy のエージェントを使うため、`terra-realty-jp/strategy`（非公開）もセッションに追加する。

## 手順

1. **開始**: `docs/dev-workflow.md` のセッション開始手順で `feature/law-radar-<id>` を dev から切る
2. **収集**: `law-scout` を呼ぶ。返ってきた候補を `data/law-radar.json` の `items` に `status: "candidate"` で追記（`id` が同じものは上書き）し、`updated` を今日にする
3. **議論と判定**: `candidate` と `watch` の候補を、strategy の `researcher` → `critic` → `judge` に順に渡す。記録は strategy の `debates/<日付>-law/`（01-research / 03-critique / 04-verdict）に置き、strategy の `decisions.md` に1行で結論を書く。判定役は次の4つをすべて満たす候補だけを「書く」にする（満たさないものは `status: "watch"`）
   - **重ならない**: 同じ問いに答える法務省・法務局・自治体・大手サイトの解説を検索し、それらに無い中身（このサイトのデータ・地域の事実・ほかに無い確かめ方など）を1つ以上、根拠つきで書ける。町名を入れるだけでは「無い中身」に数えない
   - 一次資料で、施行日・対象者・期限・金額がすべて確認できる
   - 稲毛区の所有者に当てはまる人がいる（`inage_angle` が具体的）
   - 既存のページ（各区の souzoku / akiya-guide / baikyaku-guide など）と内容が重ならない
4. **執筆**: `inage/kaisei-<短い名前>.html` を作る。既存の `inage/kaisei-jusho-touki.html` を型にする
   - 冒頭に「結論」3行、施行日と確認日、一次資料へのリンク（go.jp）を必ず置く
   - 個別の判断は書かない（「あなたの場合は」ではなく「一般に」）。税額・登記の代理・鑑定は扱わない
   - 相談の受付・特定の会社への誘導・「無料相談」は書かない（`check-site.js` の禁止語）
   - 町名を差し込んで地域向けに見せない（制度はどの町でも同じ。地域の独自の事実がある場合だけ書く）
5. **一覧と導線**: `inage/kaisei.html` に記事を足す。`data/law-radar.json` の該当項目を `status: "published"`・`page`・`checked` に更新。`sitemap.xml` に追加
6. **検証**: `node scripts/dev/check.js` と `node scripts/dev/check-site.js` がエラー 0。`preview-ui` スキルでスマホ幅の画像を撮る
7. **事実確認**: `fact-checker` を呼ぶ。「要修正」をすべて直し、直したら再度呼ぶ（合格まで）
8. **レビュー**: `reviewer` を呼び、「要修正」を解消
9. **記録と PR**: `improvement-log.md` に追記し、dev に PR を出す。PR 本文に strategy の判定ファイルの場所を書く。PR チェックが通れば dev にマージしてよい。main へのマージは運営者の「マージして」があったときだけ（`release` スキル）

## 見直し

`data/law-radar.json` の `checked` が90日より古い published の項目は、一次資料を開き直して内容・リンクが変わっていないか確認し、`checked` と各ページの「確認日」を更新する。
