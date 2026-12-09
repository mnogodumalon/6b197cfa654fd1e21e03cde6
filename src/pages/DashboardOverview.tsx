import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { IconPlus, IconPresentation, IconQuestionMark, IconStar, IconMessage2 } from '@tabler/icons-react';
import type { DashboardData } from '@/hooks/useDashboardData';
import { useEntityCrud } from '@/components/EntityCrud';
import { flowActionFor, countOf, viewHref } from '@/config/plan';
import { LOOKUP_OPTIONS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import { useClock, gruss, namen } from '@/lib/polish';
import { appLabel, dateFnsLocale, tx } from '@/i18n';
import { Button } from '@/components/ui/button';
import { DashboardGrid } from '@/components/DashboardGrid';
import { StatStrip, StatStripItem } from '@/components/StatCard';
import { WorkList } from '@/components/WorkList';
import { ChartWidget, type ChartRow } from '@/components/widgets/ChartWidget';
import { RecordDoorLink } from '@/components/widgets/RecordDoorLink';
import type { Feedback } from '@/types/app';

function starsOf(key: string | undefined): number | null {
  const n = Number((key ?? '').replace('stern_', ''));
  return n >= 1 && n <= 5 ? n : null;
}

function fmtAvg(v: number): string {
  return v.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export default function DashboardOverview({ data }: { data: DashboardData }) {
  const { vortraege, feedback } = data;
  const crud = useEntityCrud(data);
  const clock = useClock();

  const [room, setRoom] = useState<string | null>(null);
  const [stateFilter, setStateFilter] = useState<'fragen' | 'ohne' | null>(null);
  const [qrId, setQrId] = useState<string | null>(null);

  // Pro Vortrag: Sterne-Durchschnitt, Anzahl, offene Fragen (öffentlich, aber noch nicht auf der Leinwand)
  const talks = useMemo(() => {
    const byTalk = new Map<string, { sum: number; n: number; pending: number; shown: number }>();
    for (const f of feedback) {
      const id = extractRecordId(f.fields.vortrag);
      if (!id) continue;
      const s = byTalk.get(id) ?? { sum: 0, n: 0, pending: 0, shown: 0 };
      const st = starsOf(f.fields.sterne?.key);
      if (st !== null) { s.sum += st; s.n += 1; }
      if (f.fields.oeffentlich && (f.fields.kommentar ?? '').trim() !== '') {
        if (f.fields.auf_leinwand) s.shown += 1; else s.pending += 1;
      }
      byTalk.set(id, s);
    }
    return [...vortraege]
      .sort((a, b) => (a.fields.beginn ?? '').localeCompare(b.fields.beginn ?? ''))
      .map(v => {
        const s = byTalk.get(v.record_id) ?? { sum: 0, n: 0, pending: 0, shown: 0 };
        return { v, avg: s.n ? s.sum / s.n : null, n: s.n, pending: s.pending, shown: s.shown };
      });
  }, [vortraege, feedback]);

  const titleOf = useMemo(() => new Map(vortraege.map(v => [v.record_id, v.fields.titel ?? ''])), [vortraege]);

  const pendingQuestions = useMemo(
    () =>
      feedback
        .filter(f => f.fields.oeffentlich && (f.fields.kommentar ?? '').trim() !== '' && !f.fields.auf_leinwand)
        .sort((a, b) => (b.createdat ?? '').localeCompare(a.createdat ?? '')),
    [feedback],
  );

  const totalN = talks.reduce((a, t) => a + t.n, 0);
  const totalAvg = totalN ? talks.reduce((a, t) => a + (t.avg ?? 0) * t.n, 0) / totalN : null;
  const withoutRating = talks.filter(t => t.n === 0).length;

  const roomOptions = LOOKUP_OPTIONS['vortraege']?.raum ?? [];
  const visible = talks.filter(t =>
    (!room || t.v.fields.raum?.key === room) &&
    (stateFilter === 'fragen' ? t.pending > 0 : stateFilter === 'ohne' ? t.n === 0 : true),
  );

  const nowKey = format(clock, "yyyy-MM-dd'T'HH:mm");
  const running = talks.filter(t => (t.v.fields.beginn ?? '') <= nowKey && (t.v.fields.ende ?? '') >= nowKey);
  const qrTalk = talks.find(t => t.v.record_id === qrId)?.v ?? running[0]?.v ?? talks[0]?.v;

  const nameOf = (v: (typeof vortraege)[number]) =>
    [v.fields.referent_vorname, v.fields.referent_nachname].filter(Boolean).join(' ');

  const contextLine = (() => {
    if (talks.length === 0) return tx('Lege die Vorträge des Fachtags an, dann kann das Feedback losgehen.');
    if (running.length > 0) {
      const who = namen(running.map(t => t.v.fields.referent_nachname ?? t.v.fields.titel ?? ''));
      return tx`Gerade laufen die Vorträge von ${who}.`;
    }
    if (pendingQuestions.length > 0) {
      const names = namen(pendingQuestions.slice(0, 3).map(f => titleOf.get(extractRecordId(f.fields.vortrag) ?? '') ?? ''));
      return tx`Fragen warten auf Freigabe, u. a. zu ${names}.`;
    }
    return tx`Alle Fragen sind bearbeitet — ${countOf('feedback', totalN, appLabel('feedback'))} liegen vor.`;
  })();

  const chartRows = useMemo<ChartRow<Feedback>[]>(
    () => feedback.map(f => ({ id: `feedback:${f.record_id}`, data: f })),
    [feedback],
  );

  if (vortraege.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold">{gruss(clock)}</h1>
          <p className="text-muted-foreground">{contextLine}</p>
        </div>
        <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-10 text-center">
          <IconPresentation size={48} className="text-muted-foreground" />
          <p>{tx('Noch keine Vorträge — starte mit dem ersten Vortrag des Fachtags.')}</p>
          {crud.vortraege.canWrite && (
            <Button onClick={() => crud.vortraege.openCreate({})}>{tx('Ersten Vortrag anlegen')}</Button>
          )}
        </div>
        {crud.surfaces}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold">{gruss(clock)}</h1>
          <p className="text-muted-foreground">{contextLine}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <a href={viewHref('beamer')} target="_blank" rel="noreferrer">
              <IconPresentation size={16} className="shrink-0" />
              <span>{tx('Beamer-Seite öffnen')}</span>
            </a>
          </Button>
          {crud.vortraege.canWrite && (
            <Button onClick={() => crud.vortraege.openCreate({})}>
              <IconPlus size={16} className="shrink-0" />
              <span>{tx('Vortrag anlegen')}</span>
            </Button>
          )}
        </div>
      </div>

      <DashboardGrid
        variant="split"
        kpis={
          <StatStrip>
            <StatStripItem
              title={tx('Ø Sterne gesamt')}
              value={totalAvg === null ? tx('noch offen') : fmtAvg(totalAvg)}
              icon={<IconStar size={18} className="text-muted-foreground" />}
            />
            <StatStripItem
              title={tx('Bewertungen')}
              value={totalN}
              icon={<IconMessage2 size={18} className="text-muted-foreground" />}
            />
            <StatStripItem
              title={tx('Fragen zur Freigabe')}
              value={pendingQuestions.length}
              icon={<IconQuestionMark size={18} className="text-muted-foreground" />}
              tone={pendingQuestions.length > 0 ? 'warning' : 'default'}
              onClick={() => setStateFilter(f => (f === 'fragen' ? null : 'fragen'))}
              active={stateFilter === 'fragen'}
            />
            <StatStripItem
              title={tx('Vorträge ohne Bewertung')}
              value={withoutRating}
              onClick={() => setStateFilter(f => (f === 'ohne' ? null : 'ohne'))}
              active={stateFilter === 'ohne'}
            />
          </StatStrip>
        }
        aside={
          <>
            <WorkList
              title={tx('Fragen für die Leinwand')}
              icon={<IconQuestionMark size={16} />}
              items={pendingQuestions.map(f => {
                const go = flowActionFor('feedback', 'auf_leinwand', f.record_id, 'true');
                return {
                  id: f.record_id,
                  title: <span className="line-clamp-2 break-words">{f.fields.kommentar}</span>,
                  secondLine: (
                    <span className="text-muted-foreground">{titleOf.get(extractRecordId(f.fields.vortrag) ?? '') ?? ''}</span>
                  ),
                  action: go ? { label: tx('Freigeben'), onClick: go } : undefined,
                };
              })}
              onItemClick={id => {
                const r = feedback.find(x => x.record_id === id);
                if (r) crud.feedback.openDetail(r);
              }}
              empty={{ text: tx('Keine Frage wartet auf Freigabe.') }}
            />
            {qrTalk && (
              <div className="overflow-hidden rounded-xl border bg-card p-4">
                <p className="text-sm font-medium">{tx('QR-Link zur Bewertung')}</p>
                <p className="mb-3 truncate text-sm text-muted-foreground">{qrTalk.fields.titel}</p>
                <RecordDoorLink page="vortrag-bewerten" recordId={qrTalk.record_id} qr />
              </div>
            )}
            <ChartWidget<Feedback>
              title={tx('War der Vortrag zu lang?')}
              rows={chartRows}
              dimension={{ kind: 'category', accessor: r => r.data.fields.laenge, label: tx('Länge') }}
            />
          </>
        }
        primary={
          <div className="overflow-hidden rounded-xl border bg-card">
            <div className="flex flex-wrap items-center gap-2 border-b p-3">
              <h2 className="mr-2 font-semibold">{tx('Auswertung je Vortrag')}</h2>
              <Button size="sm" variant={room === null ? 'default' : 'outline'} onClick={() => setRoom(null)}>
                {tx('Alle Räume')}
              </Button>
              {roomOptions.map(o => (
                <Button
                  key={o.key}
                  size="sm"
                  variant={room === o.key ? 'default' : 'outline'}
                  onClick={() => setRoom(r => (r === o.key ? null : o.key))}
                >
                  {o.label}
                </Button>
              ))}
            </div>
            {visible.length === 0 ? (
              <p className="p-6 text-center text-muted-foreground">{tx('Keine Vorträge für diese Auswahl.')}</p>
            ) : (
              <ul className="divide-y">
                {visible.map(({ v, avg, n, pending, shown }) => (
                  <li key={v.record_id}>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => crud.vortraege.openDetail(v)}
                      onKeyDown={e => { if (e.key === 'Enter') crud.vortraege.openDetail(v); }}
                      className="flex cursor-pointer flex-wrap items-center gap-3 p-3 hover:bg-muted/50"
                    >
                      <div className="w-16 shrink-0 text-sm">
                        <div className="font-medium">
                          {v.fields.beginn ? format(new Date(v.fields.beginn), 'HH:mm', { locale: dateFnsLocale() }) : '—'}
                        </div>
                        <div className="truncate text-muted-foreground">{v.fields.raum?.label ?? ''}</div>
                      </div>
                      <div className="min-w-0 flex-1 basis-48">
                        <div className="truncate font-medium">{v.fields.titel}</div>
                        <div className="truncate text-sm text-muted-foreground">{nameOf(v)}</div>
                      </div>
                      <div className="flex shrink-0 items-center gap-3 text-sm">
                        <span className="font-semibold">
                          {avg === null ? tx('keine Bewertung') : <>{fmtAvg(avg)} <span className="text-amber-500">★</span></>}
                        </span>
                        {n > 0 && <span className="text-muted-foreground">{n === 1 ? tx('1 Bewertung') : tx`${n} Bewertungen`}</span>}
                        {pending > 0 && (
                          <span className="font-medium text-amber-600">{pending === 1 ? tx('1 offene Frage') : tx`${pending} offene Fragen`}</span>
                        )}
                        {shown > 0 && (
                          <span className="text-muted-foreground">{shown === 1 ? tx('1 auf Leinwand') : tx`${shown} auf Leinwand`}</span>
                        )}
                        <span
                          role="button"
                          tabIndex={0}
                          className="rounded-md border px-2 py-1 text-xs font-medium hover:bg-muted"
                          onClick={e => { e.stopPropagation(); setQrId(v.record_id); }}
                          onKeyDown={e => { if (e.key === 'Enter') { e.stopPropagation(); setQrId(v.record_id); } }}
                        >
                          {tx('QR')}
                        </span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        }
      />
      {crud.surfaces}
    </div>
  );
}
