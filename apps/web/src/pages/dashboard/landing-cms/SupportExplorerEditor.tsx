import {
  LANDING_REPEATER_BOUNDS,
  generateSafeCmsId,
  type SupportExplorerSection,
} from '@attentiveid/shared'
import {
  BilingualField,
  MediaPickerField,
  RepeaterList,
  reindexPositions,
} from '@/components/cms'
import { useTx } from '@/features/i18n/use-tx'
import {
  CmsUrlField,
  asFieldError,
  type SectionEditorProps,
} from './SectionToolbar'

export function SupportExplorerEditor({
  section,
  localeMode,
  issueLookup,
  onFieldChange,
  onCommitChange,
  onUploadMedia,
}: SectionEditorProps<SupportExplorerSection>) {
  const { tx, isEn } = useTx()

  return (
    <div className="space-y-5">
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 sm:p-5">
        <BilingualField
          label={tx('Eyebrow (Label Atas)', 'Eyebrow Label')}
          fieldId="supportExplorer.eyebrow"
          value={section.eyebrow ?? { id: '', en: '' }}
          optional
          localeMode={localeMode}
          error={issueLookup.getFieldError('supportExplorer', 'eyebrow')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, eyebrow: next }),
              'supportExplorer.eyebrow',
            )
          }
        />
        <BilingualField
          label={tx('Judul Section', 'Section Headline')}
          fieldId="supportExplorer.headline"
          value={section.headline}
          localeMode={localeMode}
          error={issueLookup.getFieldError('supportExplorer', 'headline')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, headline: next }),
              'supportExplorer.headline',
            )
          }
        />
        <BilingualField
          label={tx('Deskripsi Section', 'Section Description')}
          fieldId="supportExplorer.description"
          value={section.description}
          multiline
          localeMode={localeMode}
          error={issueLookup.getFieldError('supportExplorer', 'description')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, description: next }),
              'supportExplorer.description',
            )
          }
        />
        <BilingualField
          label={tx('Label Tautan Kartu (Default: Lihat Detail)', 'Card Action Label')}
          fieldId="supportExplorer.actionLabel"
          value={section.actionLabel ?? { id: '', en: '' }}
          optional
          localeMode={localeMode}
          error={issueLookup.getFieldError('supportExplorer', 'actionLabel')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, actionLabel: next }),
              'supportExplorer.actionLabel',
            )
          }
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 sm:p-5">
        <RepeaterList
          title={tx('Kartu Area Dukungan', 'Support Area Cards')}
          description={tx(
            '3–6 kartu area layanan psikologi beserta tautan dan ilustrasi 4:3.',
            '3–6 psychology support area cards with action URLs and 4:3 illustrations.',
          )}
          items={section.items}
          minItems={LANDING_REPEATER_BOUNDS.supportExplorer.min}
          maxItems={LANDING_REPEATER_BOUNDS.supportExplorer.max}
          fieldIdPrefix="supportExplorer.items"
          addLabel={tx('Tambah Area Layanan', 'Add Support Area')}
          getItemSummary={(item) => item.title[isEn ? 'en' : 'id'] || item.id}
          onAdd={() =>
            onCommitChange((prev) => ({
              ...prev,
              items: [
                ...prev.items,
                {
                  id: generateSafeCmsId('support'),
                  position: prev.items.length,
                  title: { id: 'Area Layanan Baru', en: 'New Support Area' },
                  description: {
                    id: 'Penjelasan singkat fokus pendampingan.',
                    en: 'Short description of the care focus.',
                  },
                },
              ],
            }))
          }
          onDuplicate={(idx) =>
            onCommitChange((prev) => {
              const source = prev.items[idx]
              if (!source || prev.items.length >= LANDING_REPEATER_BOUNDS.supportExplorer.max) return prev
              const cloned = {
                ...structuredClone(source),
                id: generateSafeCmsId('support'),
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
                label={tx('Judul Area', 'Area Title')}
                fieldId={`supportExplorer.items.${idx}.title`}
                value={item.title}
                localeMode={localeMode}
                error={issueLookup.getFieldError('supportExplorer', `items.${idx}.title`)}
                onChange={(next) =>
                  onFieldChange(
                    (prev) => ({
                      ...prev,
                      items: prev.items.map((entry, i) =>
                        i === idx ? { ...entry, title: next } : entry,
                      ),
                    }),
                    `supportExplorer.items.${idx}.title`,
                  )
                }
              />
              <BilingualField
                label={tx('Deskripsi Area', 'Area Description')}
                fieldId={`supportExplorer.items.${idx}.description`}
                value={item.description}
                multiline
                localeMode={localeMode}
                error={issueLookup.getFieldError(
                  'supportExplorer',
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
                    `supportExplorer.items.${idx}.description`,
                  )
                }
              />
              <CmsUrlField
                label={tx('URL Detail Layanan', 'Service Detail URL')}
                fieldId={`supportExplorer.items.${idx}.actionUrl`}
                value={item.actionUrl ?? ''}
                optional
                error={asFieldError(
                  issueLookup.getFieldError('supportExplorer', `items.${idx}.actionUrl`),
                )}
                onChange={(nextUrl) =>
                  onFieldChange(
                    (prev) => ({
                      ...prev,
                      items: prev.items.map((entry, i) =>
                        i === idx ? { ...entry, actionUrl: nextUrl } : entry,
                      ),
                    }),
                    `supportExplorer.items.${idx}.actionUrl`,
                  )
                }
              />
              <MediaPickerField
                label={tx('Ilustrasi Kartu', 'Card Illustration')}
                fieldId={`supportExplorer.items.${idx}.media`}
                value={item.media}
                localeMode={localeMode}
                aspectHint="4:3 (600×400)"
                error={asFieldError(
                  issueLookup.getFieldError('supportExplorer', `items.${idx}.media`),
                )}
                onUpload={(file) =>
                  onUploadMedia(file, {
                    itemPosition: idx,
                    slug: `support-area-${idx + 1}`,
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
