import { useEffect, useState } from 'react';
import { api } from './api.ts';
import type { Attachment, Message } from './api.ts';
import { AttachmentViewer } from './AttachmentViewer.tsx';
import { Avatar } from './Avatar.tsx';
import { Icon } from './icons.tsx';
import { MailBody } from './MailBody.tsx';
import { isPrintKey, printMessage, removePrintFrame } from './print.ts';
import { SmimeBadge } from './Smime.tsx';
import { IconBtn, MoreMenu } from './actions.tsx';
import type { Act } from './actions.tsx';
import { displayName, fullTime, humanSize, isStandalone, save, store } from './util.ts';
import { t } from './i18n.ts';

export interface MessageActs {
  reply: Act;
  replyAll: Act;
  forward: Act;
  junk: Act;
  headers: Act;
  rule?: Act;
  // shown on the phone only (the desktop toolbar carries them)
  delete: Act;
  archive: Act;
  move: Act;
  flag: Act;
  unread: Act;
}

/** The opened message: header with actions, sender, banners, attachments and body. */
export function MessageView({ msg, folder, known, acts, onBack, onAddContact, onAddToCalendar }: {
  msg: Message;
  folder: string;
  known: Set<string>;
  acts: MessageActs;
  onBack: () => void;
  onAddContact: (name: string, email: string) => void;
  onAddToCalendar: (url: string) => void;
}) {
  // Remote images: blocked unless the sender is trusted ("always") or the user shows them once for this message.
  const [remoteOk, setRemoteOk] = useState<Record<string, boolean>>(() => store('remoteOk', {}));
  const [showOnce, setShowOnce] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const senderKey = msg.from.address.toLowerCase();
  const remote = showOnce || !!remoteOk[senderKey];
  // In the home-screen app attachments open in our own viewer (see AttachmentViewer for why).
  const [viewing, setViewing] = useState<Attachment | null>(null);
  const standalone = isStandalone();
  const attUrl = (a: Attachment, inline = false) => api.attachmentUrl(folder, msg.realUid ?? msg.uid, a, inline, msg.account);

  const print: Act = { icon: 'print', label: t('Print'), run: () => printMessage(msg, remote) };
  // Ctrl/Cmd+P prints the open message, whether the focus is in the app or inside the mail itself
  const onPrintKey = (e: KeyboardEvent) => {
    if (!isPrintKey(e)) return;
    e.preventDefault();
    print.run();
  };
  useEffect(() => {
    window.addEventListener('keydown', onPrintKey);
    return () => window.removeEventListener('keydown', onPrintKey);
  });
  useEffect(() => removePrintFrame, []);

  return (
    <article className="message">
      <div className="msg-head">
        <button className="tb icon back" title={t('Back')} onClick={onBack}>
          <Icon name="chevronRight" />
        </button>
        <h2>{msg.subject || t('(no subject)')}</h2>
        <button className="tb icon desk-only print-btn" title={t('Print')} aria-label={t('Print')} onClick={print.run}>
          <Icon name="print" />
        </button>
        <div className="msg-actions phone-only">
          <IconBtn a={acts.reply} />
          <IconBtn a={acts.replyAll} />
          <IconBtn a={acts.forward} />
          <MoreMenu acts={[acts.archive, acts.delete, acts.junk, acts.move, acts.flag, acts.unread, print, acts.headers, ...(acts.rule ? [acts.rule] : [])]} />
        </div>
      </div>
      <div className="card">
        <div className="sender-row">
          <Avatar addr={msg.from} size={44} />
          <div className="sender-info">
            <div className="from-line">
              <b>{displayName(msg.from)}</b>
              {msg.from.address && !known.has(senderKey) && (
                <button className="add-contact" title={t('Add to contacts')} onClick={() => onAddContact(msg.from.name, msg.from.address)}>
                  <Icon name="plus" size={14} />
                </button>
              )}
              {msg.from.name && <span className="muted"> &lt;{msg.from.address}&gt;</span>}
            </div>
            <div className="to-line">
              <span className="muted">{t('To:')}</span> {msg.to.map(displayName).join('; ') || '—'}
              {msg.cc.length > 0 && (
                <>
                  {'  '}
                  <span className="muted">{t('Cc:')}</span> {msg.cc.map(displayName).join('; ')}
                </>
              )}
            </div>
          </div>
          <div className="date-col">
            <div className="date">{fullTime(msg.date)}</div>
          </div>
        </div>
        {blocked && !remote && (
          <div className="banner">
            <Icon name="image" size={16} /> {t('Some external content was blocked to protect your privacy.')}
            <button className="link-btn" onClick={() => setShowOnce(true)}>{t('Show once')}</button>
            <button
              className="link-btn"
              onClick={() => {
                const r = { ...remoteOk, [senderKey]: true };
                setRemoteOk(r);
                save('remoteOk', r);
              }}
            >
              {t('Always show from {sender}', { sender: msg.from.address })}
            </button>
          </div>
        )}
        {msg.smime && <SmimeBadge info={msg.smime} />}
        {msg.attachments.length > 0 && (
          <div className="attachments">
            {msg.attachments.map((a) =>
              standalone ? (
                <button key={a.part} className="att" onClick={() => setViewing(a)}>
                  <Icon name="clip" size={16} />
                  <span className="att-name">{a.filename}</span>
                  <span className="muted">{humanSize(a.size)}</span>
                </button>
              ) : (
                <a key={a.part} className="att" href={attUrl(a)} download={a.filename}>
                  <Icon name="clip" size={16} />
                  <span className="att-name">{a.filename}</span>
                  <span className="muted">{humanSize(a.size)}</span>
                </a>
              ),
            )}
            {msg.attachments
              .filter((a) => a.type === 'text/calendar' || /\.ics$/i.test(a.filename))
              .map((a) => (
                <button key={`cal-${a.part}`} className="att ics" onClick={() => onAddToCalendar(api.attachmentUrl(folder, msg.realUid ?? msg.uid, a, false, msg.account))}>
                  <Icon name="calendar" size={16} /> {t('Add to calendar')}
                </button>
              ))}
          </div>
        )}
        {viewing && <AttachmentViewer att={viewing} inlineUrl={attUrl(viewing, true)} downloadUrl={attUrl(viewing)} onClose={() => setViewing(null)} />}
        <MailBody html={msg.html} text={msg.text} remote={remote} onBlocked={setBlocked} onKeyDown={onPrintKey} />
      </div>
    </article>
  );
}
