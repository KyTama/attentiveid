import { Plus, RotateCcw, Trash2 } from 'lucide-react'
import type { ConsultationReassuranceSection, LocalizedText } from '@attentiveid/shared'
import { BilingualField, MediaPickerField } from '@/components/cms'
import { Button } from '@/components/ui/button'
import { useTx } from '@/features/i18n/use-tx'
import {
  CmsUrlField,
  asFieldError,
  type SectionEditorProps,
} from './SectionToolbar'

const DEFAULT_INCLUDED_POINTS: LocalizedText[] = [
  { id: 'Sesi konseling privat 60 menit bersama psikolog berizin SIP', en: '60-minute private counseling session with a licensed psychologist' },
  { id: 'Pilihan konsultasi online (video call aman) atau tatap muka', en: 'Choice of secure online video call or in-person clinic visit' },
  { id: 'Rencana pendampingan terstruktur sesuai kebutuhanmu', en: 'Structured care plan tailored to your goals and pace' },
]

export function ConsultationReassuranceEditor({
  section,
  localeMode,
  issueLookup,
  onFieldChange,
  onCommitChange,
  onUploadMedia,
}: SectionEditorProps<ConsultationReassuranceSection>) {
  const { tx } = useTx()
  const includedList = section.included

  return (
    <div className="space-y-5">
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 sm:p-5">
        <BilingualField
          label={tx('Eyebrow (Label Atas)', 'Eyebrow Label')}
          fieldId="consultationReassurance.eyebrow"
          value={section.eyebrow ?? { id: '', en: '' }}
          optional
          localeMode={localeMode}
          error={issueLookup.getFieldError('consultationReassurance', 'eyebrow')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, eyebrow: next }),
              'consultationReassurance.eyebrow',
            )
          }
        />
        <BilingualField
          label={tx('Judul Section', 'Section Headline')}
          fieldId="consultationReassurance.headline"
          value={section.headline}
          localeMode={localeMode}
          error={issueLookup.getFieldError('consultationReassurance', 'headline')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, headline: next }),
              'consultationReassurance.headline',
            )
          }
        />
        <BilingualField
          label={tx('Deskripsi Section', 'Section Description')}
          fieldId="consultationReassurance.description"
          value={section.description}
          multiline
          localeMode={localeMode}
          error={issueLookup.getFieldError('consultationReassurance', 'description')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, description: next }),
              'consultationReassurance.description',
            )
          }
        />
      </div>

      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 sm:p-5">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {tx('Kartu Biaya & Reservasi', 'Pricing & Booking Card')}
        </h3>
        <BilingualField
          label={tx('Label Jenis Sesi', 'Session Type Label')}
          fieldId="consultationReassurance.sessionLabel"
          value={section.sessionLabel}
          localeMode={localeMode}
          error={issueLookup.getFieldError('consultationReassurance', 'sessionLabel')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, sessionLabel: next }),
              'consultationReassurance.sessionLabel',
            )
          }
        />
        <div className="grid gap-4 @[34rem]/editor:grid-cols-2">
          <BilingualField
            label={tx('Nominal Biaya', 'Session Price')}
            fieldId="consultationReassurance.price"
            value={section.price}
            localeMode={localeMode}
            error={issueLookup.getFieldError('consultationReassurance', 'price')}
            onChange={(next) =>
              onFieldChange(
                (prev) => ({ ...prev, price: next }),
                'consultationReassurance.price',
              )
            }
          />
          <BilingualField
            label={tx('Satuan Biaya', 'Price Unit')}
            fieldId="consultationReassurance.priceUnit"
            value={section.priceUnit}
            localeMode={localeMode}
            error={issueLookup.getFieldError('consultationReassurance', 'priceUnit')}
            onChange={(next) =>
              onFieldChange(
                (prev) => ({ ...prev, priceUnit: next }),
                'consultationReassurance.priceUnit',
              )
            }
          />
        </div>
        <BilingualField
          label={tx('Teks Tombol Reservasi', 'Primary CTA Label')}
          fieldId="consultationReassurance.primaryCta"
          value={section.primaryCta}
          localeMode={localeMode}
          error={issueLookup.getFieldError('consultationReassurance', 'primaryCta')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, primaryCta: next }),
              'consultationReassurance.primaryCta',
            )
          }
        />
        <CmsUrlField
          label={tx('URL Tombol Reservasi', 'Primary CTA URL')}
          fieldId="consultationReassurance.primaryCtaUrl"
          value={section.primaryCtaUrl ?? ''}
          optional
          error={asFieldError(
            issueLookup.getFieldError('consultationReassurance', 'primaryCtaUrl'),
          )}
          onChange={(nextUrl) =>
            onFieldChange(
              (prev) => ({ ...prev, primaryCtaUrl: nextUrl }),
              'consultationReassurance.primaryCtaUrl',
            )
          }
        />

        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {tx('Poin Fasilitas Termasuk (Opsional, 1–8)', 'Included Benefits (Optional, 1–8)')}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {tx(
                  'Sesuaikan daftar checklist fasilitas di kartu biaya, atau biarkan bawaan.',
                  'Customize the checklist inside the pricing card, or keep built-in defaults.',
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {includedList ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={includedList.length >= 8}
                    onClick={() =>
                      onCommitChange((prev) => ({
                        ...prev,
                        included: [...(prev.included ?? []), { id: '', en: '' }],
                      }))
                    }
                  >
                    <Plus className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>{tx('Tambah Poin', 'Add Point')}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      onCommitChange((prev) => {
                        const next = { ...prev }
                        delete next.included
                        return next
                      })
                    }
                  >
                    <RotateCcw className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>{tx('Gunakan Bawaan', 'Use Defaults')}</span>
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    onCommitChange((prev) => ({
                      ...prev,
                      included: structuredClone(DEFAULT_INCLUDED_POINTS),
                    }))
                  }
                >
                  <Plus className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>{tx('Sesuaikan Poin Termasuk', 'Customize Included Points')}</span>
                </Button>
              )}
            </div>
          </div>

          {includedList && includedList.length > 0 && (
            <div className="space-y-2.5">
              {includedList.map((point, idx) => (
                <div
                  key={`included-${idx}`}
                  className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="tabular-nums text-xs font-bold text-slate-500">
                      #{idx + 1}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-rose-600 hover:bg-rose-50"
                      disabled={includedList.length <= 1}
                      aria-label={tx(`Hapus poin ${idx + 1}`, `Remove point ${idx + 1}`)}
                      onClick={() =>
                        onCommitChange((prev) => ({
                          ...prev,
                          included: (prev.included ?? []).filter((_, i) => i !== idx),
                        }))
                      }
                    >
                      <Trash2 className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </Button>
                  </div>
                  <BilingualField
                    label={tx(`Poin Termasuk ${idx + 1}`, `Included Item ${idx + 1}`)}
                    fieldId={`consultationReassurance.included.${idx}`}
                    value={point}
                    localeMode={localeMode}
                    error={issueLookup.getFieldError(
                      'consultationReassurance',
                      `included.${idx}`,
                    )}
                    onChange={(next) =>
                      onFieldChange(
                        (prev) => ({
                          ...prev,
                          included: (prev.included ?? []).map((entry, i) =>
                            i === idx ? next : entry,
                          ),
                        }),
                        `consultationReassurance.included.${idx}`,
                      )
                    }
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 sm:p-5">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {tx('Info Sesi Daring, Tatap Muka & Foto Sesi', 'Online, In-Person & Photo Details')}
        </h3>
        <BilingualField
          label={tx('Judul Sesi Online', 'Online Session Title')}
          fieldId="consultationReassurance.onlineTitle"
          value={section.onlineTitle ?? { id: '', en: '' }}
          optional
          localeMode={localeMode}
          error={issueLookup.getFieldError('consultationReassurance', 'onlineTitle')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, onlineTitle: next }),
              'consultationReassurance.onlineTitle',
            )
          }
        />
        <BilingualField
          label={tx('Deskripsi Sesi Online', 'Online Session Description')}
          fieldId="consultationReassurance.onlineDescription"
          value={section.onlineDescription ?? { id: '', en: '' }}
          optional
          multiline
          localeMode={localeMode}
          error={issueLookup.getFieldError('consultationReassurance', 'onlineDescription')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, onlineDescription: next }),
              'consultationReassurance.onlineDescription',
            )
          }
        />
        <BilingualField
          label={tx('Judul Sesi Tatap Muka', 'In-Person Session Title')}
          fieldId="consultationReassurance.offlineTitle"
          value={section.offlineTitle ?? { id: '', en: '' }}
          optional
          localeMode={localeMode}
          error={issueLookup.getFieldError('consultationReassurance', 'offlineTitle')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, offlineTitle: next }),
              'consultationReassurance.offlineTitle',
            )
          }
        />
        <BilingualField
          label={tx('Deskripsi Sesi Tatap Muka', 'In-Person Session Description')}
          fieldId="consultationReassurance.offlineDescription"
          value={section.offlineDescription ?? { id: '', en: '' }}
          optional
          multiline
          localeMode={localeMode}
          error={issueLookup.getFieldError('consultationReassurance', 'offlineDescription')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, offlineDescription: next }),
              'consultationReassurance.offlineDescription',
            )
          }
        />
        <MediaPickerField
          label={tx('Foto Sesi Konseling', 'Consultation Session Photo')}
          fieldId="consultationReassurance.media"
          value={section.media}
          localeMode={localeMode}
          aspectHint="Portrait (919×1431)"
          error={asFieldError(
            issueLookup.getFieldError('consultationReassurance', 'media'),
          )}
          onUpload={(file) =>
            onUploadMedia(file, {
              slug: 'consultation-reassurance',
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
        <BilingualField
          label={tx('Keterangan Foto (Caption)', 'Photo Caption')}
          fieldId="consultationReassurance.imageCaption"
          value={section.imageCaption ?? { id: '', en: '' }}
          optional
          localeMode={localeMode}
          error={issueLookup.getFieldError('consultationReassurance', 'imageCaption')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, imageCaption: next }),
              'consultationReassurance.imageCaption',
            )
          }
        />
      </div>
    </div>
  )
}
