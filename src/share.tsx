import { useEffect, useRef, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { format, starHref } from './report';
import type { AnnualReport } from './report';

export function ShareDialog({ recipient, isOwn, report, mock, onClose }: { recipient: string; isOwn: boolean; report?: AnnualReport; mock?: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const summary = useRef<HTMLTextAreaElement>(null);
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle');
  const page = new URL(location.href);
  page.search = '';
  page.hash = starHref(recipient);
  const text = [
    ...(report ? [`我的 WeaveFox 2026 年度 Vibe：${report.profile.title}${mock ? '（联调示例）' : ''}`, `今年我创建了 ${format(report.totals.projects)} 个项目，活跃了 ${format(report.totals.activeDays)} 天。`, ''] : []),
    `来给${isOwn ? '我的年度报告' : `这位创作者（${recipient}）`}点个赞：${page.href}`,
  ].join('\n');

  useEffect(() => { dialog.current?.showModal(); }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('copied');
    } catch {
      summary.current?.focus();
      summary.current?.select();
      setStatus('manual');
    }
  }

  return <dialog className="dialog" ref={dialog} onClose={onClose} aria-labelledby="share-title">
    <div className="dialog-title"><h2 id="share-title">邀请点赞</h2><button type="button" className="icon-button" aria-label="关闭" onClick={() => dialog.current?.close()}><X size={18} /></button></div>
    <textarea className="share-summary" ref={summary} aria-label="分享摘要" rows={5} value={text} readOnly />
    <div className="share-actions"><p role="status">{status === 'copied' ? '已复制到剪贴板' : status === 'manual' ? '已选中摘要，可手动复制' : ''}</p><button type="button" className="button button-lime" onClick={copy}>{status === 'copied' ? <Check size={16} /> : <Copy size={16} />} {status === 'copied' ? '已复制' : '复制分享文案'}</button></div>
  </dialog>;
}
