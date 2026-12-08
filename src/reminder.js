'use strict';
// Balans eslatmasi: admin belgilagan vaqtlarda (Toshkent vaqti) har bir obunachiga
// «Balansingizda N so'm bor, iltimos yechib oling» xabari «Yechib olish» tugmasi bilan boradi.
// Balansi 0 bo'lganlarga admin belgilagan bonus avtomatik beriladi (bir marta) va xabarda
// shunchaki yangi balans aytiladi — bonus berilgani aytilmaydi.
const { AppError, fmt, esc } = require('./logic');

const TZ_OFFSET_MS = 5 * 3600 * 1000;
const PRESETS = {
  3: ['10:00', '15:00', '20:00'],
  5: ['09:00', '12:00', '15:00', '18:00', '21:00'],
};
const MAX_TIMES = 8;
// Yuborish tezligi: ~20 xabar/soniya, ketma-ket (Telegram chegarasi ~30/soniya).
// 200 000 obunachi ≈ 2 soat 45 daqiqa. 429 (juda tez) javobi kelsa, Telegram aytgan vaqtcha kutiladi.
const SEND_GAP_MS = Math.max(50, Number(process.env.REMIND_GAP_MS) || 50);
const LATE_MIN = 60; // vaqtdan 1 soatdan ko'p kechiksa (masalan deploy paytida) — yuborilmaydi

const DEFAULTS = {
  remindOn: false,
  remindTimes: PRESETS[3].slice(),
  remindBonus: 10000,
  remindLast: '', // "2026-11-22 15:00" — oxirgi bajarilgan vaqt
  remindStat: null, // oxirgi yuborish natijasi
  remindDaily: null, // { day, slots: { '10:00': { total, sent, blocked, failed, bonusUsers, bonusSum, startedAt, doneAt } } }
};

function addTx(u, type, amount, note) {
  if (!Array.isArray(u.tx)) u.tx = [];
  u.tx.unshift({ type, amount, note: note || '', at: Date.now() });
  if (u.tx.length > 40) u.tx.length = 40;
}

function localNow() {
  const dt = new Date(Date.now() + TZ_OFFSET_MS);
  return { day: dt.toISOString().slice(0, 10), hm: dt.toISOString().slice(11, 16), min: dt.getUTCHours() * 60 + dt.getUTCMinutes() };
}

function normTimes(list) {
  if (!Array.isArray(list)) throw new AppError('Vaqtlar ro’yxati noto’g’ri');
  const out = new Set();
  for (let x of list) {
    x = String(x || '').trim();
    if (!x) continue;
    if (/^\d:\d\d$/.test(x)) x = '0' + x;
    const m = /^(\d\d):(\d\d)$/.exec(x);
    if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) throw new AppError(`Vaqt noto’g’ri: ${x}. Masalan: 09:00`);
    out.add(x);
  }
  const arr = [...out].sort();
  if (arr.length > MAX_TIMES) throw new AppError(`Kuniga ko’pi bilan ${MAX_TIMES} ta vaqt belgilash mumkin`);
  return arr;
}

// Statistika: balans bo'yicha guruhlar
const BUCKETS = [
  { key: 'zero', label: 'Balansi 0', min: -Infinity, max: 0 },
  { key: 'lt100k', label: '100 minggacha', min: 1, max: 99999 },
  { key: '100k', label: '100 ming – 500 ming', min: 100000, max: 499999 },
  { key: '500k', label: '500 ming – 1 mln', min: 500000, max: 999999 },
  { key: '1m', label: '1 mln – 2 mln', min: 1000000, max: 1999999 },
  { key: '2m', label: '2 mln va undan ko’p', min: 2000000, max: Infinity },
];

function balanceBuckets(users) {
  const out = BUCKETS.map((b) => ({ key: b.key, label: b.label, n: 0 }));
  for (const u of users) {
    const v = Number(u.balance) || 0;
    const i = BUCKETS.findIndex((b) => v >= b.min && v <= b.max);
    out[i >= 0 ? i : 0].n += 1;
  }
  return out;
}

function createReminder({ db, tg, cfg }) {
  const d = () => db.data;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let running = false;
  let timer = null;

  function settings() {
    const s = d().settings;
    for (const k of Object.keys(DEFAULTS)) {
      if (s[k] === undefined) s[k] = JSON.parse(JSON.stringify(DEFAULTS[k]));
    }
    return s;
  }

  // Bugungi statistika: har kuni 0 dan boshlanadi
  function daily() {
    const s = settings();
    const day = localNow().day;
    if (!s.remindDaily || s.remindDaily.day !== day) s.remindDaily = { day, slots: {} };
    return s.remindDaily;
  }

  function messageText(balance) {
    return (
      `💰 <b>Balansingizda ${esc(fmt(balance))} bor!</b>\n\n` +
      `Iltimos, pulingizni yechib oling. Buning uchun pastdagi tugmani bosing 👇`
    );
  }

  function markup() {
    const url = cfg.webappUrl + '/?tab=account';
    return { inline_keyboard: [[{ text: '💳 Yechib olish', web_app: { url }, style: 'success' }]] };
  }

  async function sendOne(uid, text) {
    const params = { chat_id: uid, text, parse_mode: 'HTML', reply_markup: markup() };
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        try {
          await tg.call('sendMessage', params, 15000);
        } catch (e) {
          if (e.code !== 400 || /chat not found/i.test(e.message)) throw e;
          // Rangli tugmani qabul qilmasa — rangsiz tugma bilan
          const plain = { inline_keyboard: [[{ text: '💳 Yechib olish', web_app: { url: cfg.webappUrl + '/?tab=account' } }]] };
          await tg.call('sendMessage', Object.assign({}, params, { reply_markup: plain }), 15000);
        }
        return 'sent';
      } catch (e) {
        if (e.code === 429) {
          await sleep(((e.retryAfter || 3) + 1) * 1000);
          continue;
        }
        if (e.code === 403 || /blocked|deactivated|chat not found/i.test(e.message)) return 'blocked';
        if (e.name === 'AbortError' && attempt < 2) continue;
        return 'failed';
      }
    }
    return 'failed';
  }

  // Bitta foydalanuvchi uchun: qancha balans aytiladi va bonus beriladimi
  function plan(u, bonus) {
    const bal = Number(u.balance) || 0;
    if (bal > 0) return { balance: bal, bonus: 0 };
    if (bonus > 0 && !u.remindBonusGiven) return { balance: bal + bonus, bonus };
    return null; // balansi 0 va bonus allaqachon berilgan — yubormaymiz
  }

  async function runAll(slot) {
    if (running) return null;
    if (!cfg.webappUrl) {
      console.warn('[eslatma] WEBAPP_URL sozlanmagan — yuborilmadi');
      return null;
    }
    running = true;
    const s = settings();
    const bonus = Math.max(0, Math.round(Number(s.remindBonus) || 0));
    const uids = Object.keys(d().users).filter((uid) => !d().users[uid].blocked);
    const stat = { at: Date.now(), slot: slot || '', total: uids.length, sent: 0, blocked: 0, failed: 0, bonusUsers: 0, bonusSum: 0, skipped: 0, startedAt: Date.now(), doneAt: 0 };
    // Vaqt bo'yicha bugungi statistikaga yoziladi (yuborish davomida ham yangilanib turadi)
    if (slot) daily().slots[slot] = stat;
    try {
      let lastSave = Date.now();
      for (const uid of uids) {
        const u = d().users[uid];
        const p = u && !u.blocked && plan(u, bonus);
        if (!p) {
          stat.skipped++;
          continue;
        }
        const t0 = Date.now();
        const r = await sendOne(uid, messageText(p.balance));
        if (r === 'sent') {
          stat.sent++;
          // Bonus faqat xabar yetib borganda beriladi
          if (p.bonus && !u.remindBonusGiven && (Number(u.balance) || 0) <= 0) {
            u.balance = (Number(u.balance) || 0) + p.bonus;
            u.remindBonusGiven = Date.now();
            addTx(u, 'bonus', p.bonus, '');
            stat.bonusUsers++;
            stat.bonusSum += p.bonus;
          }
        } else if (r === 'blocked') {
          stat.blocked++;
          u.blocked = true;
        } else stat.failed++;
        if (Date.now() - lastSave > 5000) {
          db.save();
          lastSave = Date.now();
        }
        const wait = SEND_GAP_MS - (Date.now() - t0);
        if (wait > 0) await sleep(wait);
      }
      stat.doneAt = Date.now();
      s.remindStat = stat;
      db.save();
      console.log(`[eslatma] ${stat.sent} ta yuborildi, ${stat.blocked} bloklagan, bonus: ${stat.bonusUsers} ta (${stat.bonusSum} so'm)`);
      return stat;
    } finally {
      running = false;
    }
  }

  async function tick() {
    try {
      const s = settings();
      if (!s.remindOn || running) return;
      const times = Array.isArray(s.remindTimes) ? s.remindTimes : [];
      const now = localNow();
      const past = times.filter((t) => t <= now.hm).sort();
      if (!past.length) return;
      const slot = past[past.length - 1];
      const mark = `${now.day} ${slot}`;
      if ((s.remindLast || '') >= mark) return;
      s.remindLast = mark; // avval belgilanadi — server qayta ishga tushsa takrorlanmaydi
      db.save();
      const late = now.min - (Number(slot.slice(0, 2)) * 60 + Number(slot.slice(3)));
      if (late > LATE_MIN) {
        daily().slots[slot] = { skippedLate: true, total: 0, sent: 0, blocked: 0, failed: 0, bonusUsers: 0, bonusSum: 0, startedAt: 0, doneAt: 0 };
        db.save();
        return;
      }
      await runAll(slot);
    } catch (e) {
      console.error('[eslatma] xato:', e);
    }
  }

  function start() {
    settings();
    if (!timer) timer = setInterval(tick, 30000);
    setTimeout(tick, 5000);
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  function save(b) {
    const s = settings();
    const times = normTimes(b.times);
    const bonus = Math.round(Number(b.bonus));
    if (!Number.isFinite(bonus) || bonus < 0 || bonus > 10000000) throw new AppError('Bonus: 0 dan 10 000 000 so’mgacha son kiriting');
    const on = !!b.on;
    if (on && !times.length) throw new AppError('Kamida bitta vaqt kiriting yoki eslatmani o’chiring');
    if (on && !s.remindOn) {
      // Yoqilgan zahoti o'tib ketgan vaqt uchun darhol yubormaslik
      const now = localNow();
      const past = times.filter((t) => t <= now.hm);
      if (past.length) s.remindLast = `${now.day} ${past[past.length - 1]}`;
    }
    s.remindOn = on;
    s.remindTimes = times;
    s.remindBonus = bonus;
    db.save();
  }

  // Sinov: xabar faqat adminning o'ziga boradi, bonus berilmaydi
  async function test(adminId) {
    const s = settings();
    if (!cfg.webappUrl) throw new AppError('WEBAPP_URL sozlanmagan — tugma ishlamaydi');
    const u = d().users[String(adminId)] || { balance: 0 };
    const bal = Number(u.balance) || 0;
    const bonus = Math.max(0, Math.round(Number(s.remindBonus) || 0));
    const shown = bal > 0 ? bal : bal + bonus;
    const note = bal > 0
      ? `\n\n<i>🧪 Sinov xabari. Obunachiga o’z balansi yoziladi.</i>`
      : `\n\n<i>🧪 Sinov xabari. Balansingiz 0, shuning uchun obunachiga bonus (${esc(fmt(bonus))}) qo’shilgan balans ko’rsatiladi. Sinovda bonus berilmadi.</i>`;
    const r = await sendOne(adminId, messageText(shown) + note);
    if (r !== 'sent') throw new AppError('Sinov xabari yuborilmadi. Botga /start bosganingizni tekshiring');
    return { balance: shown };
  }

  function view() {
    const s = settings();
    const today = daily();
    const now = localNow();
    const times = Array.from(new Set([...(s.remindTimes || []), ...Object.keys(today.slots)])).sort();
    const slots = times.map((t) => {
      const st = today.slots[t];
      let state = 'wait';
      if (st && st.skippedLate) state = 'late';
      else if (st && st.doneAt) state = 'done';
      else if (st) state = 'sending';
      else if (t <= now.hm) state = 'missed';
      return Object.assign({ time: t, state, planned: (s.remindTimes || []).includes(t) }, st || {});
    });
    return { on: !!s.remindOn, times: s.remindTimes || [], bonus: s.remindBonus, last: s.remindStat || null, presets: PRESETS, running,
      today: { day: today.day, slots }, perSec: Math.round(1000 / SEND_GAP_MS),
      audience: Object.keys(d().users).filter((uid) => !d().users[uid].blocked).length };
  }

  return { start, stop, save, test, view, runAll, tick };
}

module.exports = createReminder;
module.exports.balanceBuckets = balanceBuckets;
module.exports.normTimes = normTimes;
module.exports.PRESETS = PRESETS;
