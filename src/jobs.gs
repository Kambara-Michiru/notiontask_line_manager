/**
 * jobs.gs — 定時ジョブ（トリガーから呼ばれる）
 *
 * pushはここからだけ送る（無料枠対策。1日2回 ≒ 月60通）。
 * 1回のpushに複数のメッセージ（テキスト+カード）を入れても、消費は1通分。
 *
 * 朝夜とも inbox 整理を組み込んである（「整理」と送らなくても習慣になるように）。
 * - 朝: next 一覧のあとに、inbox のカードを少しだけ（DAILY_INBOX件）出す
 * - 夜: next を全部さばき終わったら、続けて inbox のカードを出す
 *       （next が空なら最初から inbox のカード）
 */

/** F-1: 朝8時 — 今日やることを通知 + inbox を少しだけ振り分け */
function pushMorning() {
  var tasks = fetchTodayTasks();
  var inbox = startInboxSession_(DAILY_INBOX);

  var text;
  if (tasks.length === 0) {
    text = 'おはよう。今日の next は空っぽ。';
  } else {
    saveLastList_(tasks);
    text = 'おはよう。今日やるやつ:\n\n' + buildListText_(tasks, true) + '\n\nまずどれから？';
  }

  if (!inbox) {
    linePush([textMessage_(text)]);
    return;
  }
  linePush([
    textMessage_(text + '\n\n' + inboxIntro_(inbox, '朝の inbox 整理')),
    inbox.card,
  ]);
}

/**
 * F-2: 夜21時 — 終わった？と確認
 *
 * 概要テキスト + 最初の1枚のカードの2通で送る。
 * カードを操作すると、確認と次のカードが返ってくる逐次処理型。
 * next を全部さばくと、続けて inbox のカードが出る（handlers.gs の replyAction_）。
 */
function pushEvening() {
  var tasks = fetchTodayTasks();

  if (tasks.length === 0) {
    var inbox = startInboxSession_(DAILY_INBOX);
    if (!inbox) {
      linePush([textMessage_('next は空っぽ。inbox もすっきり。今日はおつかれさま。')]);
      return;
    }
    linePush([
      textMessage_('next は空っぽ。今日はおつかれさま。\n\n' + inboxIntro_(inbox, '寝る前に inbox 整理')),
      inbox.card,
    ]);
    return;
  }

  saveLastList_(tasks, SP_KEY_LAST_LIST, { chainInbox: true });

  linePush([
    textMessage_('これ、終わった？ 1件ずつ聞くね。\n\n' + buildListText_(tasks, false) +
      '\n\nカードのボタンで返すか、番号でも操作できるよ（「1 3 5」でまとめて完了、「2 来週」で延期）。' +
      inboxNote_()),
    taskCardMessage_(tasks[0], 0, tasks.length),
  ]);
}

/**
 * inbox を古い順に limit 件取得して整理の進行状態（INBOX_LIST）を作り、最初のカードを返す。
 * inbox が空、または取得に失敗したら null（失敗しても呼び出し元の通知は送りたいので投げない）。
 * @return {?{card: Object, shown: number, count: number, more: boolean}}
 */
function startInboxSession_(limit) {
  try {
    var inbox = fetchInboxTasks(limit);
    if (!inbox.tasks.length) return null;
    saveLastList_(inbox.tasks, SP_KEY_INBOX_LIST);
    return {
      card: inboxCardMessage_(inbox.tasks[0], 0, inbox.tasks.length),
      shown: inbox.tasks.length,
      count: inbox.count,
      more: inbox.more,
    };
  } catch (err) {
    console.error('inboxの取得に失敗: ' + (err && err.message ? err.message : err));
    return null;
  }
}

/** inboxカードの前に置く一文 */
function inboxIntro_(s, label) {
  return '📥 ' + label + '（' + s.shown + ' 件だけ。inbox には全部で ' +
    inboxCountText_(s) + '件）\n▶ next / 💤 someday / 🗑 trash で振り分けて。';
}

/**
 * 夜の通知に添える inbox 件数の一文。0件なら空文字。
 * 取得に失敗しても本体の通知は送りたいので、例外はログだけにして空文字を返す。
 */
function inboxNote_() {
  try {
    var inbox = fetchInboxTasks(0);
    if (!inbox.count) return '';
    return '\n\n📥 inbox に ' + inboxCountText_(inbox) + '件。next が終わったら ' +
      Math.min(DAILY_INBOX, inbox.count) + ' 件だけ振り分けよう。';
  } catch (err) {
    console.error('inbox件数の取得に失敗: ' + (err && err.message ? err.message : err));
    return '';
  }
}
