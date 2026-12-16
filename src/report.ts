import { z } from 'zod';

export const cutoff = '2026-12-25';
const number = new Intl.NumberFormat('zh-CN');
export const format = (value: number) => number.format(value);

const count = z.number().int().nonnegative();
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const date = z.iso.date();
const name = z.string().trim().min(1);
const weaveFoxId = z.string().regex(/^[A-Za-z0-9._-]{1,128}$/);
export const voteTargetSchema = z.object({ recipient: weaveFoxId });
export type VoteTarget = z.infer<typeof voteTargetSchema>;
export const starSchema = z.object({ recipient: weaveFoxId, campaignLikes: z.number().int().nonnegative(), votedToday: z.boolean(), isOwn: z.boolean() });
export type Star = z.infer<typeof starSchema>;

export function normalizeWeaveFoxId(value: unknown) {
  const parsed = weaveFoxId.safeParse(typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : value);
  return parsed.success ? parsed.data : undefined;
}

const reportSchema = z.object({
  profile: z.object({ id: name, title: name }),
  totals: z.object({ projects: count, likes: count, saves: count, follows: count, turns: count, added: count, removed: count, activeDays: count, contribution: count }),
  favorite: z.object({ name, description: z.string(), turns: count, added: count, removed: count, connections: count }).nullable(),
  lateNight: z.object({ date, time, project: name, online: count }).nullable(),
  hours: z.array(count).length(12),
  peak: z.object({ date, events: count, timeline: z.array(z.object({ time, label: name, detail: z.string() })).max(3) }).nullable(),
  quotes: z.array(z.object({ text: name, times: count, project: name, session: name, turn: count, date })).max(6),
});

export const payloadSchema = z.object({
  report: reportSchema.nullable(),
  mock: z.boolean().optional(),
  openedCount: count.optional(),
});

export type AnnualReport = z.infer<typeof reportSchema>;
export type ReportPayload = z.infer<typeof payloadSchema>;

export const chapters = [
  { slug: 'overview', label: '创作总览', question: '这一年，你写下了多少灵感？', tone: 'lilac' },
  { slug: 'project', label: '年度代表作', question: '哪个项目让你反复打开？', tone: 'peach' },
  { slug: 'night', label: '深夜现场', question: '凌晨还在创作的，都有谁？', tone: 'mint' },
  { slug: 'hours', label: '灵感时差', question: '你的灵感几点上班？', tone: 'yellow' },
  { slug: 'day', label: '年度高光', question: '哪天最像开了倍速？', tone: 'pink' },
  { slug: 'quotes', label: '年度关键词', question: '你最常对 AI 说什么？', tone: 'blue' },
  { slug: 'star', label: '点赞抽奖', question: '你的抽奖权重', tone: 'yellow' },
] as const;

export type ChapterRoute = typeof chapters[number]['slug'];
export const chapterHref = (chapter: ChapterRoute) => `#${chapter}`;
export const starHref = (recipient: string) => `#star/${encodeURIComponent(recipient)}`;

export function getRoute(hash = location.hash) {
  return hash.startsWith('#star/') ? 'star' : chapters.find(({ slug }) => chapterHref(slug) === hash)?.slug ?? 'home';
}

export function readStarRecipient(hash: string) {
  const [prefix, recipient, , extra] = hash.split('/');
  if ((prefix !== '#star' && prefix !== '#like') || !recipient || extra !== undefined) return;
  try {
    return normalizeWeaveFoxId(decodeURIComponent(recipient));
  } catch {
    return;
  }
}
