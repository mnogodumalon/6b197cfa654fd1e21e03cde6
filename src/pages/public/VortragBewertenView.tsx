import { useEffect, useRef, type ReactNode } from 'react';
import { IconArrowLeft, IconLoader2 } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { tx } from '@/i18n';
import { useVortragBewertenPage } from '@/lib/journey/pages/VortragBewerten';
import { Bound } from '@/components/blocks/Bound';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessCard } from '@/components/blocks/SuccessStep';
import { PublicShell } from '@/components/PublicShell';
import { CustomSlot } from '@/components/public/CustomSlot';

const SLUG = 'vortrag-bewerten';

export default function VortragBewertenView() {
  const page = useVortragBewertenPage();
  const e = page.entry;
  const thanksRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (page.state === 'sent') thanksRef.current?.focus?.();
  }, [page.state]);

  if (page.state === 'loading') return <PublicShell loading />;
  if (page.state === 'unavailable') {
    return (
      <PublicShell>
        <div className="flex flex-col items-start gap-3" role="alert">
          <p className="text-base">{tx('Die Seite konnte gerade nicht geladen werden.')}</p>
          <Button type="button" variant="outline" className="min-h-11" onClick={page.retry}>{tx('Erneut versuchen')}</Button>
        </div>
      </PublicShell>
    );
  }
  if (page.state === 'missing-link') {
    return (
      <PublicShell>
        <p className="text-base" role="alert" data-public-link-invalid="">
          {page.base.linkedId
            ? tx('Dieser Link ist nicht mehr gültig. Bitte scanne den QR-Code auf der letzten Folie noch einmal.')
            : tx('Dieser Link ist unvollständig. Bitte scanne den QR-Code auf der letzten Folie.')}
        </p>
      </PublicShell>
    );
  }

  const W = e.wizard;
  const facts = page.facts;

  const displayAt = (place: 'before' | 'after'): ReactNode =>
    e.displayBlocks.filter(b => b.place === place).map(b => (
      <CustomSlot key={`${place}-${b.contract.id}`} slot={`${SLUG}/${b.contract.id}`} contract={b.contract} fallback={null} />
    ));

  const fieldsOf = (keys: string[]): ReactNode => (
    <div className="flex flex-col gap-5" data-entry-fields="">
      {keys.filter(k => e.fields.includes(k)).map(k => {
        const fb = e.fieldBlock(k);
        const drawn = <Bound key={k} form={e.form} name={k} rows={4} allowClear={k === 'laenge'} />;
        return fb ? <CustomSlot key={k} slot={`${SLUG}/${fb.id}`} contract={fb} fallback={drawn} /> : drawn;
      })}
    </div>
  );

  let body: ReactNode;
  if (page.state === 'empty' || !W) {
    body = (
      <div className="flex flex-col items-start gap-3" data-entry-state="empty">
        <p className="text-base text-muted-foreground">{tx('Zu diesem Vortrag kannst du gerade kein Feedback geben. Schau später noch einmal vorbei.')}</p>
        <Button type="button" variant="outline" className="min-h-11" onClick={page.retry}>{tx('Neu laden')}</Button>
      </div>
    );
  } else if (page.state === 'sent') {
    body = (
      <SuccessCard
        focusRef={thanksRef}
        tabIndex={-1}
        className="outline-none"
        role="status"
        heading={tx('Danke für dein Feedback!')}
        rows={e.sent.map(row => ({ key: row.key, label: row.label, value: row.value }))}
        rowsProps={{ 'data-entry-sent': '' }}
        actions={(
          <Button type="button" variant="outline" className="min-h-11" onClick={e.another} data-journey-again="">
            {tx('Weiteres Feedback geben')}
          </Button>
        )}
      />
    );
  } else {
    const errorLine = e.submit.error ? (
      <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{e.submit.error.message}</p>
    ) : null;
    const blockedLine = e.blocked ? (
      <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive" data-entry-blocked="">{e.blocked}</p>
    ) : null;
    body = (
      <div className="flex flex-col gap-6">
        {displayAt('before')}
        <IntentWizardShell currentStep={W.step} onStepChange={W.go} forms={[e.form]} draftKey={W.draftKey} back={false} surface="plain">
          {W.steps.map((keys, i) => {
            const n = i + 1;
            const last = n === W.steps.length && !W.review;
            return (
              <WizardStep key={`step-${n}`} label={page.stepTitles[i] || tx('Dein Feedback')}>
                <form
                  onSubmit={ev => {
                    if (last) { void e.send(ev); return; }
                    ev.preventDefault();
                    ev.currentTarget.querySelector<HTMLButtonElement>('[data-journey-next]')?.click();
                  }}
                  noValidate
                  className="flex flex-col gap-5"
                  data-entry-state="form"
                  data-entry-step={n}
                >
                  {fieldsOf(keys)}
                  {last ? (
                    <>
                      {errorLine}
                      {blockedLine}
                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                        {n > 1 ? (
                          <Button type="button" variant="ghost" className="min-h-11 gap-1.5" onClick={() => W.go(n - 1)} data-journey-back="">
                            <IconArrowLeft size={16} aria-hidden="true" />{tx('Zurück')}
                          </Button>
                        ) : <span />}
                        <Button type="submit" disabled={e.submit.submitting} className="min-h-11 min-w-11 w-full sm:w-auto" data-journey-confirm="">
                          {e.submit.submitting ? <IconLoader2 size={16} stroke={1.5} className="mr-2 animate-spin" aria-hidden="true" /> : null}
                          {e.submit.submitting ? tx('Wird gesendet …') : tx('Absenden')}
                        </Button>
                      </div>
                    </>
                  ) : (
                    <StepNav
                      onNext={W.check}
                      nextStepLabel={n === W.steps.length ? tx('Prüfen') : page.stepTitles[n] || undefined}
                    />
                  )}
                </form>
              </WizardStep>
            );
          })}
          {W.review ? (
            <WizardStep key="review" label={tx('Prüfen')}>
              <div className="flex flex-col gap-4">
                <SummaryStep
                  forms={[e.form]}
                  submit={e.submit}
                  variants={[{ id: 'send', label: tx('Absenden'), confirm: () => e.send() }]}
                >
                  {errorLine}
                  {blockedLine}
                </SummaryStep>
              </div>
            </WizardStep>
          ) : null}
        </IntentWizardShell>
        {displayAt('after')}
      </div>
    );
  }

  return (
    <PublicShell title={page.heading} description={page.lead || undefined} facts={facts}>
      {body}
    </PublicShell>
  );
}
