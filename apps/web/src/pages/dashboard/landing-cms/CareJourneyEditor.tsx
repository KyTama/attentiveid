import { Plus, Trash2 } from 'lucide-react'
import {
  LANDING_REPEATER_BOUNDS,
  generateSafeCmsId,
  type CareJourneySection,
} from '@attentiveid/shared'
import {
  BilingualField,
  MediaPickerField,
  RepeaterList,
  reindexPositions,
} from '@/components/cms'
import { Button } from '@/components/ui/button'
import { useTx } from '@/features/i18n/use-tx'
import { asFieldError, type SectionEditorProps } from './SectionToolbar'

export function CareJourneyEditor({
  section,
  localeMode,
  issueLookup,
  onFieldChange,
  onCommitChange,
  onUploadMedia,
}: SectionEditorProps<CareJourneySection>) {
  const { tx, isEn } = useTx()

  return (
    <div className="space-y-5">
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 sm:p-5">
        <BilingualField
          label={tx('Eyebrow (Label Atas)', 'Eyebrow Label')}
          fieldId="careJourney.eyebrow"
          value={section.eyebrow ?? { id: '', en: '' }}
          optional
          localeMode={localeMode}
          error={issueLookup.getFieldError('careJourney', 'eyebrow')}
          onChange={(next) =>
            onFieldChange((prev) => ({ ...prev, eyebrow: next }), 'careJourney.eyebrow')
          }
        />
        <BilingualField
          label={tx('Judul Section', 'Section Headline')}
          fieldId="careJourney.headline"
          value={section.headline}
          localeMode={localeMode}
          error={issueLookup.getFieldError('careJourney', 'headline')}
          onChange={(next) =>
            onFieldChange((prev) => ({ ...prev, headline: next }), 'careJourney.headline')
          }
        />
        <BilingualField
          label={tx('Deskripsi Section', 'Section Description')}
          fieldId="careJourney.description"
          value={section.description}
          multiline
          localeMode={localeMode}
          error={issueLookup.getFieldError('careJourney', 'description')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, description: next }),
              'careJourney.description',
            )
          }
        />
        <BilingualField
          label={tx('Label Tahapan (Default: Tahap)', 'Step Tag Label')}
          fieldId="careJourney.stepLabel"
          value={section.stepLabel ?? { id: '', en: '' }}
          optional
          localeMode={localeMode}
          error={issueLookup.getFieldError('careJourney', 'stepLabel')}
          onChange={(next) =>
            onFieldChange((prev) => ({ ...prev, stepLabel: next }), 'careJourney.stepLabel')
          }
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 sm:p-5">
        <RepeaterList
          title={tx('Tahapan Alur Konseling', 'Care Journey Steps')}
          description={tx(
            '3–5 tahapan memulai sesi dengan foto 16:10 dan hingga 6 poin ringkas per langkah.',
            '3–5 onboarding steps with 16:10 visuals and up to 6 bullet points per step.',
          )}
          items={section.items}
          minItems={LANDING_REPEATER_BOUNDS.careJourney.min}
          maxItems={LANDING_REPEATER_BOUNDS.careJourney.max}
          fieldIdPrefix="careJourney.items"
          addLabel={tx('Tambah Tahap', 'Add Step')}
          getItemSummary={(item) => item.title[isEn ? 'en' : 'id'] || item.id}
          onAdd={() =>
            onCommitChange((prev) => ({
              ...prev,
              items: [
                ...prev.items,
                {
                  id: generateSafeCmsId('journey'),
                  position: prev.items.length,
                  title: { id: 'Tahap Baru', en: 'New Step' },
                  description: {
                    id: 'Penjelasan singkat tahap ini.',
                    en: 'Short description for this step.',
                  },
                },
              ],
            }))
          }
          onDuplicate={(idx) =>
            onCommitChange((prev) => {
              const source = prev.items[idx]
              if (!source || prev.items.length >= LANDING_REPEATER_BOUNDS.careJourney.max) return prev
              const cloned = {
                ...structuredClone(source),
                id: generateSafeCmsId('journey'),
              }
              const nextItems = [...prev.items]
              nextItems.splice(idx + 1, 0, cloned)
              return { ...prev, items: reindexPositions(nextItems) }
            })
          }
          onReorder={(nextItems) =>
            onCommitChange((prev) => ({ ...prev, items: nextItems }))
          }
          onRemove={(_item, idx) =>
            onCommitChange((prev) => ({
              ...prev,
              items: prev.items
                .filter((_, i) => i !== idx)
                .map((item, position) => ({ ...item, position })),
            }))
          }
          renderItem={(item, idx) => {
            const points = item.points ?? []
            return (
              <div className="space-y-4">
                <BilingualField
                  label={tx('Judul Tahap', 'Step Title')}
                  fieldId={`careJourney.items.${idx}.title`}
                  value={item.title}
                  localeMode={localeMode}
                  error={issueLookup.getFieldError('careJourney', `items.${idx}.title`)}
                  onChange={(next) =>
                    onFieldChange(
                      (prev) => ({
                        ...prev,
                        items: prev.items.map((entry, i) =>
                          i === idx ? { ...entry, title: next } : entry,
                        ),
                      }),
                      `careJourney.items.${idx}.title`,
                    )
                  }
                />
                <BilingualField
                  label={tx('Deskripsi Tahap', 'Step Description')}
                  fieldId={`careJourney.items.${idx}.description`}
                  value={item.description}
                  multiline
                  localeMode={localeMode}
                  error={issueLookup.getFieldError('careJourney', `items.${idx}.description`)}
                  onChange={(next) =>
                    onFieldChange(
                      (prev) => ({
                        ...prev,
                        items: prev.items.map((entry, i) =>
                          i === idx ? { ...entry, description: next } : entry,
                        ),
                      }),
                      `careJourney.items.${idx}.description`,
                    )
                  }
                />
                <MediaPickerField
                  label={tx('Gambar Ilustrasi Tahap', 'Step Visual')}
                  fieldId={`careJourney.items.${idx}.media`}
                  value={item.media}
                  localeMode={localeMode}
                  aspectHint="16:10 (800×500)"
                  error={asFieldError(
                    issueLookup.getFieldError('careJourney', `items.${idx}.media`),
                  )}
                  onUpload={(file) =>
                    onUploadMedia(file, {
                      itemPosition: idx,
                      slug: `care-journey-${idx + 1}`,
                      altId: item.media?.alt?.id ?? item.title.id,
                      altEn: item.media?.alt?.en ?? item.title.en,
                    })
                  }
                  onChange={(nextMedia) =>
                    onCommitChange((prev) => ({
                      ...prev,
                      items: prev.items.map((entry, i) => {
                        if (i !== idx) return entry
                        const updated = { ...entry }
                        if (nextMedia) updated.media = nextMedia
                        else delete updated.media
                        return updated
                      }),
                    }))
                  }
                />

                <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {tx('Poin Sorotan Langkah (Opsional, maks. 6)', 'Step Bullet Points (Optional, max 6)')}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1 text-xs"
                      disabled={points.length >= 6}
                      onClick={() =>
                        onCommitChange((prev) => ({
                          ...prev,
                          items: prev.items.map((entry, i) =>
                            i === idx
                              ? {
                                  ...entry,
                                  points: [...(entry.points ?? []), { id: '', en: '' }],
                                }
                              : entry,
                          ),
                        }))
                      }
                    >
                      <Plus className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>{tx('Tambah Poin', 'Add Point')}</span>
                    </Button>
                  </div>

                  {points.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      {tx(
                        'Belum ada poin khusus (menggunakan poin bawaan).',
                        'No custom bullet points yet (uses built-in defaults).',
                      )}
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {points.map((point, pointIdx) => (
                        <div
                          key={`point-${pointIdx}`}
                          className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
                        >
                          <div className="mb-2 flex items-center justify-between">
                            <span className="tabular-nums text-[11px] font-bold text-slate-500">
                              #{pointIdx + 1}
                            </span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-6 px-2 text-rose-600 hover:bg-rose-50"
                              aria-label={tx(`Hapus poin ${pointIdx + 1}`, `Remove point ${pointIdx + 1}`)}
                              onClick={() =>
                                onCommitChange((prev) => ({
                                  ...prev,
                                  items: prev.items.map((entry, i) =>
                                    i === idx
                                      ? {
                                          ...entry,
                                          points: (entry.points ?? []).filter(
                                            (_, p) => p !== pointIdx,
                                          ),
                                        }
                                      : entry,
                                  ),
                                }))
                              }
                            >
                              <Trash2 className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                            </Button>
                          </div>
                          <BilingualField
                            label={tx(`Poin ${pointIdx + 1}`, `Point ${pointIdx + 1}`)}
                            fieldId={`careJourney.items.${idx}.points.${pointIdx}`}
                            value={point}
                            localeMode={localeMode}
                            error={issueLookup.getFieldError(
                              'careJourney',
                              `items.${idx}.points.${pointIdx}`,
                            )}
                            onChange={(nextPoint) =>
                              onFieldChange(
                                (prev) => ({
                                  ...prev,
                                  items: prev.items.map((entry, i) =>
                                    i === idx
                                      ? {
                                          ...entry,
                                          points: (entry.points ?? []).map((p, pIdx) =>
                                            pIdx === pointIdx ? nextPoint : p,
                                          ),
                                        }
                                      : entry,
                                  ),
                                }),
                                `careJourney.items.${idx}.points.${pointIdx}`,
                              )
                            }
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )
          }}
        />
      </div>
    </div>
  )
}
