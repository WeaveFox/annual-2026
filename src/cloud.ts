import { Account, AppwriteException, Client, ExecutionMethod, Functions } from 'appwrite';
import type { Models } from 'appwrite';
import { chapters, normalizeWeaveFoxId, payloadSchema, starSchema, voteTargetSchema } from './report';
import type { AnnualReport, ChapterRoute, ReportPayload, Star, VoteTarget } from './report';

// Public Pages and Agentbase identifiers; management credentials stay server-side.
const endpoint = 'https://appbuild.oceanbase.com/v1';
const projectId = '6b224b4d000fa62314da';
const functionId = '6b224b525cdce1fc1697';
const publicId = 'annual';
const pendingKey = 'weavefox-2026:oauth';
const authorizeEndpoint = 'https://www.weavefox.cn/api/oauth/authorize';

export type ReportState = { status: 'idle' | 'loading' | 'sign-in' | 'empty' }
  | { status: 'ready'; data: ReportPayload & { report: AnnualReport; recipient?: string } }
  | { status: 'error'; message: string; retry: 'login' | 'report' | null };

type LoginTarget = ChapterRoute | VoteTarget;
export type OAuthCallback = { userId: string; secret: string; target: LoginTarget }
  | { failed: true; target?: LoginTarget };

function isLoginTarget(value: unknown): value is LoginTarget {
  return chapters.some(chapter => chapter.slug === value) || voteTargetSchema.safeParse(value).success;
}

export function takeOAuthCallback(): OAuthCallback | null {
  const url = new URL(location.href);
  const params = url.searchParams;
  if (!['state', 'userId', 'secret', 'error', 'error_description'].some(key => params.has(key))) return null;

  const userId = params.get('userId');
  const secret = params.get('secret');
  const state = params.get('state');
  const uniqueState = params.getAll('state').length === 1;
  const providerError = params.has('error') || params.has('error_description');
  const credentials = ['userId', 'secret', 'state'];
  const unique = credentials.every(key => params.getAll(key).length === 1);
  for (const key of [...credentials, 'error', 'error_description', 'publicId']) params.delete(key);
  history.replaceState(history.state, '', url);

  try {
    const saved: { state?: unknown; target?: unknown; expires?: unknown } | null = JSON.parse(sessionStorage.getItem(pendingKey) ?? 'null');
    sessionStorage.removeItem(pendingKey);
    const target = saved?.target === 'ranking' ? 'star' : saved?.target;
    if (uniqueState && state && state === saved?.state &&
        typeof saved.expires === 'number' && Date.now() < saved.expires && isLoginTarget(target)) {
      return !providerError && unique && userId && secret ? { userId, secret, target } : { failed: true, target };
    }
  } catch {
    // Authorization cannot be validated when session storage is unavailable.
  }
  return { failed: true };
}

function login(target: LoginTarget) {
  const redirect = new URL(location.pathname, location.origin);
  if (redirect.hostname === 'localhost') redirect.searchParams.set('publicId', publicId);
  const state = crypto.randomUUID();
  sessionStorage.setItem(pendingKey, JSON.stringify({ state, target, expires: Date.now() + 15 * 60_000 }));
  const url = new URL(authorizeEndpoint);
  url.search = new URLSearchParams({ client_id: 'weavefox-appwrite-app', redirect_uri: redirect.href, state }).toString();
  location.assign(url.href);
}

type SessionOptions = { callback?: OAuthCallback; loginTarget?: LoginTarget };
type OAuthPreferences = { userId?: unknown };
type Session = { status: 'connected'; client: Client; user: Models.User<OAuthPreferences> }
  | { status: 'loading' | 'sign-in' }
  | { status: 'error'; message: string; retry: 'login' | null };

async function connect({ callback, loginTarget }: SessionOptions): Promise<Session> {
  if (callback && 'failed' in callback) return { status: 'error', message: '授权未完成或已过期，请重新登录。', retry: 'login' };
  if (location.hostname === '127.0.0.1' || location.hostname === '[::1]') {
    return { status: 'error', message: '本地授权请通过 localhost 打开年度报告。', retry: null };
  }

  try {
    const client = new Client().setEndpoint(endpoint).setProject(projectId);
    const account = new Account(client);
    if (callback) await account.createSession({ userId: callback.userId, secret: callback.secret });

    const user = await account.get<OAuthPreferences>();
    if (callback && user.$id !== callback.userId) {
      return { status: 'error', message: '登录账号和授权账号不一致，请重新登录。', retry: 'login' } as const;
    }
    return { status: 'connected', client, user } as const;
  } catch (error) {
    if (!callback && error instanceof AppwriteException && error.code === 401) {
      if (loginTarget) {
        try { login(loginTarget); return { status: 'loading' } as const; }
        catch { return { status: 'error', message: '浏览器无法发起授权，请重试。', retry: 'login' } as const; }
      }
      return { status: 'sign-in' } as const;
    }
    return { status: 'error', message: '登录未能完成，请重新登录。', retry: 'login' } as const;
  }
}

export async function loadPersonalReport(options: SessionOptions = {}): Promise<ReportState> {
  const session = await connect(options);
  if (session.status !== 'connected') return session;
  try {
    const execution = await new Functions(session.client).createExecution({ functionId, async: false, xpath: '/', method: ExecutionMethod.GET });
    if (execution.responseStatusCode === 401) return { status: 'sign-in' };
    if (execution.responseStatusCode === 403) return { status: 'error', message: '当前账号没有读取报告的权限。', retry: null };
    if (execution.status !== 'completed' || execution.responseStatusCode !== 200) {
      return { status: 'error', message: '报告加载失败，请稍后重试。', retry: 'report' };
    }

    const payload = payloadSchema.parse(JSON.parse(execution.responseBody));
    if (payload.report && payload.report.profile.id !== session.user.$id) {
      return { status: 'error', message: '报告与当前登录账号不匹配。', retry: null };
    }
    const recipient = normalizeWeaveFoxId(session.user.prefs?.userId);
    return payload.report ? { status: 'ready', data: { ...payload, report: payload.report, recipient } } : { status: 'empty' };
  } catch (error) {
    if (error instanceof AppwriteException) {
      if (error.code === 401) return { status: 'sign-in' };
      if (error.code === 403) return { status: 'error', message: '当前账号没有读取报告的权限。', retry: null };
    }
    return { status: 'error', message: '报告暂时无法读取，请稍后重试。', retry: 'report' };
  }
}

export type VoteStatus = 'idle' | 'loading' | 'liked' | 'duplicate' | 'auth-error' | 'error';

export async function readStar(recipient: string): Promise<Star | null> {
  try {
    const client = new Client().setEndpoint(endpoint).setProject(projectId);
    const query = new URLSearchParams({ recipient });
    const result = await new Functions(client).createExecution({ functionId, async: false, xpath: `/star?${query}`, method: ExecutionMethod.GET });
    if (result.status === 'completed' && result.responseStatusCode === 200) {
      const star = starSchema.parse(JSON.parse(result.responseBody));
      if (star.recipient === recipient) return star;
    }
  } catch {
    // Guests can still retry loading the public star without starting OAuth.
  }
  return null;
}

export async function submitLike(recipient: string, callback?: OAuthCallback): Promise<VoteStatus> {
  const session = await connect({ callback, loginTarget: { recipient } });
  if (session.status !== 'connected') return session.status === 'loading' ? 'loading' : callback ? 'auth-error' : 'error';
  try {
    const result = await new Functions(session.client).createExecution({
      functionId, async: false, xpath: '/', method: ExecutionMethod.POST,
      body: JSON.stringify({ recipient }), headers: { 'content-type': 'application/json' },
    });
    if (result.status !== 'completed') return 'error';
    if (result.responseStatusCode === 200) return 'liked';
    if (result.responseStatusCode === 409) return 'duplicate';
  } catch {
    // The server deduplicates retried votes.
  }
  return 'error';
}
