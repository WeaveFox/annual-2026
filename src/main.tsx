import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowRight, ChevronLeft, ChevronRight, Heart, Share2 } from 'lucide-react';
import foxTerminal from './assets/fox-terminal.png';
import weaveFoxLogo from './assets/weavefox-logo.svg';
import { Pixel, PixelText } from './pixels';
import { ReportChapter } from './chapters';
import { ShareDialog } from './share';
import { loadPersonalReport, readStar, submitLike, takeOAuthCallback } from './cloud';
import type { OAuthCallback, ReportState, VoteStatus } from './cloud';
import { chapterHref, chapters, cutoff, format, getRoute, readStarRecipient, starHref } from './report';
import type { ChapterRoute, Star } from './report';
import './style.css';

const oauthCallback = takeOAuthCallback();
const callbackTarget = oauthCallback?.target;
const callbackRecipient = typeof callbackTarget === 'object' ? callbackTarget.recipient : undefined;
if (callbackRecipient) history.replaceState(history.state, '', starHref(callbackRecipient));

const drawDate = '2027 年春节前最后一个工作日开奖';

function currentHash() {
  const hash = location.hash;
  const recipient = readStarRecipient(hash);
  const canonical = recipient ? starHref(recipient) : hash === '#ranking' || hash === '#rank' ? chapterHref('star') : hash;
  if (hash !== canonical) history.replaceState(history.state, '', canonical);
  return canonical;
}

function Brand() {
  return <a href="#" className="brand" aria-label="WeaveFox 年度报告首页"><img src={weaveFoxLogo} width="32" height="32" alt="" /><PixelText text="WeaveFox" /></a>;
}

function Cover({ count, loading, onStart, children }: { count?: number; loading: boolean; onStart: () => void; children?: React.ReactNode }) {
  return <section className="cover" aria-labelledby="home-title">
    <div className="eyebrow cover-eyebrow">2026 YEAR IN REVIEW</div>
    <h1 id="home-title"><PixelText text="WeaveFox" /> 年度创作报告</h1>
    <p className="cover-line">这一年，你把多少灵感变成了作品？</p>
    <img className="hero-art" src={foxTerminal} width="242" height="153" alt="" />
    <div className="hero-actions"><button type="button" className="button button-lime" disabled={loading} onClick={onStart}>{loading ? '正在读取报告…' : '开启我的报告'} <ArrowRight size={19} /></button></div>
    {count !== undefined && <p className="opened">已有 <strong>{format(count)}</strong> 位创作者开启报告</p>}
    {children}
  </section>;
}

function DrawWeight({ recipient, likes, votedToday, isOwn, status, onLike, onRetry }: { recipient: string; likes?: number; votedToday?: boolean; isOwn: boolean; status: VoteStatus; onLike?: () => void; onRetry?: () => void }) {
  return <div className="draw-weight">
    <p className="star-recipient"><code>{recipient}</code></p>
    <div className="draw-emblem"><Pixel name="lantern" size={34} /><Pixel name="heart" size={40} /><Pixel name="lantern" size={34} /></div>
    {likes === undefined ? <p className="data-note" role="status">{onRetry ? '暂时无法读取获赞数。' : '正在读取获赞数…'}</p> : <>
      <strong className="draw-value"><PixelText text={`×${format(likes)}`} /></strong>
      <p className="draw-count">已获 <b>{format(likes)}</b> 个赞</p>
    </>}
    <p className="draw-rule">每收到 1 个赞，就获得 1 倍抽奖权重，以所有参与用户来计算整体权重。</p>
    <p className="draw-date">{drawDate}</p>
    {onLike && <button type="button" className="button draw-self" disabled={votedToday || status === 'liked' || status === 'duplicate' || status === 'loading'} onClick={onLike}><Heart size={16} /> {status === 'liked' ? (isOwn ? '已给自己点赞' : '点赞成功') : votedToday || status === 'duplicate' ? '今天已点赞' : status === 'loading' ? '正在点赞…' : isOwn ? '给自己点赞' : '送出点赞'}</button>}
    {onRetry && <button type="button" className="button draw-self" onClick={onRetry}>重试</button>}
    {status === 'auth-error' && <p className="draw-date" role="status">授权未完成，请重新点击点赞。</p>}
    {likes !== undefined && status === 'error' && <p className="draw-date" role="status">暂时没能点赞，请重试。</p>}
  </div>;
}

function statusMessage(state: ReportState) {
  switch (state.status) {
    case 'idle': case 'loading': return '正在读取报告…';
    case 'sign-in': return '请先登录 WeaveFox 查看你的报告。';
    case 'empty': return '你的年度报告还没有生成。';
    case 'error': return state.message;
    case 'ready': return '';
  }
}

function App() {
  const [hash, setHash] = useState(currentHash);
  const route = getRoute(hash);
  const sharedStar = route === 'star' && hash !== chapterHref('star');
  const recipient = sharedStar ? readStarRecipient(hash) : undefined;
  const [state, setState] = useState<ReportState>({ status: 'idle' });
  const [shareOpen, setShareOpen] = useState(false);
  const [voteResult, setVoteResult] = useState<{ recipient: string; status: VoteStatus } | null>(null);
  const [starResult, setStarResult] = useState<{ recipient: string; value: Star | null } | null>(null);
  const [starAttempt, setStarAttempt] = useState(0);
  const routeTitle = useRef<HTMLHeadingElement>(null);
  const inFlight = useRef(false);
  const voteInFlight = useRef(false);
  const current = chapters.findIndex(chapter => chapter.slug === route);
  const chapter = chapters[current];
  const report = state.status === 'ready' ? state.data : null;
  const ownRecipient = report?.recipient;
  const isOwnReport = Boolean(recipient && ownRecipient === recipient);
  const starData = starResult && starResult.recipient === recipient ? starResult.value : undefined;
  const isOwnStar = isOwnReport || Boolean(starData?.isOwn);
  const starStatus = voteResult && voteResult.recipient === recipient ? voteResult.status : 'idle';

  async function openReport(target?: ChapterRoute, options: Parameters<typeof loadPersonalReport>[0] = {}) {
    if (inFlight.current) return;
    inFlight.current = true;
    setState({ status: 'loading' });
    const result = await loadPersonalReport(options);
    inFlight.current = false;
    setState(result);
    if (result.status === 'ready' && target) location.hash = chapterHref(target);
  }

  async function like(target: string, callback?: OAuthCallback) {
    if (voteInFlight.current) return;
    voteInFlight.current = true;
    setVoteResult({ recipient: target, status: 'loading' });
    const status = await submitLike(target, callback);
    voteInFlight.current = false;
    setVoteResult({ recipient: target, status });
  }

  useEffect(() => {
    const onHashChange = () => {
      const nextHash = currentHash();
      const nextRecipient = readStarRecipient(nextHash);
      setShareOpen(false);
      setStarResult(previous => previous?.recipient === nextRecipient ? previous : null);
      setVoteResult(previous => previous?.recipient === nextRecipient ? previous : null);
      setHash(nextHash);
      window.scrollTo(0, 0);
    };
    addEventListener('hashchange', onHashChange);
    if (callbackRecipient && oauthCallback) void like(callbackRecipient, oauthCallback);
    else if (oauthCallback) void openReport(typeof callbackTarget === 'string' ? callbackTarget : 'overview', { callback: oauthCallback });
    return () => removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (chapter && !sharedStar && state.status === 'idle') void openReport();
    else if (starData?.isOwn && state.status === 'idle') void openReport();
  }, [route, sharedStar, starData?.isOwn, state.status]);

  useEffect(() => {
    if (hash !== chapterHref('star') || !ownRecipient) return;
    history.replaceState(history.state, '', starHref(ownRecipient));
    setHash(location.hash);
  }, [hash, ownRecipient]);

  useEffect(() => {
    if (!recipient || starStatus === 'loading') return;
    let active = true;
    void readStar(recipient).then(value => { if (active) setStarResult({ recipient, value }); });
    return () => { active = false; };
  }, [recipient, starStatus, starAttempt]);

  useEffect(() => { routeTitle.current?.focus({ preventScroll: true }); }, [route, report]);

  function start(target: ChapterRoute = 'overview') {
    if (report) location.hash = chapterHref(target);
    else void openReport(target, { loginTarget: target });
  }

  const homeMessage = state.status === 'error' || state.status === 'empty' || state.status === 'sign-in' ? statusMessage(state) : null;

  return <div className={`site site--${route} ${chapter ? 'site-story' : ''}`}>
    <header className="site-header"><div className="shell header-inner">
      <Brand />
      {chapter ? <span className="report-preview" aria-label={`第 ${current + 1} 章，共 ${chapters.length} 章`}>{String(current + 1).padStart(2, '0')}/{String(chapters.length).padStart(2, '0')}</span> : <nav aria-label="主导航"><a href={chapterHref('star')} className="nav-draw"><Heart size={16} /> <span>点赞抽奖</span></a></nav>}
    </div></header>
    <main className="shell main">
      {route === 'home' && <Cover count={report?.openedCount} loading={state.status === 'loading'} onStart={() => start()}>
        {homeMessage && <p className="cover-line" role="status">{homeMessage}</p>}
      </Cover>}
      {chapter && <section className={`report-window tone-${chapter.tone}`} aria-labelledby="chapter-title" key={chapter.slug}>
        <div className="report-content"><div className="report-body">
          <div className="report-heading"><p className="eyebrow">{chapter.label}</p><h1 id="chapter-title" tabIndex={-1} ref={routeTitle}>{sharedStar && !isOwnStar ? '抽奖权重' : chapter.question}</h1></div>
          {sharedStar ? (recipient ? <DrawWeight
            recipient={recipient}
            likes={starData?.campaignLikes}
            votedToday={starData?.votedToday}
            isOwn={isOwnStar}
            status={starStatus}
            onLike={starData ? () => void like(recipient) : undefined}
            onRetry={starData === null ? () => { setStarResult(null); setStarAttempt(attempt => attempt + 1); } : undefined}
          /> : <p className="data-note" role="status">链接缺少有效的 WeaveFox ID。</p>) : report ? (route === 'star' ? <p className="data-note" role="status">{ownRecipient ? '正在打开点赞页…' : '当前账号未提供 WeaveFox ID。'}</p> : <ReportChapter chapter={chapter.slug} report={report.report} />) :
            <div className="report-status"><p role="status">{statusMessage(state)}</p>
              {(state.status === 'sign-in' || (state.status === 'error' && state.retry)) && <button type="button" className="button button-lime" onClick={() => start(chapter.slug)}>{state.status === 'error' && state.retry === 'report' ? '重试' : '登录 WeaveFox'}</button>}
            </div>}
        </div></div>
        {(report || sharedStar) && <nav className="report-nav" aria-label="报告章节">
          <a className="button chapter-prev" href={current ? chapterHref(chapters[current - 1].slug) : '#'}><ChevronLeft size={18} /><span>{current ? '上一章' : '首页'}</span></a>
          <div className="progress">{chapters.map(({ slug, label }, index) => <a key={slug} href={chapterHref(slug)} title={label} aria-label={label} aria-current={index === current ? 'step' : undefined} data-past={index < current} />)}</div>
          {current < chapters.length - 1 ? <a className="button button-lime" href={chapterHref(chapters[current + 1].slug)}><span>下一章</span><ChevronRight size={18} /></a> : <button type="button" className="button button-lime" aria-haspopup="dialog" disabled={!recipient} onClick={() => setShareOpen(true)}><Share2 size={17} /> 邀请点赞</button>}
        </nav>}
      </section>}
    </main>
    {route === 'home' && <footer className="shell site-footer"><span>统计截止 <time dateTime={cutoff}>{cutoff}</time></span></footer>}
    {shareOpen && recipient && <ShareDialog recipient={recipient} isOwn={isOwnStar} report={isOwnReport ? report?.report : undefined} mock={isOwnReport ? report?.mock : undefined} onClose={() => setShareOpen(false)} />}
  </div>;
}

createRoot(document.getElementById('root')!).render(<App />);
