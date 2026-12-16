import { createHash } from 'node:crypto';
import { Account, Client, Query, TablesDB } from 'node-appwrite';

const snapshot = {
  totals: { projects: 24, likes: 186, saves: 47, follows: 32, turns: 1286, added: 82416, removed: 21903, activeDays: 168, contribution: 4820 },
  favorite: { name: '小行星电台', description: '把每个适合独处的夜晚，做成一个能收听的星球。', turns: 386, added: 26140, removed: 6841, connections: 27 },
  lateNight: { date: '2026-11-08', time: '02:47', project: '小行星电台', online: 128 },
  hours: [64, 51, 18, 10, 24, 56, 42, 68, 75, 102, 126, 214],
  peak: {
    date: '2026-09-19', events: 93,
    timeline: [
      { time: '10:24', label: '新建项目', detail: '把草图做成了「小行星电台」的第一版。' },
      { time: '15:38', label: '迭代功能', detail: '为电台加上第一份可分享的歌单。' },
      { time: '23:16', label: '发布上线', detail: '给朋友发出了第一条体验链接。' },
    ],
  },
  quotes: [
    { text: '这里再改一下。', times: 42, project: '小行星电台', session: '首屏再迭代', turn: 12, date: '2026-09-19' },
    { text: '能不能更有那味儿？', times: 23, project: '像素天气', session: '雨天配色', turn: 8, date: '2026-07-13' },
    { text: '再试一版', times: 18, project: '像素天气', session: '天气图标草图', turn: 4, date: '2026-07-10' },
    { text: '算了，上线再说。', times: 11, project: '夜航地图', session: '发布前检查', turn: 17, date: '2026-05-26' },
    { text: '做成像素风', times: 9, project: '小行星电台', session: '电台播放器', turn: 6, date: '2026-09-21' },
    { text: '先跑起来', times: 7, project: '夜航地图', session: '初始化地图', turn: 3, date: '2026-05-12' },
  ],
};

const tableId = 'annual_report_engagement';
const rowId = (kind, ...parts) => `${kind}_${createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 32)}`;
const localDay = (now) => new Date(now + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);

function weaveFoxId(value) {
  const id = typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : value;
  return typeof id === 'string' && /^[A-Za-z0-9._-]{1,128}$/.test(id) ? id : undefined;
}

function agentbaseStore(req) {
  const client = () => new Client()
    .setEndpoint(process.env.APPWRITE_ENDPOINT)
    .setProject(process.env.APPWRITE_PROJECT_ID);
  const table = { databaseId: process.env.APPWRITE_DATABASE_ID, tableId };
  const db = new TablesDB(client().setKey(req.headers['x-appwrite-key']));

  return {
    account: () => new Account(client().setJWT(req.headers['x-appwrite-user-jwt'])).get(),
    read: async id => {
      try { return await db.getRow({ ...table, rowId: id }); }
      catch (error) { if (error.code !== 404) throw error; return null; }
    },
    create: async (id, data) => {
      try { return await db.createRow({ ...table, rowId: id, data, permissions: [] }); }
      catch (error) { if (error.code !== 409) throw error; return null; }
    },
    legacyRecipient: async id => (await db.listRows({ ...table, queries: [Query.equal('weavefox_id', [id]), Query.limit(1)], total: false })).rows[0]?.$id,
    likes: async recipients => (await db.listRows({ ...table, queries: [Query.equal('recipient', recipients), Query.limit(1)], total: true })).total,
  };
}

async function countLikes(store, recipient) {
  // Old votes point to the invite row; new votes use a stable key derived from the public ID.
  const legacy = await store.legacyRecipient(recipient);
  return store.likes([rowId('p', recipient), ...(legacy ? [legacy] : [])]);
}

export function makeReportHandler(storeFor = agentbaseStore, now = Date.now) {
  return async ({ req, res, error: logError }) => {
    const userId = req.headers?.['x-appwrite-user-id'];
    const hasSession = Boolean(userId && req.headers?.['x-appwrite-user-jwt']);
    const publicStar = req.path === '/star' && req.method === 'GET';
    if (!publicStar && !hasSession) return res.text('Unauthorized', 401);
    if (!publicStar && req.path !== '/') return res.text('Not found', 404);
    if (req.method !== 'GET' && req.method !== 'POST') return res.text('Method not allowed', 405);

    try {
      const store = storeFor(req);
      const account = hasSession ? await store.account(userId) : null;
      if (hasSession && account?.$id !== userId) return res.text('Unauthorized', 401);
      const voteId = account && rowId('v', userId, localDay(now()));
      const ownRecipient = weaveFoxId(account?.prefs?.userId);
      if (publicStar || req.method === 'POST') {
        let body;
        try { body = publicStar ? req.query : req.bodyJson; } catch { return res.text('Invalid recipient', 400); }
        const recipient = weaveFoxId(body?.recipient);
        if (!recipient) return res.text('Invalid recipient', 400);
        if (publicStar) {
          const [campaignLikes, todayVote] = await Promise.all([countLikes(store, recipient), voteId ? store.read(voteId) : null]);
          return res.json({ recipient, campaignLikes, votedToday: Boolean(todayVote), isOwn: ownRecipient === recipient });
        }

        // The authenticated account, not the target or editable prefs, owns the daily vote.
        const voted = await store.create(voteId, { recipient: rowId('p', recipient) });
        return voted ? res.json({ liked: true }) : res.text('Already voted today', 409);
      }

      const [campaignLikes, todayVote] = await Promise.all([ownRecipient ? countLikes(store, ownRecipient) : 0, store.read(voteId)]);

      return res.json({
        mock: true,
        report: { profile: { id: userId, title: '凌晨灵感捕手' }, ...snapshot },
        openedCount: 12846,
        campaignLikes,
        votedToday: Boolean(todayVote),
      });
    } catch (error) {
      if (error?.code === 401) return res.text('Unauthorized', 401);
      logError?.(`Annual report engagement request failed (${error?.code ?? 'unknown'}).`);
      return res.text('Unable to load annual report engagement', 500);
    }
  };
}

export default makeReportHandler();
