import { useEffect, useState } from 'react';
import { api, ApiError } from './api.ts';
import type { Vacation } from './api.ts';
import { Icon } from './icons.tsx';
import { t, numericDate } from './i18n.ts';
import { DateInput } from './DateInput.tsx';
import { iso } from './dateparse.ts';

/** "+0100" for the browser's current offset from UTC. */
function zoneNow(): string {
  const m = -new Date().getTimezoneOffset();
  const a = Math.abs(m);
  return `${m < 0 ? '-' : '+'}${String(Math.floor(a / 60)).padStart(2, '0')}${String(a % 60).padStart(2, '0')}`;
}

const day = (v: string) => {
  const [y, m, d] = v.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const fresh = (): Vacation => {
  const start = new Date();
  const end = new Date();
  end.setDate(end.getDate() + 14);
  return { enabled: false, start: iso(start), end: iso(end), zone: zoneNow(), subject: '', body: '' };
};

/** Automatic reply while away: stored with the mail rules (Sieve "vacation") and sent by the mail server. */
export function VacationDialog({ onClose, flash }: { onClose: () => void; flash: (m: string) => void }) {
  const [v, setV] = useState<Vacation | null>(null);
  const [dated, setDated] = useState(true);
  const [foreign, setForeign] = useState(false);
  const [replace, setReplace] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .rules()
      .then((r) => {
        const cur = r.vacation;
        if (cur) {
          const base = fresh();
          setV({ ...cur, start: cur.start || base.start, end: cur.end || base.end, subject: cur.subject, body: cur.body });
          setDated(!!(cur.start || cur.end));
        } else setV({ ...fresh(), subject: t('Out of office'), body: '' });
        setForeign(r.foreign);
      })
      .catch((e) => setError((e as Error).message));
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const save = async (enabled: boolean) => {
    if (!v) return;
    setBusy(true);
    setError('');
    const next: Vacation = { ...v, enabled, zone: zoneNow(), start: dated ? v.start : '', end: dated ? v.end : '' };
    try {
      await api.saveVacation(next, replace);
      setV({ ...v, enabled });
      setForeign(false);
      setReplace(false);
      flash(enabled ? t('Automatic reply is on') : t('Automatic reply is off'));
      if (enabled) onClose();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setForeign(true);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const today = iso(new Date());
  const status = !v?.enabled
    ? t('Off')
    : !dated
      ? t('On until you turn it off')
      : v.end < today
        ? t('Ended on {date}', { date: numericDate(day(v.end)) })
        : v.start > today
          ? t('Starts on {date}', { date: numericDate(day(v.start)) })
          : t('On until {date}', { date: numericDate(day(v.end)) });

  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal accounts-dialog rules">
        <div className="dlg-head">
          <h2>{t('Automatic reply')}</h2>
          <button className="tb icon" onClick={onClose} title={t('Close')}>
            <Icon name="close" />
          </button>
        </div>
        {!v ? (
          <p className="muted">{error || t('Loading…')}</p>
        ) : (
          <form className="rule-form vacation-form" onSubmit={(e) => { e.preventDefault(); void save(true); }}>
            <p className="muted small">{t('While you are away, the mail server answers new messages for you, also when you are not signed in. Each sender gets the reply at most once every {n} days; mailing lists, newsletters and spam get none.', { n: 4 })}</p>
            <div className={`sec-status ${v.enabled ? 'on' : ''}`}>
              <b>{t('Status')}:</b> {status}
            </div>
            {foreign && (
              <div className="sec-status">
                <p>{t('This mailbox already has a mail filter that was not made here. Saving rules here will replace it (a copy is kept on the server).')}</p>
                <label className="menu-check">
                  <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} /> {t('Replace the existing filter')}
                </label>
              </div>
            )}
            <label className="menu-check">
              <input type="checkbox" checked={dated} onChange={(e) => setDated(e.target.checked)} /> {t('Only send during this period')}
            </label>
            {dated && (
              <div className="rule-row">
                <span>{t('From')}</span>
                <DateInput value={v.start} onChange={(s) => setV({ ...v, start: s, end: v.end < s ? s : v.end })} />
                <span>{t('to')}</span>
                <DateInput value={v.end} onChange={(s) => setV({ ...v, end: s })} />
              </div>
            )}
            <label className="vac-field">
              <span>{t('Subject')}</span>
              <input value={v.subject} maxLength={200} onChange={(e) => setV({ ...v, subject: e.target.value })} />
            </label>
            <label className="vac-field">
              <span>{t('Message')}</span>
              <textarea rows={7} value={v.body} maxLength={5000} required placeholder={t('Thank you for your message. I am away until {date} and will reply when I am back.', { date: numericDate(day(v.end)) })} onChange={(e) => setV({ ...v, body: e.target.value })} />
            </label>
            {error && <div className="error">{error}</div>}
            <div className="ev-actions">
              <span className="grow" />
              {v.enabled && (
                <button type="button" className="pill-btn" disabled={busy || (foreign && !replace)} onClick={() => void save(false)}>
                  {t('Turn off')}
                </button>
              )}
              <button className="primary" disabled={busy || (foreign && !replace) || !v.body.trim()}>
                {v.enabled ? t('Save') : t('Turn on')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
