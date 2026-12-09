/**
 * Fragen freigeben — 4-Schritt-Wizard für die Moderation.
 * Steps: 1) Vortrag wählen → 2) Öffentlich freigegebene Fragen sehen und eine wählen → 3) Für die Leinwand markieren → 4) Prüfen & speichern.
 * Reads: vortraege (Auswahl über flow.port), feedback (Auswahl über den Hook). Writes: feedback.auf_leinwand (Update über den Hook).
 * Composes: IntentWizardShell, EntitySelectStep, Bound, StepNav, SummaryStep, SuccessStep.
 */
import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { IconMicrophone, IconMapPin, IconClock } from '@tabler/icons-react';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { Bound } from '@/components/blocks/Bound';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { fieldText, fieldLookup, fieldDate, fieldRef, useLiveList } from '@/lib/journey';
import { useFragenFreigebenFlow } from '@/lib/journey/flows/FragenFreigeben';
import { tx } from '@/i18n';

function beginnText(iso: string | null): string {
  if (!iso) return '';
  try {
    return format(parseISO(iso), 'dd.MM.yyyy HH:mm');
  } catch {
    return '';
  }
}

export default function FragenFreigebenPage() {
  const [step, setStep] = useState(1);
  const [vortragId, setVortragId] = useState<string | null>(null);

  const flow = useFragenFreigebenFlow({
    steps: { feedback: 2, auf_leinwand: 3 },
    items: {
      feedback: (r, ctx) => ({
        id: r.id,
        title: fieldText(r, 'kommentar') || tx('Ohne Text'),
        subtitle: ctx.ref('vortrag'),
      }),
    },
    where: {
      feedback: r =>
        vortragId !== null &&
        fieldRef(r, 'vortrag') === vortragId &&
        r.fields.oeffentlich === true &&
        fieldText(r, 'kommentar').trim() !== '',
    },
  });

  const vortraege = useLiveList(flow.port, 'vortraege', { intervalMs: 0 });
  const vortrag = vortraege.records.find(v => v.id === vortragId) ?? null;

  const reviewStep = 4;

  return (
    <IntentWizardShell
      title={tx('Fragen freigeben')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Wähle einen Vortrag und gib eine öffentlich freigegebene Frage für die Leinwand frei.'),
        needs: [tx('Den Vortrag, der gerade läuft')],
      }}
    >
      <WizardStep label={tx('Vortrag')} description={tx('Zu welchem Vortrag möchtest du Fragen freigeben?')}>
        {vortraege.loading && !vortraege.loaded ? (
          <p className="text-sm text-muted-foreground">{tx('Vorträge werden geladen …')}</p>
        ) : vortraege.records.length === 0 ? (
          <p className="text-sm text-muted-foreground">{tx('Es gibt noch keine Vorträge.')}</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {vortraege.records.map(v => {
              const selected = v.id === vortragId;
              const name = `${fieldText(v, 'referent_vorname')} ${fieldText(v, 'referent_nachname')}`.trim();
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setVortragId(v.id);
                    setStep(2);
                  }}
                  className={`min-w-0 overflow-hidden rounded-2xl border p-4 text-left transition-colors ${
                    selected ? 'border-primary bg-primary/10' : 'border-border bg-card hover:bg-muted'
                  }`}
                >
                  <div className="truncate font-semibold text-foreground">{fieldText(v, 'titel')}</div>
                  <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                    <IconMicrophone size={16} className="shrink-0" />
                    <span className="truncate">{name}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <IconMapPin size={16} className="shrink-0" />
                      {fieldLookup(v, 'raum')?.label ?? '–'}
                    </span>
                    <span className="flex items-center gap-1">
                      <IconClock size={16} className="shrink-0" />
                      {beginnText(fieldDate(v, 'beginn')) || '–'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </WizardStep>

      <WizardStep
        label={tx('Fragen')}
        description={tx('Diese Fragen dürfen öffentlich gezeigt werden. Wähle eine aus.')}
      >
        {vortragId === null ? (
          <StepNav onBack={() => setStep(1)} nextDisabled>
            {tx('Dieser Schritt braucht die Auswahl eines Vortrags.')}
          </StepNav>
        ) : (
          <div className="space-y-4">
            {vortrag && (
              <p className="text-sm text-muted-foreground">
                {tx('Vortrag')}: <span className="font-medium text-foreground">{fieldText(vortrag, 'titel')}</span>
              </p>
            )}
            <EntitySelectStep
              {...flow.picks.feedback.select}
              {...flow.pick('feedback')}
              searchPlaceholder={tx('Frage suchen …')}
              emptyText={tx('Zu diesem Vortrag hat noch niemand eine Frage für die Leinwand freigegeben.')}
            />
            <StepNav onBack={() => setStep(1)} hideBack={false} nextDisabled>
              {tx('Tippe auf eine Frage, um weiterzugehen.')}
            </StepNav>
          </div>
        )}
      </WizardStep>

      <WizardStep
        label={tx('Leinwand')}
        description={tx('Soll diese Frage auf der Leinwand erscheinen?')}
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-border bg-muted p-4">
            <p className="whitespace-pre-wrap break-words text-foreground">
              {flow.targets.feedback.record ? fieldText(flow.targets.feedback.record, 'kommentar') : ''}
            </p>
          </div>
          <Bound form={flow.forms.feedback} name="auf_leinwand" label={tx('Auf der Leinwand zeigen')} />
          <StepNav
            onBack={() => setStep(2)}
            onNext={() => flow.validateStep(3)}
            nextStepLabel={tx('Prüfen')}
          />
        </div>
      </WizardStep>

      <WizardStep label={tx('Prüfen')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            whatHappensNext={tx('Die Frage erscheint sofort auf der Leinwand oder verschwindet von dort.')}
          />
        )}
      </WizardStep>

      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          undo={flow.undo}
          actions={{ copy: false, print: false }}
          next={[
            {
              label: tx('Weitere Frage freigeben'),
              onClick: () => {
                flow.reset();
                setStep(2);
              },
            },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
        />
      )}
    </IntentWizardShell>
  );
}
