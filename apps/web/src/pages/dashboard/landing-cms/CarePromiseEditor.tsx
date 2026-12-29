import {
  LANDING_REPEATER_BOUNDS,
  generateSafeCmsId,
  type CarePromiseSection,
} from '@attentiveid/shared'
import {
  BilingualField,
  MediaPickerField,
  RepeaterList,
  reindexPositions,
} from '@/components/cms'
import { useTx } from '@/features/i18n/use-tx'
import { asFieldError, type SectionEditorProps } from './SectionToolbar'

export function CarePromiseEditor({
  section,
  localeMode,
  issueLookup,
  onFieldChange,
  onCommitChange,
  onUploadMedia,
}: SectionEditorProps<CarePromiseSection>) {
  const { tx, isEn } = useTx()

  return (
    <div className="space-y-5">
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 sm:p-5">
        <BilingualField
          label={tx('Eyebrow (Label Atas)', 'Eyebrow Label')}
          fieldId="carePromise.eyebrow"
          value={section.eyebrow ?? { id: '', en: '' }}
          optional
          localeMode={localeMode}
          error={issueLookup.getFieldError('carePromise', 'eyebrow')}
          onChange={(next) =>
            onFieldChange((prev) => ({ ...prev, eyebrow: next }), 'carePromise.eyebrow')
          }
        />
        <BilingualField
          label={tx('Judul Section', 'Section Headline')}
          fieldId="carePromise.headline"
          value={section.headline}
          localeMode={localeMode}
          error={issueLookup.getFieldError('carePromise', 'headline')}
          onChange={(next) =>
            onFieldChange((prev) => ({ ...prev, headline: next }), 'carePromise.headline')
          }
        />
        <BilingualField
          label={tx('Deskripsi Section', 'Section Description')}
          fieldId="carePromise.description"
          value={section.description}
          multiline
          localeMode={localeMode}
          error={issueLookup.getFieldError('carePromise', 'description')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, description: next }),
              'carePromise.description',
            )
          }
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 sm:p-5">
        <RepeaterList
          title={tx('Pilar Komitmen Layanan', 'Care Promise Pillars')}
          description={tx(
            '3–4 pilar nilai klinis dan etika layanan dengan ikon opsional.',
            '3–4 clinical value pillars with optional custom icons.',
          )}
          items={section.items}
          minItems={LANDING_REPEATER_BOUNDS.carePromise.min}
          maxItems={LANDING_REPEATER_BOUNDS.carePromise.max}
          fieldIdPrefix="carePromise.items"
          addLabel={tx('Tambah Pilar', 'Add Pillar')}
          getItemSummary={(item) => item.title[isEn ? 'en' : 'id'] || item.id}
          onAdd={() =>
            onCommitChange((prev) => ({
              ...prev,
              items: [
                ...prev.items,
                {
                  id: generateSafeCmsId('promise'),
                  position: prev.items.length,
                  title: { id: 'Komitmen Baru', en: 'New Commitment' },
                  description: {
                    id: 'Penjelasan komitmen layanan.',
                    en: 'Commitment description.',
                  },
                },
              ],
            }))
          }
          onDuplicate={(idx) =>
            onCommitChange((prev) => {
              const source = prev.items[idx]
              if (!source || prev.items.length >= LANDING_REPEATER_BOUNDS.carePromise.max) return prev
              const cloned = {
                ...structuredClone(source),
                id: generateSafeCmsId('promise'),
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
                label={tx('Judul Pilar', 'Pillar Title')}
                fieldId={`carePromise.items.${idx}.title`}
                value={item.title}
                localeMode={localeMode}
                error={issueLookup.getFieldError('carePromise', `items.${idx}.title`)}
                onChange={(next) =>
                  onFieldChange(
                    (prev) => ({
                      ...prev,
                      items: prev.items.map((entry, i) =>
                        i === idx ? { ...entry, title: next } : entry,
                      ),
                    }),
                    `carePromise.items.${idx}.title`,
                  )
                }
              />
              <BilingualField
                label={tx('Deskripsi Pilar', 'Pillar Description')}
                fieldId={`carePromise.items.${idx}.description`}
                value={item.description}
                multiline
                localeMode={localeMode}
                error={issueLookup.getFieldError('carePromise', `items.${idx}.description`)}
                onChange={(next) =>
                  onFieldChange(
                    (prev) => ({
                      ...prev,
                      items: prev.items.map((entry, i) =>
                        i === idx ? { ...entry, description: next } : entry,
                      ),
                    }),
                    `carePromise.items.${idx}.description`,
                  )
                }
              />
              <MediaPickerField
                label={tx('Ikon / Gambar Pilar (Opsional)', 'Pillar Icon / Image (Optional)')}
                fieldId={`carePromise.items.${idx}.media`}
                value={item.media}
                localeMode={localeMode}
                aspectHint="1:1 (64×64)"
                error={asFieldError(
                  issueLookup.getFieldError('carePromise', `items.${idx}.media`),
                )}
                onUpload={(file) =>
                  onUploadMedia(file, {
                    itemPosition: idx,
                    slug: `care-promise-${idx + 1}`,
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
            </div>
          )}
        />
      </div>
    </div>
  )
}
