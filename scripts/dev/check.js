#!/usr/bin/env node
/**
 * 構文チェック（コミット前・PR 時に実行）— 標準ライブラリのみ
 *
 *   node scripts/dev/check.js              # 基準ブランチ（既定: origin/dev）との差分で変わったファイル
 *   node scripts/dev/check.js --all        # 全ファイル
 *   node scripts/dev/check.js a.html b.js  # 指定ファイル
 *   BASE_REF=origin/main node scripts/dev/check.js   # 比較先を変える
 *
 * 検査内容
 *   - .html: インラインスクリプト（src なし・JSON-LD/JSON を除く）の JS 構文
 *            JSON-LD は JSON として正しいか
 *   - .js / .gs: JS 構文（Apps Script の .gs も JS として扱う）
 *   - .json: JSON として正しいか（data/ 配下の大きな生成物も含む）
 * 終了コード: エラーがあれば 1
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const EXT = new Set(['.html', '.js', '.gs', '.json']);
const SKIP = [/^node_modules\//, /^\.preview\//, /^reports\//, /\.min\.js$/];

function sh(cmd) {
  return execSync(cmd, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

function targetFiles(args) {
  if (args.includes('--all')) {
    return sh('git ls-files').split('\n');
  }
  const named = args.filter(a => !a.startsWith('--'));
  if (named.length) return named;
  const base = process.env.BASE_REF || 'origin/dev';
  let list = [];
  try {
    list = sh(`git diff --name-only --diff-filter=ACMR ${base}...HEAD`).split('\n');
  } catch (e) {
    console.error(`比較先 ${base} が見つからないため全ファイルを検査します`);
    return sh('git ls-files').split('\n');
  }
  // まだコミットしていない変更も含める
  try { list = list.concat(sh('git diff --name-only --diff-filter=ACMR HEAD').split('\n')); } catch (e) {}
  try { list = list.concat(sh('git ls-files --others --exclude-standard').split('\n')); } catch (e) {}
  return [...new Set(list)];
}

function checkJs(code, label) {
  try {
    new vm.Script(code, { filename: label });
    return null;
  } catch (e) {
    // module 構文（import/export）のスクリプトは関数として再判定しない（このリポジトリでは未使用）
    return e.message;
  }
}

function checkFile(rel) {
  const full = path.join(ROOT, rel);
  const ext = path.extname(rel);
  const errors = [];
  const text = fs.readFileSync(full, 'utf8');

  if (ext === '.json') {
    try { JSON.parse(text); } catch (e) { errors.push(`JSON: ${e.message}`); }
  } else if (ext === '.js' || ext === '.gs') {
    const err = checkJs(text.replace(/^#!.*\n/, '\n'), rel);
    if (err) errors.push(`JS: ${err}`);
  } else if (ext === '.html') {
    const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
    let m, n = 0;
    while ((m = re.exec(text))) {
      n++;
      const attrs = m[1];
      const body = m[2];
      if (/\bsrc\s*=/.test(attrs) || !body.trim()) continue;
      const line = text.slice(0, m.index).split('\n').length;
      if (/type\s*=\s*["']?application\/(ld\+)?json/i.test(attrs)) {
        try { JSON.parse(body); } catch (e) { errors.push(`JSON-LD（${line}行目〜）: ${e.message}`); }
        continue;
      }
      if (/type\s*=\s*["']?module/i.test(attrs)) continue;
      const err = checkJs(body, `${rel}#script${n}`);
      if (err) errors.push(`JS（${line}行目〜のscript）: ${err}`);
    }
  }
  return errors;
}

function main() {
  const files = targetFiles(process.argv.slice(2))
    .filter(Boolean)
    .filter(f => EXT.has(path.extname(f)))
    .filter(f => !SKIP.some(r => r.test(f)))
    .filter(f => fs.existsSync(path.join(ROOT, f)));

  let bad = 0;
  for (const f of files) {
    const errs = checkFile(f);
    if (errs.length) {
      bad++;
      console.log(`✗ ${f}`);
      errs.forEach(e => console.log(`    ${e}`));
    }
  }
  console.log(`\n検査 ${files.length} ファイル / エラー ${bad} ファイル`);
  if (bad) process.exit(1);
}

main();
