import {
  LANDING_REPEATER_BOUNDS,
  generateSafeCmsId,
  type FrequentlyAskedQuestionsSection,
} from '@attentiveid/shared'
import {
  BilingualField,
  MediaPickerField,
  RepeaterList,
  reindexPositions,
} from '@/components/cms'
import { useTx } from '@/features/i18n/use-tx'
import { asFieldError, type SectionEditorProps } from './SectionToolbar'

export function FaqSectionEditor({
  section,
  localeMode,
  issueLookup,
  onFieldChange,
  onCommitChange,
  onUploadMedia,
}: SectionEditorProps<FrequentlyAskedQuestionsSection>) {
  const { tx, isEn } = useTx()

  return (
    <div className="space-y-5">
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 sm:p-5">
        <BilingualField
          label={tx('Eyebrow (Label Atas)', 'Eyebrow Label')}
          fieldId="frequentlyAskedQuestions.eyebrow"
          value={section.eyebrow ?? { id: '', en: '' }}
          optional
          localeMode={localeMode}
          error={issueLookup.getFieldError('frequentlyAskedQuestions', 'eyebrow')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, eyebrow: next }),
              'frequentlyAskedQuestions.eyebrow',
            )
          }
        />
        <BilingualField
          label={tx('Judul Section', 'Section Headline')}
          fieldId="frequentlyAskedQuestions.headline"
          value={section.headline}
          localeMode={localeMode}
          error={issueLookup.getFieldError('frequentlyAskedQuestions', 'headline')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, headline: next }),
              'frequentlyAskedQuestions.headline',
            )
          }
        />
        <BilingualField
          label={tx('Deskripsi Section', 'Section Description')}
          fieldId="frequentlyAskedQuestions.description"
          value={section.description}
          multiline
          localeMode={localeMode}
          error={issueLookup.getFieldError('frequentlyAskedQuestions', 'description')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, description: next }),
              'frequentlyAskedQuestions.description',
            )
          }
        />
        <MediaPickerField
          label={tx('Foto Ruang Klinik FAQ (Opsional)', 'FAQ Clinic Room Photo (Optional)')}
          fieldId="frequentlyAskedQuestions.media"
          value={section.media}
          localeMode={localeMode}
          aspectHint="4:3 (538×410)"
          error={asFieldError(
            issueLookup.getFieldError('frequentlyAskedQuestions', 'media'),
          )}
          onUpload={(file) =>
            onUploadMedia(file, {
              slug: 'faq-clinic-room',
              altId: section.media?.alt?.id,
              altEn: section.media?.alt?.en,
            })
          }
          onChange={(nextMedia) =>
            onCommitChange((prev) => {
              const updated = { ...prev }
              if (nextMedia) updated.media = nextMedia
              else delete updated.media
              return updated
            })
          }
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 sm:p-5">
        <RepeaterList
          title={tx('Daftar Pertanyaan Umum (FAQ)', 'FAQ Items')}
          description={tx(
            '3–10 pertanyaan umum beserta jawabannya.',
            '3–10 frequently asked questions and answers.',
          )}
          items={section.items}
          minItems={LANDING_REPEATER_BOUNDS.frequentlyAskedQuestions.min}
          maxItems={LANDING_REPEATER_BOUNDS.frequentlyAskedQuestions.max}
          fieldIdPrefix="frequentlyAskedQuestions.items"
          addLabel={tx('Tambah Pertanyaan', 'Add Question')}
          getItemSummary={(item) => item.title[isEn ? 'en' : 'id'] || item.id}
          onAdd={() =>
            onCommitChange((prev) => ({
              ...prev,
              items: [
                ...prev.items,
                {
                  id: generateSafeCmsId('faq'),
                  position: prev.items.length,
                  title: { id: 'Pertanyaan baru?', en: 'New question?' },
                  description: {
                    id: 'Jawaban lengkap untuk pertanyaan ini.',
                    en: 'Clear answer for this question.',
                  },
                },
              ],
            }))
          }
          onDuplicate={(idx) =>
            onCommitChange((prev) => {
              const source = prev.items[idx]
              if (!source || prev.items.length >= LANDING_REPEATER_BOUNDS.frequentlyAskedQuestions.max) return prev
              const cloned = {
                ...structuredClone(source),
                id: generateSafeCmsId('faq'),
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
          renderItem={(item, idx) => (
            <div className="space-y-4">
              <BilingualField
                label={tx('Pertanyaan', 'Question')}
                fieldId={`frequentlyAskedQuestions.items.${idx}.title`}
                value={item.title}
                localeMode={localeMode}
                error={issueLookup.getFieldError(
                  'frequentlyAskedQuestions',
                  `items.${idx}.title`,
                )}
                onChange={(next) =>
                  onFieldChange(
                    (prev) => ({
                      ...prev,
                      items: prev.items.map((entry, i) =>
                        i === idx ? { ...entry, title: next } : entry,
                      ),
                    }),
                    `frequentlyAskedQuestions.items.${idx}.title`,
                  )
                }
              />
              <BilingualField
                label={tx('Jawaban', 'Answer')}
                fieldId={`frequentlyAskedQuestions.items.${idx}.description`}
                value={item.description}
                multiline
                localeMode={localeMode}
                error={issueLookup.getFieldError(
                  'frequentlyAskedQuestions',
                  `items.${idx}.description`,
                )}
                onChange={(next) =>
                  onFieldChange(
                    (prev) => ({
                      ...prev,
                      items: prev.items.map((entry, i) =>
                        i === idx ? { ...entry, description: next } : entry,
                      ),
                    }),
                    `frequentlyAskedQuestions.items.${idx}.description`,
                  )
                }
              />
            </div>
          )}
        />
      </div>
    </div>
  )
}
