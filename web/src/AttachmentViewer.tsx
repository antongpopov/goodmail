import { useEffect, useState } from 'react';
import type { Attachment } from './api.ts';
import { Icon } from './icons.tsx';
import { humanSize, previewKind } from './util.ts';
import { t } from './i18n.ts';

// While the viewer is open, the Back step it pushed belongs to it: App's popstate handler leaves the message open.
let open = false;
export const attachmentViewerOpen = () => open;

/**
 * Shows an attachment inside the app, with a Close button that is always there.
 * Used in the home-screen app: there, a plain download link opens the file in a full-screen
 * view that iOS gives no way out of (WebKit bug 236943), so the user is stuck until the app is killed.
 */
export function AttachmentViewer({ att, inlineUrl, downloadUrl, onClose }: {
  att: Attachment;
  inlineUrl: string;
  downloadUrl: string;
  onClose: () => void;
}) {
  const kind = previewKind(att.filename, att.type);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');

  // The file itself, fetched up front so the Share button can hand it over within the tap.
  useEffect(() => {
    let live = true;
    fetch(downloadUrl, { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(r.statusText || String(r.status)))))
      .then((b) => live && setFile(new File([b], att.filename, { type: att.type || b.type || 'application/octet-stream' })))
      .catch((e) => live && setError((e as Error).message));
    return () => {
      live = false;
    };
  }, [downloadUrl]);

  // Back (Android gesture or key, Escape) closes the viewer, not the message.
  useEffect(() => {
    open = true;
    history.pushState({ ...(history.state || {}), att: 1 }, '');
    const onPop = () => onClose();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('popstate', onPop);
    window.addEventListener('keydown', onKey);
    return () => {
      open = false;
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('keydown', onKey);
    };
  }, []);
  const close = () => {
    if (history.state?.att) history.back();
    else onClose();
  };

  const canShare = !!file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
  const share = () => {
    if (file) navigator.share({ files: [file], title: att.filename }).catch(() => undefined);
  };

  return (
    <div className="att-viewer" role="dialog" aria-label={att.filename}>
      <div className="att-viewer-head">
        <button className="tb att-viewer-close" onClick={close} title={t('Close')}>
          <Icon name="close" /> {t('Close')}
        </button>
        <span className="att-viewer-name">{att.filename}</span>
        {canShare && (
          <button className="tb" onClick={share} title={t('Save or open in another app')}>
            <Icon name="export" />
          </button>
        )}
      </div>
      <div className="att-viewer-body">
        {kind === 'image' ? (
          <img src={inlineUrl} alt={att.filename} />
        ) : kind === 'pdf' || kind === 'text' ? (
          <iframe src={inlineUrl} title={att.filename} />
        ) : (
          <div className="att-viewer-none">
            <Icon name="clip" size={32} />
            <p>
              {att.filename} <span className="muted">{humanSize(att.size)}</span>
            </p>
            <p className="muted">{t('This file cannot be shown here.')}</p>
            {error ? (
              <p className="error">{error}</p>
            ) : !file ? (
              <span className="spinner" />
            ) : canShare ? (
              <button className="primary" onClick={share}>
                {t('Save or open in another app')}
              </button>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
