'use strict';
// Vazifa kampaniyalari: admin tanlagan sondagi obunachiga botdan xabar boradi
// (ko'k «O'qish» tugmasi). Tugma mini appni ochadi, u yerda vazifa ko'rsatiladi:
// «Ha» → vazifa + «Bajardim» / «Allaqachon bajarganman»; «Yo'q» → rad etiladi.
// «Bajardim» bosilgach mukofot admin tasdiqlagandan keyin balansga tushadi.
const { AppError, fmt, esc } = require('./logic');

function addTx(u, type, amount, note) {
  u.tx.unshift({ type, amount, note: note || '', at: Date.now() });
  if (u.tx.length > 40) u.tx.length = 40;
}

const BATCH = 28; // bir guruhdagi xabarlar
const BATCH_MS = 1000; // har guruh kamida shuncha davom etadi (~28 xabar/s, Telegram chegarasi ~30)
const KEEP = 100; // saqlanadigan kampaniyalar soni
const ACTIVE = ['sent', 'seen', 'accepted'];

function createCampaign({ db, tg, cfg, rt, logic }) {
  const d = () => db.data;
  const running = new Set();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function find(id) {
    return d().campaigns.find((c) => c.id === Number(id));
  }

  function expired(c, t) {
    return ACTIVE.includes(t.s) && Date.now() > c.deadline;
  }

  // Har bir kampaniya uchun statistika (bajardi / bajarmadi / bor / javob bermadi)
  function stats(c) {
    const s = { total: c.total, delivered: 0, blocked: 0, failed: 0, waiting: 0, declined: 0, accepted: 0, expired: 0, claimed: 0, approved: 0, skipped: 0 };
    for (const uid of Object.keys(c.targets)) {
      const t = c.targets[uid];
      if (t.s === 'blocked') s.blocked++;
      else if (t.s === 'failed') s.failed++;
      else if (t.s === 'queued') continue;
      else s.delivered++;
      if (t.s === 'declined') s.declined++;
      else if (t.s === 'skipped') s.skipped++;
      else if (t.s === 'claimed') s.claimed++;
      else if (t.s === 'approved') s.approved++;
      else if (t.s === 'accepted') s.accepted++;
      if (expired(c, t)) s.expired++;
      else if (ACTIVE.includes(t.s)) s.waiting++;
    }
    // «Bajardi» = tasdiqlanganlar + tasdiqlashni kutayotganlar
    s.done = s.claimed + s.approved;
    // «Bajarmadi» = rad etganlar + muddati o'tib ketganlar
    s.notDone = s.declined + s.expired;
    return s;
  }

  function view(c) {
    return {
      id: c.id,
      title: c.title,
      desc: c.desc,
      url: c.url || '',
      skipText: c.skipText,
      reward: c.reward,
      rewardLabel: fmt(c.reward),
      deadline: c.deadline,
      status: c.status,
      createdAt: c.createdAt,
      target: c.target,
      stats: stats(c),
    };
  }

  function list() {
    return d().campaigns.slice(0, 50).map(view);
  }

  // Yangi kampaniya: avval yuborilmagan foydalanuvchilarga (har kim bir marta)
  function start(adminId, body) {
    const title = String(body.title || '').trim().slice(0, 80);
    const desc = String(body.desc || '').trim().slice(0, 1000);
    const reward = Math.round(Number(body.reward));
    const hours = Number(body.hours);
    const want = body.count === 'all' ? 'all' : Math.round(Number(body.count));
    const url = String(body.url || '').trim();
    if (url && !/^https?:\/\/[^\s]+$/i.test(url)) throw new AppError('Havola https:// bilan boshlanishi kerak');
    const skipText = String(body.skipText || '').trim().slice(0, 64) || 'Men buni allaqachon bajarganman';
    if (!title) throw new AppError('Vazifa nomini kiriting');
    if (!desc) throw new AppError('Vazifa izohini kiriting');
    if (!Number.isFinite(reward) || reward < 1000 || reward > 10000000) throw new AppError('Narx 1 000 dan 10 000 000 so’mgacha bo’lishi kerak');
    if (!Number.isFinite(hours) || hours < 1 || hours > 720) throw new AppError('Muddat 1 dan 720 soatgacha bo’lishi kerak');
    if (want !== 'all' && ![10000, 20000, 30000, 40000].includes(want)) throw new AppError('Obunachilar sonini tanlang');
    if (!cfg.webappUrl) throw new AppError('WEBAPP_URL sozlanmagan — tugma ishlamaydi');

    const used = new Set();
    for (const c of d().campaigns) for (const uid of Object.keys(c.targets)) used.add(uid);
    const eligible = Object.keys(d().users).filter((uid) => !d().users[uid].blocked && !used.has(uid));
    if (!eligible.length) throw new AppError('Yuborish uchun yangi obunachi qolmagan');
    const pick = want === 'all' ? eligible : shuffle(eligible).slice(0, want);
    if (want !== 'all' && eligible.length < want) throw new AppError(`Yangi obunachi ${eligible.length} ta, ${want} ta yuborib bo’lmaydi`);

    const targets = {};
    for (const uid of pick) targets[uid] = { s: 'queued' };
    const c = {
      id: db.nextId('c'),
      by: adminId,
      title,
      desc,
      url,
      skipText,
      reward,
      deadline: Date.now() + hours * 3600 * 1000,
      target: want,
      status: 'sending', // sending → done | stopped
      total: pick.length,
      targets,
      createdAt: Date.now(),
      finishedAt: 0,
    };
    d().campaigns.unshift(c);
    if (d().campaigns.length > KEEP) d().campaigns.length = KEEP;
    db.save();
    run(c.id).catch((e) => console.error('[vazifa] xato:', e));
    return view(c);
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function messageText(c) {
    return (
      `🎯 <b>Sizga yangi vazifa bor!</b>\n\n` +
      `📌 ${esc(c.title)}\n` +
      `💰 Narxi: <b>${esc(fmt(c.reward))}</b>\n\n` +
      `Bajarasizmi? Tugmani bosib ko’ring.`
    );
  }

  function markup() {
    return { inline_keyboard: [[{ text: 'O’qish', web_app: { url: cfg.webappUrl }, style: 'primary' }]] };
  }

  async function sendOne(c, uid) {
    const params = { chat_id: uid, text: messageText(c), parse_mode: 'HTML', reply_markup: markup() };
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        try {
          await tg.call('sendMessage', params, 15000);
        } catch (e) {
          // Rangli tugmani qabul qilmasa, rangsiz tugma bilan qayta yuboramiz
          if (e.code !== 400) throw e;
          const plain = { inline_keyboard: [[{ text: 'O’qish', web_app: { url: cfg.webappUrl } }]] };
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

  // Yuborish fonda, guruhlab. Server qayta ishga tushsa, qolgan joyidan davom etadi.
  async function run(id) {
    const c = find(id);
    if (!c || c.status !== 'sending' || running.has(c.id)) return;
    running.add(c.id);
    try {
      const uids = Object.keys(c.targets).filter((uid) => c.targets[uid].s === 'queued');
      let lastSave = Date.now();
      for (let i = 0; i < uids.length && c.status === 'sending'; ) {
        const t0 = Date.now();
        const batch = uids.slice(i, i + BATCH);
        i += batch.length;
        const results = await Promise.all(batch.map((uid) => sendOne(c, uid)));
        results.forEach((r, k) => {
          const uid = batch[k];
          c.targets[uid].s = r;
          if (r === 'blocked' && d().users[uid]) d().users[uid].blocked = true;
          if (r === 'sent') c.delivered = (c.delivered || 0) + 1;
        });
        if (Date.now() - lastSave > 5000) {
          db.save();
          lastSave = Date.now();
        }
        const wait = BATCH_MS - (Date.now() - t0);
        if (wait > 0) await sleep(wait);
      }
      if (c.status === 'sending') c.status = 'done';
      c.finishedAt = Date.now();
      db.save();
      const s = stats(c);
      await tg.send(
        c.by,
        `🎯 <b>Vazifa #${c.id} yuborib bo’lindi</b>\n\n` +
          `👥 Jami: <b>${s.total}</b>\n✅ Yetib bordi: <b>${s.delivered}</b>\n🚫 Bloklagan: <b>${s.blocked}</b>\n⚠️ Xato: <b>${s.failed}</b>\n\n` +
          `Bajarganlarni admin paneldan tasdiqlang.`
      );
    } finally {
      running.delete(c.id);
    }
  }

  function resume() {
    for (const c of d().campaigns) if (c.status === 'sending') run(c.id).catch((e) => console.error('[vazifa] xato:', e));
  }

  function stop(id) {
    const c = find(id);
    if (!c) throw new AppError('Vazifa topilmadi');
    if (c.status !== 'sending') throw new AppError('Bu vazifa allaqachon yakunlangan');
    c.status = 'stopped';
    c.finishedAt = Date.now();
    db.save();
    return view(c);
  }

  // Foydalanuvchi uchun faol vazifa (muddati o'tmagan va hali yakunlanmagan)
  function activeFor(uid) {
    for (const c of d().campaigns) {
      const t = c.targets[uid];
      if (t && ACTIVE.includes(t.s) && Date.now() <= c.deadline) return { c, t };
    }
    return null;
  }

  function current(u) {
    const hit = activeFor(String(u.id));
    if (!hit) return { campaign: null };
    const { c, t } = hit;
    if (t.s === 'sent') {
      t.s = 'seen';
      db.save();
    }
    return {
      campaign: {
        id: c.id,
        title: c.title,
        desc: t.s === 'accepted' ? c.desc : '',
        url: t.s === 'accepted' ? c.url || '' : '',
        skipText: c.skipText,
        reward: c.reward,
        rewardLabel: fmt(c.reward),
        deadline: c.deadline,
        state: t.s,
      },
    };
  }

  // «yes» – Ha, «no» – Yo'q, «claim» – Bajardim, «skip» – Allaqachon bajarganman
  function respond(u, id, action) {
    const c = find(id);
    const t = c && c.targets[String(u.id)];
    if (!c || !t) throw new AppError('Bu vazifa sizga tegishli emas');
    if (!ACTIVE.includes(t.s)) throw new AppError('Bu vazifa allaqachon yakunlangan');
    if (Date.now() > c.deadline) throw new AppError('Vazifa muddati tugagan');
    if (action === 'yes') {
      t.s = 'accepted';
    } else if (action === 'no') {
      t.s = 'declined';
    } else if (action === 'skip') {
      t.s = 'skipped';
    } else if (action === 'claim') {
      if (t.s !== 'accepted') throw new AppError('Avval vazifani qabul qiling');
      t.s = 'claimed';
      t.at = Date.now();
    } else {
      throw new AppError('Noto’g’ri amal');
    }
    db.save();
    return { state: t.s, reward: c.reward, rewardLabel: fmt(c.reward) };
  }

  // Admin tasdiqlaydi: «Bajardim» deganlarga mukofot balansga qo'shiladi
  function approve(adminId, id) {
    const c = find(id);
    if (!c) throw new AppError('Vazifa topilmadi');
    let n = 0;
    for (const uid of Object.keys(c.targets)) {
      const t = c.targets[uid];
      if (t.s !== 'claimed') continue;
      const u = d().users[uid];
      if (!u) continue;
      u.balance += c.reward;
      addTx(u, 'task', c.reward, `Vazifa #${c.id}: ${c.title}`);
      t.s = 'approved';
      n++;
    }
    db.save();
    return { approved: n, sum: n * c.reward };
  }

  return { start, stop, list, current, respond, approve, resume };
}

module.exports = createCampaign;
