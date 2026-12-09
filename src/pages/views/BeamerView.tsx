/**
 * src/pages/views/BeamerView.tsx — Beamer-Seite der Moderation (#/ansicht/beamer).
 * Liest alle 15 s live: Sterne-Durchschnitt, Anzahl Bewertungen und die freigegebenen Fragen je Vortrag.
 * Anonym: es werden keine Angaben zu Teilnehmenden gezeigt.
 */
import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { useLiveRecords } from '@/hooks/useLiveRecords';
import { extractRecordId } from '@/services/livingAppsService';
import { countOf } from '@/config/plan';
import { appLabel, dateFnsLocale, tx } from '@/i18n';

const BODY = { fontSize: 'clamp(1.5rem, 2.8vh, 3rem)' } as const;
const HEAD = { fontSize: 'clamp(2rem, 4.5vh, 4.5rem)' } as const;
const SMALL = { fontSize: 'clamp(1.25rem, 2.2vh, 2.25rem)' } as const;

function starsOf(key: string | undefined): number | null {
  const n = Number((key ?? '').replace('stern_', ''));
  return n >= 1 && n <= 5 ? n : null;
}

export default function BeamerView() {
  const vortraege = useLiveRecords('vortraege', { intervalMs: 15000 });
  // Bewertungen: alle Feedbacks (der Durchschnitt zählt jede Bewertung, nicht nur die auf der Leinwand)
  const ratings = useLiveRecords('feedback', { intervalMs: 15000, query: { limit: 5000 } });
  const questions = useLiveRecords('feedback', {
    intervalMs: 15000,
    query: { filter: "r.v_oeffentlich == True and r.v_auf_leinwand == True and r.v_kommentar is not None" },
  });

  const [picked, setPicked] = useState<string | null>(() => {
    const q = window.location.hash.split('?')[1] ?? '';
    return new URLSearchParams(q).get('record');
  });

  const talks = useMemo(
    () => [...vortraege.records].sort((a, b) => (a.fields.beginn ?? '').localeCompare(b.fields.beginn ?? '')),
    [vortraege.records],
  );
  const now = format(new Date(), "yyyy-MM-dd'T'HH:mm");
  const running = talks.find(t => (t.fields.beginn ?? '') <= now && (t.fields.ende ?? '') >= now);
  const selected = talks.find(t => t.record_id === picked) ?? running ?? talks[0];

  const stats = useMemo(() => {
    if (!selected) return { avg: null as number | null, n: 0 };
    const vals = ratings.records
      .filter(r => extractRecordId(r.fields.vortrag) === selected.record_id)
      .map(r => starsOf(r.fields.sterne?.key))
      .filter((v): v is number => v !== null);
    return { avg: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null, n: vals.length };
  }, [ratings.records, selected]);

  const shown = useMemo(
    () =>
      selected
        ? questions.records
            .filter(r => extractRecordId(r.fields.vortrag) === selected.record_id && (r.fields.kommentar ?? '').trim() !== '')
            .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))
        : [],
    [questions.records, selected],
  );

  const live = !vortraege.stale && !ratings.stale && !questions.stale;
  const failed =
    (vortraege.error && vortraege.records.length === 0) ||
    (ratings.error && ratings.records.length === 0) ||
    (questions.error && questions.records.length === 0 && ratings.records.length === 0);
  const unauthorized = vortraege.unauthorized || ratings.unauthorized || questions.unauthorized;

  return (
    <main className="min-h-dvh bg-background p-8 text-foreground">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-semibold" style={HEAD}>{selected?.fields.titel ?? tx('Kein Vortrag')}</h1>
          {selected && (
            <p className="text-muted-foreground" style={BODY}>
              {[selected.fields.referent_vorname, selected.fields.referent_nachname].filter(Boolean).join(' ')}
              {selected.fields.raum?.label ? ` · ${selected.fields.raum.label}` : ''}
            </p>
          )}
        </div>
        <div className="text-right" style={SMALL}>
          <p className={live ? 'font-medium text-emerald-600' : 'font-medium text-amber-600'}>
            {live ? tx('Live') : tx('Verbindung unterbrochen')}
          </p>
          <p className="text-muted-foreground">{countOf('vortraege', talks.length, appLabel('vortraege'))}</p>
        </div>
      </div>

      {failed && (
        <p role="alert" data-live-error className="mt-4 text-destructive" style={BODY}>
          {unauthorized ? tx('Bitte melde dich an, um diese Ansicht zu sehen.') : tx('Die Daten konnten nicht geladen werden.')}
        </p>
      )}

      <div className="mt-6 flex flex-wrap gap-3">
        {talks.map(t => (
          <button
            key={t.record_id}
            type="button"
            onClick={() => setPicked(t.record_id)}
            className={`rounded-xl border px-4 py-2 ${t.record_id === selected?.record_id ? 'border-primary bg-primary text-primary-foreground' : 'bg-card'}`}
            style={SMALL}
          >
            {t.fields.beginn ? format(new Date(t.fields.beginn), 'HH:mm', { locale: dateFnsLocale() }) : ''} · {t.fields.raum?.label ?? ''}
          </button>
        ))}
      </div>

      <section className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="rounded-2xl border bg-card p-8">
          {stats.n === 0 ? (
            <p className="text-muted-foreground" style={BODY}>{tx('Noch keine Bewertungen')}</p>
          ) : (
            <>
              <p className="font-bold leading-none" style={{ fontSize: 'clamp(4rem, 14vh, 12rem)' }}>
                {(stats.avg ?? 0).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                <span className="text-amber-500"> ★</span>
              </p>
              <p className="mt-4 text-muted-foreground" style={BODY}>
                {stats.n === 1 ? tx('1 Bewertung') : tx`${stats.n} Bewertungen`}
              </p>
            </>
          )}
        </div>
        <div className="min-w-0 space-y-4">
          {shown.length === 0 ? (
            <p className="text-muted-foreground" style={BODY}>{tx('Noch keine Fragen')}</p>
          ) : (
            shown.map(q => (
              <p key={q.record_id} className="rounded-2xl border bg-card p-6 break-words" style={BODY}>
                {q.fields.kommentar}
              </p>
            ))
          )}
        </div>
      </section>
    </main>
  );
}
