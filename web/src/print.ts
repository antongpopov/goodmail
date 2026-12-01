import type { Message } from './api.ts';
import { prepare } from './MailBody.tsx';
import { displayName, escapeHtml, fullTime, humanSize } from './util.ts';
import { t } from './i18n.ts';

/* The app scrolls inside its reading pane and the message sits in a frame, so printing the app gives one page. We print the message
   as a document of its own instead: same sanitized body and same Content-Security-Policy, always on white, flowing over as many pages as needed. */
let frame: HTMLIFrameElement | null = null;

const person = (a: { name: string; address: string }) => (a.name && a.address ? `${a.name} <${a.address}>` : displayName(a));

export function printDoc(msg: Message, remote: boolean) {
  const row = (label: string, value: string) => (value ? `<div><span style="color:#555">${escapeHtml(label)}</span> ${escapeHtml(value)}</div>` : '');
  const head =
    '<div style="font:13px/1.5 -apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif;color:#000;text-align:left;border-bottom:1px solid #bbb;padding:0 0 10px;margin:0 0 14px">' +
    `<div style="font-size:19px;font-weight:600;line-height:1.3;margin-bottom:6px">${escapeHtml(msg.subject || t('(no subject)'))}</div>` +
    row(t('From:'), person(msg.from)) +
    row(t('To:'), msg.to.map(person).join('; ')) +
    row(t('Cc:'), msg.cc.map(person).join('; ')) +
    row(t('Date:'), fullTime(msg.date)) +
    row(t('Attachments:'), msg.attachments.map((a) => `${a.filename} (${humanSize(a.size)})`).join(', ')) +
    '</div>';
  // function replacements: "$" in a subject or a mail body must stay as it is
  return prepare(msg.html, msg.text, remote)
    .doc.replace('<head>', () => `<head><title>${escapeHtml(msg.subject || t('(no subject)'))}</title>`)
    .replace('</style></head><body>', () => `</style></head><body>${head}`);
}

export function printMessage(msg: Message, remote: boolean) {
  frame?.remove();
  const f = (frame = document.createElement('iframe'));
  f.className = 'print-frame';
  f.setAttribute('sandbox', 'allow-same-origin allow-modals'); // no scripts; allow-modals lets the print dialog open
  f.setAttribute('aria-hidden', 'true');
  f.tabIndex = -1;
  f.onload = async () => {
    const w = f.contentWindow;
    if (!w) return;
    const images = [...w.document.images].map((img) => {
      img.loading = 'eager';
      return img.complete ? null : new Promise((done) => { img.onload = img.onerror = done; });
    });
    await Promise.race([Promise.all(images), new Promise((done) => setTimeout(done, 5000))]);
    if (frame !== f) return;
    w.focus();
    w.print();
  };
  f.srcdoc = printDoc(msg, remote);
  document.body.appendChild(f);
}

export const removePrintFrame = () => {
  frame?.remove();
  frame = null;
};

export const isPrintKey = (e: KeyboardEvent) => (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'p';
