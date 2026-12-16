import { useState } from 'react';
import type { ReactNode } from 'react';
import { Pixel, PixelText } from './pixels';
import { format } from './report';
import type { AnnualReport } from './report';

function Stat({ label, value, color }: { label: string; value: ReactNode; color?: string }) {
  return <div className="stat"><dt>{label}</dt><dd className={color}>{value}</dd></div>;
}

function Overview({ totals }: { totals: AnnualReport['totals'] }) {
  return <>
    <div className="chapter-feature"><div className="feature-top"><span className="scene-symbol"><Pixel name="code" size={35} /></span><strong className="feature-value"><PixelText text={format(totals.turns)} /></strong><p className="feature-note">轮创作对话</p></div></div>
    <dl className="stats-grid">
      <Stat label="创建项目" value={format(totals.projects)} />
      <Stat label="活跃天数" value={format(totals.activeDays)} />
      <Stat label="年度贡献值" value={format(totals.contribution)} />
      <Stat label="新增代码行" value={`+${format(totals.added)}`} color="ink-green" />
      <Stat label="删除代码行" value={`−${format(totals.removed)}`} color="ink-red" />
    </dl>
    <p className="data-note">{format(totals.likes)} 个赞 · {format(totals.saves)} 次收藏 · {format(totals.follows)} 位关注</p>
  </>;
}

const timeLabel = (hour: number) => `${String(hour % 24).padStart(2, '0')}:00`;
const interval = (index: number) => `${timeLabel(index * 2)}–${timeLabel(index * 2 + 2)}`;

function Hours({ hours }: { hours: number[] }) {
  const max = Math.max(1, ...hours);
  const peak = hours.indexOf(max);
  const [active, setActive] = useState(peak < 0 ? 0 : peak);
  if (peak < 0) return <p className="data-note">这一年还没有活跃时段记录。</p>;
  return <div className="chapter-feature hours">
    <div className="feature-top"><strong className="feature-value feature-range"><PixelText text={interval(peak < 0 ? 0 : peak)} /></strong><p className="feature-note">全年最活跃的两小时 · UTC+8</p></div>
    <div className="bars" aria-label="每两小时的日志数量">{hours.map((value, index) => <button type="button" key={index} className="bar" title={`${interval(index)} · ${value} 条日志`} aria-label={`${interval(index)}，${value} 条日志`} aria-pressed={index === active} onClick={() => setActive(index)}><i style={{ height: `${Math.max(3, value / max * 100)}%` }} /><span>{String(index * 2).padStart(2, '0')}</span></button>)}</div>
    <p className="chart-detail" aria-live="polite">{interval(active)} <span>·</span> {format(hours[active] ?? 0)} 条日志</p>
  </div>;
}

function PeakDay({ peak }: { peak: NonNullable<AnnualReport['peak']> }) {
  const [active, setActive] = useState(0);
  const selected = peak.timeline[active];
  return <>
    <div className="chapter-feature"><div className="feature-top"><span className="scene-symbol"><Pixel name="calendar" size={32} /></span><strong className="feature-value feature-range"><PixelText text={peak.date.replaceAll('-', '.')} /></strong><p className="feature-note">这一天，留下了 {format(peak.events)} 条日志</p></div></div>
    {selected && <div className="day-story">
      <div className="time-track" aria-label="当天的三个时刻">{peak.timeline.map((event, index) => <button type="button" key={event.time} aria-pressed={index === active} onClick={() => setActive(index)}>{event.time}</button>)}</div>
      <div className="time-event" aria-live="polite"><b>{selected.label}</b><p>{selected.detail}</p></div>
    </div>}
  </>;
}

function QuoteCloud({ quotes }: { quotes: AnnualReport['quotes'] }) {
  const [active, setActive] = useState(0);
  const selected = quotes[active];
  if (!selected) return <p className="data-note">这一年还没有可展示的年度关键词。</p>;
  return <div className="quote-scene">
    <div className="word-cloud" aria-label="年度词云">{quotes.map((quote, index) => <button key={quote.text} type="button" aria-pressed={index === active} onClick={() => setActive(index)}>{quote.text}</button>)}</div>
    <div className="quote-source" aria-live="polite"><p><b>{selected.times}</b> 次 · 对话来源</p><p>{selected.project} / {selected.session} / 第 {selected.turn} 轮</p><time dateTime={selected.date}>{selected.date}</time></div>
  </div>;
}

export function ReportChapter({ chapter, report }: { chapter: string; report: AnnualReport }) {
  const { totals, favorite, lateNight, hours, peak, quotes } = report;
  switch (chapter) {
    case 'overview': return <Overview totals={totals} />;
    case 'project': return favorite ? <>
      <div className="chapter-feature"><div className="feature-top"><span className="scene-symbol"><Pixel name="cube" size={40} /></span><strong className="feature-value feature-name">{favorite.name}</strong><p className="feature-note">{favorite.description}</p></div></div>
      <dl className="stats-grid project-stats"><Stat label="项目对话" value={format(favorite.turns)} /><Stat label="新增代码行" value={`+${format(favorite.added)}`} color="ink-green" /><Stat label="删除代码行" value={`−${format(favorite.removed)}`} color="ink-red" /><Stat label="有交集的创作者" value={format(favorite.connections)} /></dl>
    </> : <p className="data-note">这一年还没有年度代表作。</p>;
    case 'night': return lateNight ? <>
      <div className="chapter-feature"><div className="feature-top"><span className="scene-symbol"><Pixel name="moon" size={42} /></span><strong className="feature-value"><PixelText text={lateNight.time} /></strong><p className="feature-note">{lateNight.date.replaceAll('-', '.')} · 正在迭代「{lateNight.project}」</p></div></div>
      <p className="data-note">还有 <b>{format(lateNight.online)}</b> 位创作者和你一起在线。</p>
    </> : <p className="data-note">这一年还没有深夜创作记录。</p>;
    case 'hours': return <Hours hours={hours} />;
    case 'day': return peak ? <PeakDay peak={peak} /> : <p className="data-note">这一年还没有可回顾的高光日。</p>;
    case 'quotes': return <QuoteCloud quotes={quotes} />;
    default: return null;
  }
}
