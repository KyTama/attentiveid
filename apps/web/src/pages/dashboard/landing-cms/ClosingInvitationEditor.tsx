import type { ClosingInvitationSection } from '@attentiveid/shared'
import { BilingualField, MediaPickerField } from '@/components/cms'
import { useTx } from '@/features/i18n/use-tx'
import {
  CmsUrlField,
  asFieldError,
  type SectionEditorProps,
} from './SectionToolbar'

export function ClosingInvitationEditor({
  section,
  localeMode,
  issueLookup,
  onFieldChange,
  onCommitChange,
  onUploadMedia,
}: SectionEditorProps<ClosingInvitationSection>) {
  const { tx } = useTx()

  return (
    <div className="space-y-5">
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 sm:p-5">
        <BilingualField
          label={tx('Eyebrow (Label Atas)', 'Eyebrow Label')}
          fieldId="closingInvitation.eyebrow"
          value={section.eyebrow ?? { id: '', en: '' }}
          optional
          localeMode={localeMode}
          error={issueLookup.getFieldError('closingInvitation', 'eyebrow')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, eyebrow: next }),
              'closingInvitation.eyebrow',
            )
          }
        />
        <BilingualField
          label={tx('Judul Ajakan Penutup', 'Closing Headline')}
          fieldId="closingInvitation.headline"
          value={section.headline}
          localeMode={localeMode}
          error={issueLookup.getFieldError('closingInvitation', 'headline')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, headline: next }),
              'closingInvitation.headline',
            )
          }
        />
        <BilingualField
          label={tx('Deskripsi Penutup', 'Closing Description')}
          fieldId="closingInvitation.description"
          value={section.description}
          multiline
          localeMode={localeMode}
          error={issueLookup.getFieldError('closingInvitation', 'description')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, description: next }),
              'closingInvitation.description',
            )
          }
        />
      </div>

      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 sm:p-5">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {tx('Tombol Aksi & Kontak', 'Action Buttons & Contact')}
        </h3>

        <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/40">
          <BilingualField
            label={tx('Teks Tombol Booking (Opsional)', 'Booking CTA Label')}
            fieldId="closingInvitation.bookingCta"
            value={section.bookingCta ?? { id: '', en: '' }}
            optional
            localeMode={localeMode}
            error={issueLookup.getFieldError('closingInvitation', 'bookingCta')}
            onChange={(next) =>
              onFieldChange(
                (prev) => ({ ...prev, bookingCta: next }),
                'closingInvitation.bookingCta',
              )
            }
          />
          <CmsUrlField
            label={tx('URL Tombol Booking', 'Booking CTA URL')}
            fieldId="closingInvitation.bookingCtaUrl"
            value={section.bookingCtaUrl ?? ''}
            optional
            error={asFieldError(
              issueLookup.getFieldError('closingInvitation', 'bookingCtaUrl'),
            )}
            onChange={(nextUrl) =>
              onFieldChange(
                (prev) => ({ ...prev, bookingCtaUrl: nextUrl }),
                'closingInvitation.bookingCtaUrl',
              )
            }
          />
        </div>

        <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/40">
          <BilingualField
            label={tx('Teks Tombol Utama (Lihat Psikolog)', 'Primary CTA Label')}
            fieldId="closingInvitation.primaryCta"
            value={section.primaryCta}
            localeMode={localeMode}
            error={issueLookup.getFieldError('closingInvitation', 'primaryCta')}
            onChange={(next) =>
              onFieldChange(
                (prev) => ({ ...prev, primaryCta: next }),
                'closingInvitation.primaryCta',
              )
            }
          />
          <CmsUrlField
            label={tx('URL Tombol Utama', 'Primary CTA URL')}
            fieldId="closingInvitation.primaryCtaUrl"
            value={section.primaryCtaUrl ?? ''}
            optional
            error={asFieldError(
              issueLookup.getFieldError('closingInvitation', 'primaryCtaUrl'),
            )}
            onChange={(nextUrl) =>
              onFieldChange(
                (prev) => ({ ...prev, primaryCtaUrl: nextUrl }),
                'closingInvitation.primaryCtaUrl',
              )
            }
          />
        </div>

        <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/40">
          <BilingualField
            label={tx('Label Tombol Kontak / WhatsApp', 'Contact / WhatsApp Label')}
            fieldId="closingInvitation.contact"
            value={section.contact}
            localeMode={localeMode}
            error={issueLookup.getFieldError('closingInvitation', 'contact')}
            onChange={(next) =>
              onFieldChange(
                (prev) => ({ ...prev, contact: next }),
                'closingInvitation.contact',
              )
            }
          />
          <CmsUrlField
            label={tx('URL Kontak / WhatsApp', 'Contact / WhatsApp URL')}
            fieldId="closingInvitation.contactUrl"
            value={section.contactUrl ?? ''}
            optional
            error={asFieldError(
              issueLookup.getFieldError('closingInvitation', 'contactUrl'),
            )}
            onChange={(nextUrl) =>
              onFieldChange(
                (prev) => ({ ...prev, contactUrl: nextUrl }),
                'closingInvitation.contactUrl',
              )
            }
          />
        </div>

        <MediaPickerField
          label={tx('Gambar Banner Penutup (Opsional)', 'Closing Banner Image (Optional)')}
          fieldId="closingInvitation.media"
          value={section.media}
          localeMode={localeMode}
          aspectHint="16:9 (680×614)"
          error={asFieldError(
            issueLookup.getFieldError('closingInvitation', 'media'),
          )}
          onUpload={(file) =>
            onUploadMedia(file, {
              slug: 'closing-invitation',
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
    </div>
  )
}
