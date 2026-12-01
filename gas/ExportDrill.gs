/**
 * 技術士 問題Ⅰドリル — スプレッドシート → JSON 書き出し（GAS）
 * ---------------------------------------------------------------------------
 * RCCM択一（ExportToJson.gs）の形式を流用し、問題Ⅰドリル用に作り直したもの。
 * RCCMのファイルとは別物。RCCMのスプレッドシートには入れないこと。
 *
 * ・「建設_解決策出し_1」のような「部門_種別_番号」のシートを全部読み、
 *   シートごとに JSON を1つ書き出す（例：KA_1.json）。
 * ・M列（公開）が ○ の行だけを書き出す。
 * ・問題が0件のシート（_2 など）も、空のJSONとして書き出す（アプリのメニューに (0) と出る）。
 * ・manifest.json も毎回作り直す。
 * ・書き出し先は、このスプレッドシートと同じフォルダの中の「問題Ⅰドリル_data」フォルダ。
 *   （RCCMの manifest.json を上書きしないよう、ドライブ全体は探さない）
 *
 * v2（2026-11-10）：
 * ・種別に「論理の基礎（F）」「条件の読み替え（G）」を登録。
 * ・追加の列（無くてもよい）を書き出す：N列「セット」／O列「論点」／P列「並び固定」。
 *   見出しの文字で探すので、列の位置は問わない。見出しが無いシートは今までどおり書き出す。
 *
 * v7（2026-12-01）：表示名
 * ・「使い方」の一覧の「種別」の次に「表示名」の列を足した。ここに書いた名前が、アプリの種別の一覧に
 *   「知識 道の駅」のように出る（空欄なら今までどおり「知識 3」）。学習記録の区切り（KE_3 など）は変わらない。
 * ・「目次を作り直す」は、「内容」と「表示名」に書いた文字を残す（列の位置ではなく見出しの文字で探す）。
 * ・「GitHubに公開する」「ドライブに書き出すだけ」は、最初に目次も作り直す。新しいシートも一覧に載る。
 *
 * v6（2026-11-12）：番号のシート名と目次
 * ・シート名を「K01」「N01」のような番号にできる（1文字目＝部門の記号、続けて2桁の数字）。
 *   種別は、シートのC列「種別」から読み取る。1つのシートには、1つの種別だけを入れる。
 *   アプリに出る「論理の基礎 2」などの番号は、同じ部門・同じ種別の中で、シートの番号が小さい順に 1、2、3… と付く。
 *   （今までの「部門_種別_番号」の名前のシートも、そのまま書き出せる）
 * ・メニュー「目次を作り直す」で、「使い方」シートの一覧と、各シートのA1セルへのリンクを作り直す。
 * ・メニュー「データベースに入れ替える」で、番号のシートにまとめたスプレッドシートを、このスプレッドシートに取り込む。
 *   今までの「部門_種別_番号」のシートは、削除するか、非表示にして残すかを選べる。
 *
 * v5（2026-11-12）：問題シートの取り込み
 * ・メニュー「問題シートを取り込む」で、別のスプレッドシートにある問題シートを、まとめてこのスプレッドシートにコピーする。
 *   「部門_種別_番号」の名前のシートだけを取り込む。同じ名前のシートが既にあるときは、取り込まずに知らせる。
 *
 * v4（2026-11-11）：段階
 * ・種別に「リスクと対策（H）」を登録。種別の並びを、段階の順（課題が先、解決策が後）に変更。
 * ・追加の列「段階」（無くてもよい）。段階は種別で決まるので、種別と違う段階にしたい問題だけ 1〜6 を入れる。
 *
 * v3（2026-11-11）：GitHubへの直接公開
 * ・メニュー「GitHubに公開する」で、検証 → ドライブに書き出し → GitHub の data/ に反映、までを一度に行う。
 *   ダウンロードとアップロードの手作業がいらなくなる。
 * ・GitHubのトークンは、メニュー「GitHubトークンを登録する」で一度だけ登録する。
 *   トークンはこのコードには書かない（スクリプトのプロパティに保存される）。
 * ・全ファイルを1回のコミットにまとめて送る。中身が前回と同じなら、何も送らない。
 *
 * 使い方：メニュー「問題Ⅰドリル書き出し」→「GitHubに公開する（検証あり）」
 *        （今までどおり手でアップロードしたいときは「ドライブに書き出すだけ」）
 */

// ===== 設定（通常は変えなくてよい） =====
var EXAM_NAME = '技術士 問題Ⅰドリル';
var SCHEMA_VERSION = '1.1';
var OUTPUT_FOLDER_NAME = '問題Ⅰドリル_data';
var OUTPUT_FOLDER_ID = '';   // 書き出し先を固定したいときだけ、フォルダIDを入れる

// GitHub の公開先（リポジトリを変えたときだけ直す）
var GITHUB_OWNER  = 'tanakkun-hyu';
var GITHUB_REPO   = 'PE_mondai1_drill';
var GITHUB_BRANCH = 'main';
var GITHUB_DIR    = 'data';            // リポジトリの中の、JSONを置くフォルダ
var APP_URL       = 'https://tanakkun-hyu.github.io/PE_mondai1_drill/';
var TOKEN_KEY     = 'GITHUB_TOKEN';    // スクリプトのプロパティの名前（トークンそのものではない）

// 部門（並び順＝この順）。IDの1文字目
var DEPTS = [
  { name: '建設', code: 'K' },
  { name: '農業', code: 'N' }
];
// 種別（並び順＝この順）。IDの2文字目。「知識」を足すときは、ここに1行足してシートを作るだけ
// 段階：①論理の基礎 ②観点と課題 ③解決策出し・説明文の論理 ④リスクと対策 ⑤観点の構築 ⑥条件の読み替え（知識は並行）
var TYPES = [
  { name: '論理の基礎',     code: 'F' },
  { name: '観点と課題',     code: 'B' },
  { name: '解決策出し',     code: 'A' },
  { name: '説明文の論理',   code: 'D' },
  { name: 'リスクと対策',   code: 'H' },
  { name: '観点の構築',     code: 'C' },
  { name: '条件の読み替え', code: 'G' },
  { name: '知識',           code: 'E' }
];
// 列の見出し（1行目）。列の位置ではなく見出しの文字で探す
var HEAD = {
  id: 'ID', dept: '部門', type: '種別', category: 'カテゴリー', source: '出典', question: '問い',
  c1: '選択肢1', c2: '選択肢2', c3: '選択肢3', c4: '選択肢4',
  answer: '正答', explanation: '解説', publish: '公開'
};
// 追加の列（無くてもよい）。見出しがあるシートだけ書き出す
//   セット：同じ言葉を入れた問題は、ID順のままひとかたまり（連問）で出題する
//   論点：その問題で試す力（学習記録の「論点別の正答率」で集計する）
//   並び固定：○ を入れた問題は、選択肢の順番を入れ替えない
//   段階：種別と違う段階にしたい問題だけ、1〜6 を入れる
var OPT_HEAD = { set: 'セット', point: '論点', fixed: '並び固定', stage: '段階' };
// =========================================

var SHEET_RE = /^(.+?)_(.+)_(\d+)$/;     // 今までの名前：建設_論理の基礎_1
var CODE_RE  = /^([A-Z])(\d{2,3})$/;      // 番号の名前：K01
var INDEX_SHEET = '使い方';
var INDEX_HEAD = ['シート', '部門', '種別', '表示名', '番号', '内容', '問題数', 'IDの範囲', '段階'];
var STAGE_MARK = { '論理の基礎': '①', '観点と課題': '②', '解決策出し': '③', '説明文の論理': '③', 'リスクと対策': '④', '観点の構築': '⑤', '条件の読み替え': '⑥', '知識': '並行' };

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('問題Ⅰドリル書き出し')
    .addItem('GitHubに公開する（検証あり）', 'publishDrill')
    .addItem('検証だけする', 'validateDrill')
    .addSeparator()
    .addItem('ドライブに書き出すだけ（検証あり）', 'exportDrill')
    .addSeparator()
    .addItem('目次を作り直す', 'rebuildIndex')
    .addItem('問題シートを取り込む', 'importSheets')
    .addItem('データベースに入れ替える', 'replaceWithDatabase')
    .addSeparator()
    .addItem('GitHubトークンを登録する', 'setGithubToken')
    .addItem('GitHubとの接続を確認する', 'checkGithub')
    .addToUi();
}

function findDept_(name) { for (var i = 0; i < DEPTS.length; i++) if (DEPTS[i].name === name) return { d: DEPTS[i], order: i + 1 }; return null; }
function findType_(name) { for (var i = 0; i < TYPES.length; i++) if (TYPES[i].name === name) return { t: TYPES[i], order: i + 1 }; return null; }
function deptByCode_(code) { for (var i = 0; i < DEPTS.length; i++) if (DEPTS[i].code === code) return { d: DEPTS[i], order: i + 1 }; return null; }
function isSetAside_(name) { return /^(済|旧)_/.test(name); }            // 「済_…」「旧_…」は書き出さない
function isQuestionSheet_(name) { return !isSetAside_(name) && (SHEET_RE.test(name) || CODE_RE.test(name)); }
function isPublished_(v) { var s = String(v).trim(); return s === '○' || s === '〇' || s === '◯'; }
function str_(v) { return v === null || v === undefined ? '' : String(v); }

/** 全シートを読み、パートと検証エラーを返す */
function buildAll_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var parts = [], errors = [], seenId = {};
  var disp = readDisplayNames_();                   // 「使い方」の「表示名」（シート名 → 表示名）

  ss.getSheets().forEach(function (sh) {
    var name = sh.getName();
    if (isSetAside_(name)) return;                   // 「済_…」「旧_…」は対象外
    var m = name.match(SHEET_RE), c = m ? null : name.match(CODE_RE);
    if (!m && !c) return;                            // 「使い方」「旧_…」などは対象外
    var values = sh.getDataRange().getValues();
    var header = (values[0] || []).map(function (h) { return String(h).trim(); });
    var idx = {};
    Object.keys(HEAD).forEach(function (k) { idx[k] = header.indexOf(HEAD[k]); });
    var missing = Object.keys(HEAD).filter(function (k) { return idx[k] < 0; }).map(function (k) { return HEAD[k]; });
    if (missing.length) { errors.push(name + '：見出しが足りません（' + missing.join('、') + '）'); return; }

    var dept, type, no = null, codeNo = null;
    if (m) {
      dept = findDept_(m[1]); type = findType_(m[2]); no = parseInt(m[3], 10);
      if (!dept) { errors.push(name + '：部門「' + m[1] + '」が設定（DEPTS）にありません'); return; }
      if (!type) { errors.push(name + '：種別「' + m[2] + '」が設定（TYPES）にありません'); return; }
    } else {
      dept = deptByCode_(c[1]); codeNo = parseInt(c[2], 10);
      if (!dept) { errors.push(name + '：シート名の1文字目「' + c[1] + '」が、部門の記号（DEPTS）にありません'); return; }
      var tn = '';                                   // 種別は、最初の問題のC列から読む
      for (var r0 = 1; r0 < values.length; r0++) if (str_(values[r0][idx.id]).trim()) { tn = str_(values[r0][idx.type]).trim(); break; }
      if (!tn) return;                               // 問題が1つも無いシートは、書き出さない
      type = findType_(tn);
      if (!type) { errors.push(name + '：種別「' + tn + '」が設定（TYPES）にありません'); return; }
    }
    var prefix = dept.d.code + type.t.code;
    var opt = {};
    Object.keys(OPT_HEAD).forEach(function (k) { opt[k] = header.indexOf(OPT_HEAD[k]); });

    var qs = [];
    for (var r = 1; r < values.length; r++) {
      var row = values[r], rowNo = r + 1;
      var id = str_(row[idx.id]).trim();
      if (!id) continue;
      var at = name + ' ' + rowNo + '行（' + id + '）：';

      if (seenId[id]) errors.push(at + 'IDが重複しています（' + seenId[id] + ' と同じ）');
      seenId[id] = name + ' ' + rowNo + '行';
      if (id.indexOf(prefix) !== 0 || !/^[A-Z]{2}\d{3}$/.test(id))
        errors.push(at + 'IDは「' + prefix + '」＋3桁にしてください');

      if (!isPublished_(row[idx.publish])) continue;  // 公開○だけ書き出す（検証もここから）

      var ans = parseInt(row[idx.answer], 10);
      if (isNaN(ans) || ans < 1 || ans > 4) errors.push(at + '正答は1〜4（今：' + row[idx.answer] + '）');
      if (!str_(row[idx.category]).trim()) errors.push(at + 'カテゴリーが空です');
      if (!str_(row[idx.question]).trim()) errors.push(at + '問いが空です');
      ['c1', 'c2', 'c3', 'c4'].forEach(function (c, i) {
        if (!str_(row[idx[c]]).trim()) errors.push(at + '選択肢' + (i + 1) + 'が空です');
      });
      if (str_(row[idx.dept]).trim() && str_(row[idx.dept]).trim() !== dept.d.name)
        errors.push(at + '部門の列がシート名と違います' + (c ? '（' + c[1] + '＝' + dept.d.name + '）' : ''));
      if (c ? str_(row[idx.type]).trim() !== type.t.name : (str_(row[idx.type]).trim() && str_(row[idx.type]).trim() !== type.t.name))
        errors.push(at + (c ? '種別の列が、このシートの最初の問題（' + type.t.name + '）と違います。1つのシートには、1つの種別だけを入れてください' : '種別の列がシート名と違います'));

      var q = {
        id: id,
        category: str_(row[idx.category]).trim(),
        source: str_(row[idx.source]).trim(),
        question: str_(row[idx.question]),
        choice_1: str_(row[idx.c1]), choice_2: str_(row[idx.c2]),
        choice_3: str_(row[idx.c3]), choice_4: str_(row[idx.c4]),
        answer: ans,
        explanation: str_(row[idx.explanation])
      };
      // 追加の列は、値があるときだけ付ける
      if (opt.set >= 0 && str_(row[opt.set]).trim()) q.set = str_(row[opt.set]).trim();
      if (opt.point >= 0 && str_(row[opt.point]).trim()) q.point = str_(row[opt.point]).trim();
      if (opt.fixed >= 0 && isPublished_(row[opt.fixed])) q.fixed = 1;
      if (opt.stage >= 0 && str_(row[opt.stage]).trim()) {
        var stg = parseInt(row[opt.stage], 10);
        if (isNaN(stg) || stg < 1 || stg > 6) errors.push(at + '段階は1〜6（今：' + row[opt.stage] + '）');
        else q.stage = stg;
      }
      // 選択肢を入れ替えるので、解説は「選択肢1」の形で指す（「1番」「①」は書き換わらない）
      if (!q.fixed && /[1-4１-４]\s*番(?!目)/.test(q.explanation))
        errors.push(at + '解説で選択肢を指すときは「選択肢1」の形にしてください（「1番」は入れ替えに追従しません）');
      qs.push(q);
    }
    // ID順（連問の順番を守る）
    qs.sort(function (a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; });

    parts.push({
      prefix: prefix, code_no: codeNo,
      sheet: name,
      dept: dept.d.name, dept_order: dept.order,
      type: type.t.name, type_order: type.order,
      sheet_no: no,
      display: str_(disp[name]).trim(),
      count: qs.length,
      questions: qs
    });
  });

  // 番号の名前のシートは、同じ部門・同じ種別の中で、番号が小さい順に 1、2、3… と付ける
  var groups = {};
  parts.forEach(function (p) { if (p.code_no !== null) (groups[p.prefix] = groups[p.prefix] || []).push(p); });
  Object.keys(groups).forEach(function (k) {
    groups[k].sort(function (a, b) { return a.code_no - b.code_no; }).forEach(function (p, i) { p.sheet_no = i + 1; });
  });
  var seenKey = {};
  parts.forEach(function (p) {
    p.key = p.prefix + '_' + p.sheet_no;
    p.label = p.dept + ' ' + p.type + ' ' + (p.display || p.sheet_no);
    p.file = p.key + '.json';
    if (seenKey[p.key]) errors.push(p.sheet + '：' + seenKey[p.key] + ' と同じ「' + p.label + '」になります。今までの名前（部門_種別_番号）のシートと、番号の名前のシートに、同じ種別が重なっていないか確かめてください');
    seenKey[p.key] = p.sheet;
    delete p.prefix; delete p.code_no;
  });
  parts.sort(function (a, b) {
    return (a.dept_order - b.dept_order) || (a.type_order - b.type_order) || (a.sheet_no - b.sheet_no);
  });
  return { parts: parts, errors: errors };
}

function validateDrill() {
  var res = buildAll_(), ui = SpreadsheetApp.getUi();
  if (res.errors.length) { ui.alert('検証エラー（' + res.errors.length + '件）\n\n' + res.errors.slice(0, 40).join('\n')); return; }
  ui.alert('検証OK\n\n' + summary_(res.parts));
}

/** 書き出すファイルの一覧（各シートのJSON＋manifest.json）を作る */
function buildFiles_(parts) {
  var now = isoJst_(new Date());
  var manifest = { schema_version: SCHEMA_VERSION, exam: EXAM_NAME, generated_at: now, parts: [] };
  var files = [];
  parts.forEach(function (p) {
    var payload = {
      schema_version: SCHEMA_VERSION, exam: EXAM_NAME,
      part_key: p.key, part_label: p.label, sheet: p.sheet,
      dept: p.dept, type: p.type, sheet_no: p.sheet_no,
      generated_at: now, questions: p.questions
    };
    if (p.display) payload.display = p.display;
    files.push({ name: p.file, content: JSON.stringify(payload, null, 2) });
    var mp = {
      key: p.key, label: p.label, file: p.file, sheet: p.sheet,
      dept: p.dept, dept_order: p.dept_order, type: p.type, type_order: p.type_order,
      sheet_no: p.sheet_no, count: p.count, updated_at: now
    };
    if (p.display) mp.display = p.display;            // アプリは、これがあれば「種別＋表示名」と出す
    manifest.parts.push(mp);
  });
  files.push({ name: 'manifest.json', content: JSON.stringify(manifest, null, 2) });
  return files;
}

/** 検証して、ファイルの一覧を返す。だめなら理由を表示して null */
function prepare_(ui) {
  if (SpreadsheetApp.getActiveSpreadsheet().getSheetByName(INDEX_SHEET)) { try { buildIndex_(); } catch (e) {} }   // 目次も最新にする
  var res = buildAll_();
  if (res.errors.length) { ui.alert('検証エラーのため中止（' + res.errors.length + '件）\n\n' + res.errors.slice(0, 40).join('\n')); return null; }
  if (!res.parts.length) { ui.alert('問題シート（K01 などの番号の名前、または「部門_種別_番号」の名前）が見つかりません。'); return null; }
  return { parts: res.parts, files: buildFiles_(res.parts) };
}

function writeToDrive_(files) {
  var folder = outputFolder_();
  files.forEach(function (f) { writeFile_(folder, f.name, f.content); });
  return folder;
}

/** ドライブに書き出すだけ（今までの動き） */
function exportDrill() {
  var ui = SpreadsheetApp.getUi();
  var pre = prepare_(ui); if (!pre) return;
  var folder = writeToDrive_(pre.files);
  ui.alert('書き出し完了\n\n' + summary_(pre.parts) +
    '\n\n書き出し先：' + folder.getName() + '\n' + folder.getUrl() +
    '\n\nこのフォルダの中身（manifest.json と各JSON）を、GitHub の data/ に上書きでアップロードしてください。' +
    '\n（メニュー「GitHubに公開する」を使えば、アップロードまで自動で行います）');
}

/** 検証 → ドライブに書き出し → GitHub に反映 */
function publishDrill() {
  var ui = SpreadsheetApp.getUi();
  if (!token_()) { ui.alert('GitHubのトークンが登録されていません。\n\nメニュー「GitHubトークンを登録する」で、先に登録してください。'); return; }
  var pre = prepare_(ui); if (!pre) return;

  var ok = ui.alert('GitHubに公開します',
    summary_(pre.parts) + '\n\n公開先：' + GITHUB_OWNER + '/' + GITHUB_REPO + '（' + GITHUB_DIR + '/）\n\nよろしいですか？',
    ui.ButtonSet.OK_CANCEL);
  if (ok !== ui.Button.OK) return;

  var folder = writeToDrive_(pre.files);          // 控えとして、ドライブにも残す
  var result;
  try { result = pushToGithub_(pre.files); }
  catch (e) {
    ui.alert('GitHubへの公開に失敗しました\n\n' + e.message +
      '\n\nドライブへの書き出しは済んでいます（' + folder.getName() + '）。公開中のアプリは、前のままです。');
    return;
  }
  if (!result.changed) { ui.alert('公開済みの内容と同じでした。GitHubには何も送っていません。\n\n' + summary_(pre.parts)); return; }
  ui.alert('公開しました\n\n' + summary_(pre.parts) +
    '\n\n変更のあったファイル：' + result.changedFiles.join('、') +
    '\n\n1〜2分後に、アプリを開き直すと反映されます。\n' + APP_URL);
}

/** 別のスプレッドシートにある問題シートを、まとめて取り込む */
function importSheets() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('問題シートの取り込み',
    '取り込み元のスプレッドシートのURLを貼り付けてください。\n' +
    '（Excelファイルは、Googleドライブで開いて「ファイル → Googleスプレッドシートとして保存」で変換し、変換後のURLを使います）',
    ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var url = String(r.getResponseText() || '').trim();
  if (!url) return;
  var src;
  try { src = SpreadsheetApp.openByUrl(url); }
  catch (e) {
    ui.alert('取り込み元を開けません\n\nURLが正しいか、Googleスプレッドシートに変換済みかを確かめてください。\n（Excelファイルのままでは開けません）\n\n' + e.message);
    return;
  }
  var dst = SpreadsheetApp.getActiveSpreadsheet();
  if (src.getId() === dst.getId()) { ui.alert('取り込み元が、このスプレッドシート自身になっています。'); return; }
  var have = {};
  dst.getSheets().forEach(function (sh) { have[sh.getName()] = true; });
  var added = [], skipped = [], ignored = [];
  src.getSheets().forEach(function (sh) {
    var name = sh.getName();
    if (!isQuestionSheet_(name)) { ignored.push(name); return; }
    if (have[name]) { skipped.push(name); return; }
    var copy = sh.copyTo(dst);
    copy.setName(name);                       // 「〜のコピー」を元の名前に戻す
    added.push(name + '（' + Math.max(0, sh.getLastRow() - 1) + '行）');
  });
  var msg = '取り込んだシート：' + added.length + '\n' + (added.length ? added.join('\n') : '（なし）');
  if (skipped.length) msg += '\n\n同じ名前のシートが既にあるため、取り込まなかったシート：' + skipped.length + '\n' + skipped.join('\n') +
    '\n（入れ替えるときは、先に今あるシートの名前を変えるか削除してから、もう一度取り込む）';
  if (ignored.length) msg += '\n\n問題シートではないため、取り込まなかったシート：' + ignored.join('、');
  msg += '\n\nこのあと「検証だけする」で確かめてから、「GitHubに公開する」を実行してください。';
  if (added.length && dst.getSheetByName(INDEX_SHEET)) { try { buildIndex_(); msg += '\n（「使い方」の目次も作り直しました）'; } catch (e) {} }
  ui.alert('問題シートの取り込み', msg, ui.ButtonSet.OK);
}

/** 「使い方」シートの一覧（目次）と、各シートのA1セルへのリンクを作り直す */
function rebuildIndex() {
  var ui = SpreadsheetApp.getUi(), n;
  try { n = buildIndex_(); } catch (e) { ui.alert('目次を作り直せませんでした\n\n' + e.message); return; }
  ui.alert('目次を作り直しました\n\n一覧に載せたシート：' + n + '\n\n「内容」の列に書いた説明は、そのまま残しています。');
}

function buildIndex_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var us = ss.getSheetByName(INDEX_SHEET);
  if (!us) { us = ss.insertSheet(INDEX_SHEET, 0); us.getRange(1, 1).setValue(EXAM_NAME + '　問題データベース').setFontWeight('bold').setFontSize(14); }
  // 見出しの行を探す（A列が「シート」）。無ければ、今ある内容の2行下に作る
  var W = INDEX_HEAD.length;
  var last = Math.max(us.getLastRow(), 1), lastCol = Math.max(us.getLastColumn(), W);
  var colA = us.getRange(1, 1, last, lastCol).getValues(), hr = 0;
  for (var i = 0; i < colA.length; i++) if (String(colA[i][0]).trim() === INDEX_HEAD[0] && String(colA[i][1]).trim() === INDEX_HEAD[1]) { hr = i + 1; break; }
  // 「内容」と「表示名」に書いた文字は残す。前の見出しの並びから、見出しの文字で列を探す
  var notes = {}, disps = {}, oldW = W;
  if (hr) {
    var oh = colA[hr - 1].map(function (x) { return String(x).trim(); });
    var ni = oh.indexOf('内容'), di = oh.indexOf('表示名');
    for (var w = oh.length; w > 0; w--) if (oh[w - 1]) { oldW = Math.max(W, w); break; }
    for (var j = hr; j < colA.length; j++) {
      var nm = String(colA[j][0]).trim(); if (!nm) continue;
      if (ni >= 0) notes[nm] = colA[j][ni];
      if (di >= 0) disps[nm] = colA[j][di];
    }
  } else hr = last + 2;
  if (us.getLastRow() > hr) us.getRange(hr + 1, 1, us.getLastRow() - hr, oldW).clear();

  // 一覧に載せるシート：番号の名前（部門→番号の順）、次に、それ以外（「使い方」を除く、並んでいる順）
  var items = [], others = [];
  ss.getSheets().forEach(function (sh) {
    var name = sh.getName();
    if (name === INDEX_SHEET || sh.isSheetHidden()) return;
    var aside = isSetAside_(name), c = aside ? null : name.match(CODE_RE), m = aside ? null : name.match(SHEET_RE);
    var info = { sh: sh, name: name, dept: '', type: '', ids: '', exported: !!(c || m), order: 99, no: 0 };
    var v = sh.getDataRange().getValues(), h = (v[0] || []).map(function (x) { return String(x).trim(); });
    var ci = h.indexOf(HEAD.id), cd = h.indexOf(HEAD.dept), ct = h.indexOf(HEAD.type);
    info.pubCol = h.indexOf(HEAD.publish);
    if (ci >= 0) {
      var ids = [];
      for (var r = 1; r < v.length; r++) {
        var id = String(v[r][ci]).trim(); if (!id) continue;
        ids.push(id);
        if (!info.dept && cd >= 0) info.dept = String(v[r][cd]).trim();
        if (!info.type && ct >= 0) info.type = String(v[r][ct]).trim();
      }
      ids.sort();
      if (ids.length) info.ids = ids[0] + '〜' + ids[ids.length - 1];
    }
    if (c) { var d = deptByCode_(c[1]); info.order = d ? d.order : 98; info.no = parseInt(c[2], 10); if (d && !info.dept) info.dept = d.d.name; items.push(info); }
    else others.push(info);
  });
  items.sort(function (a, b) { return (a.order - b.order) || (a.no - b.no); });
  var all = items.concat(others);
  // 種別の中の番号（アプリに出る番号と同じ付け方）
  var cnt = {};
  all.forEach(function (x) {
    if (!x.exported || !x.type) { x.tno = ''; return; }
    var m = x.name.match(SHEET_RE);
    if (m) { x.tno = parseInt(m[3], 10); return; }
    var k = x.dept + '/' + x.type; cnt[k] = (cnt[k] || 0) + 1; x.tno = cnt[k];
  });

  if (oldW > W) us.getRange(hr, W + 1, 1, oldW - W).clear();   // 前の見出しの余り
  us.getRange(hr, 1, 1, W).setValues([INDEX_HEAD]).setFontWeight('bold').setBackground('#E3ECF7').setHorizontalAlignment('center');
  if (!all.length) return 0;
  var rows = all.map(function (x) {
    var q = "'" + x.name.replace(/'/g, "''") + "'";
    return [
      '=HYPERLINK("#gid=' + x.sh.getSheetId() + '&range=A1","' + x.name.replace(/"/g, '""') + '")',
      x.dept, x.type,
      disps.hasOwnProperty(x.name) ? disps[x.name] : '',
      x.tno,
      notes.hasOwnProperty(x.name) ? notes[x.name] : '',
      (x.exported && x.pubCol >= 0) ? '=COUNTIF(' + q + '!$' + colLetter_(x.pubCol + 1) + ':$' + colLetter_(x.pubCol + 1) + ',"○")' : 0,
      x.ids, x.exported ? (STAGE_MARK[x.type] || '') : '—'
    ];
  });
  var first = hr + 1, lastRow = hr + rows.length;
  us.getRange(first, 1, rows.length, INDEX_HEAD.length).setValues(rows).setVerticalAlignment('top').setWrap(true)
    .setBorder(true, true, true, true, true, true, '#BBBBBB', SpreadsheetApp.BorderStyle.SOLID);
  us.getRange(hr, 1, 1, INDEX_HEAD.length).setBorder(true, true, true, true, true, true, '#BBBBBB', SpreadsheetApp.BorderStyle.SOLID);
  us.getRange(first, 2, rows.length, 1).setHorizontalAlignment('center');
  us.getRange(first, 5, rows.length, 1).setHorizontalAlignment('center');
  us.getRange(first, 7, rows.length, 1).setHorizontalAlignment('center');
  us.getRange(first, 9, rows.length, 1).setHorizontalAlignment('center');
  var tot = DEPTS.map(function (d) {
    return ['', '', '', '', '', d.name + 'の合計', '=SUMIF($B$' + first + ':$B$' + lastRow + ',"' + d.name + '",$G$' + first + ':$G$' + lastRow + ')', '', ''];
  });
  us.getRange(lastRow + 1, 1, tot.length, W).setValues(tot).setFontWeight('bold');
  us.getRange(lastRow + 1, 6, tot.length, 1).setHorizontalAlignment('right');
  us.getRange(lastRow + 1, 7, tot.length, 1).setHorizontalAlignment('center');
  us.setFrozenRows(hr);
  return all.length;
}
/** 「使い方」の一覧から、シート名 → 表示名 を読む（一覧や列が無ければ空） */
function readDisplayNames_() {
  var us = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(INDEX_SHEET), map = {};
  if (!us) return map;
  var v = us.getDataRange().getValues(), hr = -1;
  for (var i = 0; i < v.length; i++) if (String(v[i][0]).trim() === INDEX_HEAD[0] && String(v[i][1]).trim() === INDEX_HEAD[1]) { hr = i; break; }
  if (hr < 0) return map;
  var di = v[hr].map(function (x) { return String(x).trim(); }).indexOf('表示名');
  if (di < 0) return map;
  for (var r = hr + 1; r < v.length; r++) { var nm = String(v[r][0]).trim(), d = String(v[r][di]).trim(); if (nm && d) map[nm] = d; }
  return map;
}
function colLetter_(n) { var s = ''; while (n > 0) { var k = (n - 1) % 26; s = String.fromCharCode(65 + k) + s; n = Math.floor((n - 1) / 26); } return s; }

/** 番号のシートにまとめたスプレッドシート（データベース）を取り込み、今までのシートと入れ替える */
function replaceWithDatabase() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('データベースに入れ替える',
    '番号のシート（K01 など）にまとめたスプレッドシートのURLを貼り付けてください。\n' +
    '（Excelファイルは、Googleドライブで開いて「ファイル → Googleスプレッドシートとして保存」で変換し、変換後のURLを使います）',
    ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var url = String(r.getResponseText() || '').trim();
  if (!url) return;
  var src;
  try { src = SpreadsheetApp.openByUrl(url); }
  catch (e) { ui.alert('取り込み元を開けません\n\nURLが正しいか、Googleスプレッドシートに変換済みかを確かめてください。\n\n' + e.message); return; }
  var dst = SpreadsheetApp.getActiveSpreadsheet();
  if (src.getId() === dst.getId()) { ui.alert('取り込み元が、このスプレッドシート自身になっています。'); return; }
  var srcSheets = src.getSheets();
  var nCode = srcSheets.filter(function (sh) { return CODE_RE.test(sh.getName()); }).length;
  if (!nCode) { ui.alert('取り込み元に、番号の名前（K01 など）のシートがありません。URLを確かめてください。'); return; }
  // 入れ替えの対象：今ある問題シートと「使い方」、それに、取り込むシートと同じ名前のシート。ほかのシートには触らない
  var srcNames = {};
  srcSheets.forEach(function (sh) { srcNames[sh.getName()] = true; });
  var olds = dst.getSheets().filter(function (sh) { var nm = sh.getName(); return isQuestionSheet_(nm) || nm === INDEX_SHEET || srcNames[nm]; });
  var ans = ui.alert('データベースに入れ替える',
    '取り込むシート：' + srcSheets.length + '（うち問題シート ' + nCode + '）\n入れ替えの対象になる、今あるシート：' + olds.length + '（問題シートと「使い方」）\n\n' +
    '入れ替えの対象のシートを、削除しますか？\n\n' +
    '「はい」＝削除する\n「いいえ」＝名前の頭に「済_」を付け、非表示にして残す（書き出しの対象からは外れます）\n「キャンセル」＝何もしない',
    ui.ButtonSet.YES_NO_CANCEL);
  if (ans !== ui.Button.YES && ans !== ui.Button.NO) return;

  // 1) 今あるシートを「済_」に変える（名前の衝突を避けるため、先に行う）
  olds.forEach(function (sh) {
    var base = '済_' + sh.getName(), nm = base, k = 2;
    while (dst.getSheetByName(nm)) nm = base + '_' + (k++);
    sh.setName(nm);
  });
  // 2) 取り込む（並んでいる順）
  var added = [];
  srcSheets.forEach(function (sh) { var copy = sh.copyTo(dst); copy.setName(sh.getName()); added.push(copy); });
  // 3) 今までのシートを、削除または非表示にする
  olds.forEach(function (sh) { if (ans === ui.Button.YES) dst.deleteSheet(sh); else sh.hideSheet(); });
  // 4) 取り込んだシートを、元の順に並べる（「使い方」が先頭）
  added.forEach(function (sh, i) { dst.setActiveSheet(sh); dst.moveActiveSheet(i + 1); });
  var n = 0, note = '';
  try { n = buildIndex_(); } catch (e) { note = '\n\n目次は作り直せませんでした（' + e.message + '）。メニュー「目次を作り直す」を実行してください。'; }
  var us = dst.getSheetByName(INDEX_SHEET); if (us) dst.setActiveSheet(us);
  ui.alert('入れ替えました\n\n取り込んだシート：' + added.length + '\n今までのシート：' + olds.length + '（' + (ans === ui.Button.YES ? '削除' : '非表示にして残した') + '）' + note +
    '\n\nこのあと「検証だけする」で確かめてから、「GitHubに公開する」を実行してください。');
}

// ===== GitHub =====
function token_() { return PropertiesService.getScriptProperties().getProperty(TOKEN_KEY) || ''; }

function setGithubToken() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('GitHubトークンの登録',
    'GitHubで発行したトークン（github_pat_ で始まる文字）を貼り付けてください。\n空のまま OK を押すと、登録を消します。',
    ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var t = String(r.getResponseText() || '').trim();
  var props = PropertiesService.getScriptProperties();
  if (!t) { props.deleteProperty(TOKEN_KEY); ui.alert('トークンの登録を消しました。'); return; }
  props.setProperty(TOKEN_KEY, t);
  checkGithub();
}

/** 1回のAPI呼び出し。失敗したら、原因の分かる言葉でエラーにする */
function gh_(method, path, body) {
  var opt = {
    method: method, muteHttpExceptions: true,
    headers: {
      Authorization: 'Bearer ' + token_(),
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    }
  };
  if (body) { opt.contentType = 'application/json'; opt.payload = JSON.stringify(body); }
  var res = UrlFetchApp.fetch('https://api.github.com/repos/' + GITHUB_OWNER + '/' + GITHUB_REPO + path, opt);
  var code = res.getResponseCode(), text = res.getContentText();
  if (code >= 200 && code < 300) return text ? JSON.parse(text) : {};
  var msg = ''; try { msg = JSON.parse(text).message || ''; } catch (e) { msg = text.slice(0, 200); }
  var hint =
    code === 401 ? 'トークンが違うか、期限が切れています。GitHubで発行し直し、「GitHubトークンを登録する」で登録し直してください。' :
    code === 403 ? 'トークンに書き込みの権限がありません。トークンの Repository permissions で Contents を「Read and write」にしてください。' :
    code === 404 ? 'リポジトリが見つかりません。トークンの対象リポジトリに ' + GITHUB_REPO + ' が入っているか、設定の GITHUB_OWNER／GITHUB_REPO／GITHUB_BRANCH が合っているかを確かめてください。' :
    (code === 409 || code === 422) ? '送っている間に、GitHub側が別の内容に更新されました。もう一度「GitHubに公開する」を実行してください。' :
    'しばらくしてから、もう一度実行してください。';
  throw new Error(hint + '\n（GitHubの応答：' + code + ' ' + msg + '）');
}

function checkGithub() {
  var ui = SpreadsheetApp.getUi();
  if (!token_()) { ui.alert('GitHubのトークンが登録されていません。'); return; }
  try {
    var ref = gh_('get', '/git/ref/heads/' + GITHUB_BRANCH);
    var commit = gh_('get', '/git/commits/' + ref.object.sha);
    ui.alert('GitHubに接続できました\n\n公開先：' + GITHUB_OWNER + '/' + GITHUB_REPO + '（' + GITHUB_BRANCH + '）' +
      '\n最後の更新：' + isoJst_(new Date(commit.committer.date)) +
      '\n\n※ 書き込みの権限は、最初の「GitHubに公開する」で確かめられます。');
  } catch (e) { ui.alert('GitHubに接続できません\n\n' + e.message); }
}

/** 全ファイルを1回のコミットで送る。中身が同じなら送らない */
function pushToGithub_(files) {
  var ref = gh_('get', '/git/ref/heads/' + GITHUB_BRANCH);
  var parent = ref.object.sha;
  var baseTree = gh_('get', '/git/commits/' + parent).tree.sha;

  // いま公開されているファイルと比べる（日時の行は比べない）
  var cur = {};
  try {
    var dirTree = gh_('get', '/git/trees/' + listing_sha_(parent));
    dirTree.tree.forEach(function (t) { cur[t.path] = t.sha; });
  } catch (e) { cur = null; }   // フォルダがまだ無いときなど。その場合は全部送る

  var changed = [];
  files.forEach(function (f) {
    var same = false;
    if (cur && cur[f.name]) {
      try {
        var blob = gh_('get', '/git/blobs/' + cur[f.name]);
        var old = Utilities.newBlob(Utilities.base64Decode(String(blob.content).replace(/\s/g, ''))).getDataAsString('UTF-8');
        same = stripTime_(old) === stripTime_(f.content);
      } catch (e) { same = false; }
    }
    if (!same) changed.push(f);
  });
  if (!changed.length) return { changed: false, changedFiles: [] };

  // 変更のあったシートがあれば、manifest.json も必ず送る
  var names = changed.map(function (f) { return f.name; });
  if (names.indexOf('manifest.json') < 0) changed.push(files[files.length - 1]);

  var tree = gh_('post', '/git/trees', {
    base_tree: baseTree,
    tree: changed.map(function (f) { return { path: GITHUB_DIR + '/' + f.name, mode: '100644', type: 'blob', content: f.content }; })
  });
  var commit = gh_('post', '/git/commits', {
    message: '問題データの更新（スプレッドシートから公開）' + isoJst_(new Date()),
    tree: tree.sha, parents: [parent]
  });
  gh_('patch', '/git/refs/heads/' + GITHUB_BRANCH, { sha: commit.sha });
  return { changed: true, changedFiles: changed.map(function (f) { return f.name; }) };
}

/** data フォルダの tree の sha を取る */
function listing_sha_(commitSha) {
  var root = gh_('get', '/git/trees/' + gh_('get', '/git/commits/' + commitSha).tree.sha);
  var parts = GITHUB_DIR.split('/'), node = root;
  for (var i = 0; i < parts.length; i++) {
    var hit = node.tree.filter(function (t) { return t.path === parts[i] && t.type === 'tree'; })[0];
    if (!hit) throw new Error('no dir');
    if (i === parts.length - 1) return hit.sha;
    node = gh_('get', '/git/trees/' + hit.sha);
  }
}

/** 比べるときは、書き出し日時の行を除く */
function stripTime_(text) {
  return String(text).replace(/"(generated_at|updated_at)":\s*"[^"]*"/g, '"$1":""');
}

function summary_(parts) {
  var total = 0;
  var lines = parts.map(function (p) { total += p.count; return p.label + '：' + p.count + '問'; });
  return lines.join('\n') + '\n合計：' + total + '問（公開○のみ）';
}

function outputFolder_() {
  if (OUTPUT_FOLDER_ID) return DriveApp.getFolderById(OUTPUT_FOLDER_ID);
  var file = DriveApp.getFileById(SpreadsheetApp.getActiveSpreadsheet().getId());
  var parents = file.getParents();
  var parent = parents.hasNext() ? parents.next() : DriveApp.getRootFolder();
  var it = parent.getFoldersByName(OUTPUT_FOLDER_NAME);
  return it.hasNext() ? it.next() : parent.createFolder(OUTPUT_FOLDER_NAME);
}

/** 書き出し先フォルダの中だけを探して上書き（ドライブ全体は探さない） */
function writeFile_(folder, name, content) {
  var it = folder.getFilesByName(name);
  if (it.hasNext()) { var f = it.next(); f.setContent(content); return f; }
  return folder.createFile(name, content, MimeType.PLAIN_TEXT);
}

function isoJst_(d) { return Utilities.formatDate(d, 'Asia/Tokyo', "yyyy-MM-dd'T'HH:mm:ss") + '+09:00'; }
