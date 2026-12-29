import { Link } from 'react-router-dom'
import { ExternalLink, Eye, EyeOff, MessageSquareQuote } from 'lucide-react'
import {
  LANDING_REPEATER_BOUNDS,
  TESTIMONIALS_HOMEPAGE_DEFAULT,
  TESTIMONIALS_HOMEPAGE_MAX,
  generateSafeCmsId,
  testimonialKey,
  type ClientStoriesSection,
} from '@attentiveid/shared'
import { BilingualField, RepeaterList } from '@/components/cms'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useTx } from '@/features/i18n/use-tx'
import { cn } from '@/lib/utils'
import {
  CmsUrlField,
  asFieldError,
  type SectionEditorProps,
} from './SectionToolbar'
import {
  countVisibleClientStories,
  removeClientStoryItem,
  toggleClientStoryVisibility,
  updateClientStoryItemPreservingHidden,
} from './client-stories-helpers'

export function ClientStoriesEditor({
  section,
  localeMode,
  issueLookup,
  onFieldChange,
  onCommitChange,
}: SectionEditorProps<ClientStoriesSection>) {
  const { tx, isEn } = useTx()
  const hiddenKeys = new Set(section.display?.hiddenKeys ?? [])
  const homepageCount = section.display?.homepageCount ?? TESTIMONIALS_HOMEPAGE_DEFAULT
  const visibleItemsCount = countVisibleClientStories(section)

  const toggleItemHidden = (key: string) => {
    onCommitChange((prev) => toggleClientStoryVisibility(prev, key))
  }

  return (
    <div className="space-y-5">
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 sm:p-5">
        <BilingualField
          label={tx('Eyebrow (Label Atas)', 'Eyebrow Label')}
          fieldId="clientStories.eyebrow"
          value={section.eyebrow ?? { id: '', en: '' }}
          optional
          localeMode={localeMode}
          error={issueLookup.getFieldError('clientStories', 'eyebrow')}
          onChange={(next) =>
            onFieldChange((prev) => ({ ...prev, eyebrow: next }), 'clientStories.eyebrow')
          }
        />
        <BilingualField
          label={tx('Judul Section', 'Section Headline')}
          fieldId="clientStories.headline"
          value={section.headline}
          localeMode={localeMode}
          error={issueLookup.getFieldError('clientStories', 'headline')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, headline: next }),
              'clientStories.headline',
            )
          }
        />
        <BilingualField
          label={tx('Deskripsi Section', 'Section Description')}
          fieldId="clientStories.description"
          value={section.description}
          multiline
          localeMode={localeMode}
          error={issueLookup.getFieldError('clientStories', 'description')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, description: next }),
              'clientStories.description',
            )
          }
        />
        <BilingualField
          label={tx('Ajakan Ulasan Klien (Opsional)', 'Review Prompt')}
          fieldId="clientStories.reviewPrompt"
          value={section.reviewPrompt ?? { id: '', en: '' }}
          optional
          multiline
          localeMode={localeMode}
          error={issueLookup.getFieldError('clientStories', 'reviewPrompt')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, reviewPrompt: next }),
              'clientStories.reviewPrompt',
            )
          }
        />
        <div className="grid gap-4 @[34rem]/editor:grid-cols-2">
          <BilingualField
            label={tx('Label Rating Google', 'Google Rating Label')}
            fieldId="clientStories.googleRatingLabel"
            value={section.googleRatingLabel ?? { id: '', en: '' }}
            optional
            localeMode={localeMode}
            error={issueLookup.getFieldError('clientStories', 'googleRatingLabel')}
            onChange={(next) =>
              onFieldChange(
                (prev) => ({ ...prev, googleRatingLabel: next }),
                'clientStories.googleRatingLabel',
              )
            }
          />
          <BilingualField
            label={tx('Label Tombol Google Reviews', 'Google Action Label')}
            fieldId="clientStories.googleActionLabel"
            value={section.googleActionLabel ?? { id: '', en: '' }}
            optional
            localeMode={localeMode}
            error={issueLookup.getFieldError('clientStories', 'googleActionLabel')}
            onChange={(next) =>
              onFieldChange(
                (prev) => ({ ...prev, googleActionLabel: next }),
                'clientStories.googleActionLabel',
              )
            }
          />
        </div>
        <CmsUrlField
          label={tx('URL Google Reviews', 'Google Reviews URL')}
          fieldId="clientStories.googleActionUrl"
          value={section.googleActionUrl ?? ''}
          optional
          error={asFieldError(
            issueLookup.getFieldError('clientStories', 'googleActionUrl'),
          )}
          onChange={(nextUrl) =>
            onFieldChange(
              (prev) => ({ ...prev, googleActionUrl: nextUrl }),
              'clientStories.googleActionUrl',
            )
          }
        />

        <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 @[28rem]/editor:flex-row @[28rem]/editor:items-center @[28rem]/editor:justify-between dark:border-slate-800 dark:bg-slate-900/40">
          <div className="min-w-0 break-words">
            <Label
              htmlFor="client-stories-homepage-count"
              className="text-sm font-medium text-slate-900 dark:text-slate-100"
            >
              {tx('Jumlah Testimoni Tampil di Beranda', 'Testimonials Shown on Homepage')}
            </Label>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tx(
                `Minimal 3, maksimal ${TESTIMONIALS_HOMEPAGE_MAX} testimoni aktif.`,
                `Minimum 3, maximum ${TESTIMONIALS_HOMEPAGE_MAX} active testimonials.`,
              )}
            </p>
          </div>
          <Input
            id="client-stories-homepage-count"
            data-cms-field="clientStories.display.homepageCount"
            type="number"
            min={3}
            max={TESTIMONIALS_HOMEPAGE_MAX}
            value={homepageCount}
            onChange={(e) => {
              const parsed = Number(e.target.value)
              if (Number.isNaN(parsed)) return
              const clamped = Math.min(
                Math.max(Math.round(parsed), 3),
                TESTIMONIALS_HOMEPAGE_MAX,
              )
              onCommitChange((prev) => ({
                ...prev,
                display: {
                  homepageCount: clamped,
                  hiddenKeys: prev.display?.hiddenKeys ?? [],
                },
              }))
            }}
            className="w-24 tabular-nums"
          />
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 @[36rem]/editor:flex-row @[36rem]/editor:flex-wrap @[36rem]/editor:items-center @[36rem]/editor:justify-between dark:border-slate-800 dark:bg-slate-900/40">
        <div className="flex min-w-0 items-start gap-3 @[36rem]/editor:flex-[1_1_16rem]">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-navy-700 dark:border-slate-700 dark:bg-slate-800 dark:text-gold-400">
            <MessageSquareQuote className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="min-w-0 break-words">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {tx('Impor & Kurasi Massal Testimoni', 'Bulk Import & Moderation')}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {tx(
                'Untuk impor CSV atau pengelolaan ratusan ulasan, gunakan halaman Pengelola Testimoni.',
                'Use the dedicated Testimonials Manager for bulk CSV imports and mass curation.',
              )}
            </p>
          </div>
        </div>
        <Link
          to="/dashboard/testimonials"
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <span>{tx('Kelola Semua Testimoni', 'Open Testimonials Manager')}</span>
          <ExternalLink className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 sm:p-5">
        <RepeaterList
          title={tx('Daftar Testimoni Klien', 'Client Testimonials')}
          description={tx(
            'Sembunyikan item tertentu tanpa menghapus permanen atau atur ulang urutan tampil.',
            'Hide individual testimonials without deleting them or reorder display priority.',
          )}
          items={section.items}
          minItems={LANDING_REPEATER_BOUNDS.clientStories.min}
          maxItems={LANDING_REPEATER_BOUNDS.clientStories.max}
          fieldIdPrefix="clientStories.items"
          addLabel={tx('Tambah Testimoni', 'Add Testimonial')}
          getItemSummary={(item) => item.title[isEn ? 'en' : 'id'] || item.id}
          onAdd={() =>
            onCommitChange((prev) => ({
              ...prev,
              items: [
                ...prev.items,
                {
                  id: generateSafeCmsId('story'),
                  position: prev.items.length,
                  title: { id: 'Klien Anonim', en: 'Anonymous Client' },
                  description: {
                    id: 'Pengalaman sesi konseling yang membantu.',
                    en: 'Helpful counseling session experience.',
                  },
                },
              ],
            }))
          }
          onReorder={(nextItems) =>
            onCommitChange((prev) => ({ ...prev, items: nextItems }))
          }
          onRemove={(_item, idx) =>
            onCommitChange((prev) => removeClientStoryItem(prev, idx))
          }
          renderItem={(item, idx) => {
            const key = testimonialKey(item)
            const isHidden = hiddenKeys.has(key)
            const cannotHide =
              !isHidden && visibleItemsCount <= LANDING_REPEATER_BOUNDS.clientStories.min
            return (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={!isHidden}
                    aria-label={tx(
                      `Tampilkan testimoni ${item.title.id}`,
                      `Show testimonial ${item.title.id}`,
                    )}
                    disabled={cannotHide}
                    title={
                      cannotHide
                        ? tx(
                            'Minimal 3 testimoni harus tampil di beranda.',
                            'At least 3 testimonials must stay visible on the homepage.',
                          )
                        : undefined
                    }
                    onClick={() => toggleItemHidden(key)}
                    className={cn(
                      'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 disabled:cursor-not-allowed disabled:opacity-50',
                      !isHidden
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-slate-100 text-slate-600',
                    )}
                  >
                    {!isHidden ? (
                      <Eye className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <EyeOff className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                    )}
                    <span>
                      {!isHidden
                        ? tx('Tampil di Beranda', 'Visible on Homepage')
                        : tx('Disembunyikan', 'Hidden')}
                    </span>
                  </button>
                  <span className="font-mono text-[11px] text-slate-400">
                    key: {key}
                  </span>
                </div>

                <BilingualField
                  label={tx('Nama / Judul Ulasan', 'Reviewer / Story Title')}
                  fieldId={`clientStories.items.${idx}.title`}
                  value={item.title}
                  localeMode={localeMode}
                  error={issueLookup.getFieldError('clientStories', `items.${idx}.title`)}
                  onChange={(next) =>
                    onFieldChange(
                      (prev) =>
                        updateClientStoryItemPreservingHidden(prev, idx, (entry) => ({
                          ...entry,
                          title: next,
                        })),
                      `clientStories.items.${idx}.title`,
                    )
                  }
                />
                <BilingualField
                  label={tx('Kutipan Testimoni', 'Testimonial Quote')}
                  fieldId={`clientStories.items.${idx}.description`}
                  value={item.description}
                  multiline
                  localeMode={localeMode}
                  error={issueLookup.getFieldError(
                    'clientStories',
                    `items.${idx}.description`,
                  )}
                  onChange={(next) =>
                    onFieldChange(
                      (prev) =>
                        updateClientStoryItemPreservingHidden(prev, idx, (entry) => ({
                          ...entry,
                          description: next,
                        })),
                      `clientStories.items.${idx}.description`,
                    )
                  }
                />
              </div>
            )
          }}
        />
      </div>
    </div>
  )
}
