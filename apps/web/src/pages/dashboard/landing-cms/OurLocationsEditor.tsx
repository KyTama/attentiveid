import { Eye, EyeOff, Plus, Trash2 } from 'lucide-react'
import {
  OUR_LOCATIONS_BOUNDS,
  generateSafeCmsId,
  type LandingLocationBranch,
  type OurLocationsSection,
} from '@attentiveid/shared'
import {
  BilingualField,
  MediaPickerField,
  RepeaterList,
  reindexPositions,
} from '@/components/cms'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { useTx } from '@/features/i18n/use-tx'
import { cn } from '@/lib/utils'
import {
  CmsUrlField,
  asFieldError,
  type SectionEditorProps,
} from './SectionToolbar'

export function OurLocationsEditor({
  section,
  localeMode,
  issueLookup,
  onFieldChange,
  onCommitChange,
  onUploadMedia,
}: SectionEditorProps<OurLocationsSection>) {
  const { tx, isEn } = useTx()

  const updateBranch = (
    idx: number,
    updater: (branch: LandingLocationBranch) => LandingLocationBranch,
    coalesceKey?: string,
  ) => {
    const apply = (prev: OurLocationsSection): OurLocationsSection => ({
      ...prev,
      branches: prev.branches.map((branch, i) => (i === idx ? updater(branch) : branch)),
    })
    if (coalesceKey) onFieldChange(apply, coalesceKey)
    else onCommitChange(apply)
  }

  return (
    <div className="space-y-5">
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 sm:p-5">
        <BilingualField
          label={tx('Eyebrow (Label Atas)', 'Eyebrow Label')}
          fieldId="ourLocations.eyebrow"
          value={section.eyebrow ?? { id: '', en: '' }}
          optional
          localeMode={localeMode}
          error={issueLookup.getFieldError('ourLocations', 'eyebrow')}
          onChange={(next) =>
            onFieldChange((prev) => ({ ...prev, eyebrow: next }), 'ourLocations.eyebrow')
          }
        />
        <BilingualField
          label={tx('Judul Section', 'Section Headline')}
          fieldId="ourLocations.headline"
          value={section.headline}
          localeMode={localeMode}
          error={issueLookup.getFieldError('ourLocations', 'headline')}
          onChange={(next) =>
            onFieldChange((prev) => ({ ...prev, headline: next }), 'ourLocations.headline')
          }
        />
        <BilingualField
          label={tx('Deskripsi Section', 'Section Description')}
          fieldId="ourLocations.description"
          value={section.description}
          multiline
          localeMode={localeMode}
          error={issueLookup.getFieldError('ourLocations', 'description')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, description: next }),
              'ourLocations.description',
            )
          }
        />
        <div className="grid gap-4 @[34rem]/editor:grid-cols-2">
          <BilingualField
            label={tx('Label Alamat Praktik', 'Address Heading Label')}
            fieldId="ourLocations.addressLabel"
            value={section.addressLabel ?? { id: '', en: '' }}
            optional
            localeMode={localeMode}
            error={issueLookup.getFieldError('ourLocations', 'addressLabel')}
            onChange={(next) =>
              onFieldChange(
                (prev) => ({ ...prev, addressLabel: next }),
                'ourLocations.addressLabel',
              )
            }
          />
          <BilingualField
            label={tx('Label Tautan Google Maps', 'Open Maps Label')}
            fieldId="ourLocations.openMapsLabel"
            value={section.openMapsLabel ?? { id: '', en: '' }}
            optional
            localeMode={localeMode}
            error={issueLookup.getFieldError('ourLocations', 'openMapsLabel')}
            onChange={(next) =>
              onFieldChange(
                (prev) => ({ ...prev, openMapsLabel: next }),
                'ourLocations.openMapsLabel',
              )
            }
          />
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 sm:p-5">
        <RepeaterList
          title={tx('Cabang Klinik (Branches)', 'Clinic Branches')}
          description={tx(
            '1–8 lokasi praktik beserta status operasional, alamat, tautan Maps, dan fasilitas unggulan.',
            '1–8 clinic branches with status, address, Google Maps link, and highlights.',
          )}
          items={section.branches}
          minItems={OUR_LOCATIONS_BOUNDS.branches.min}
          maxItems={OUR_LOCATIONS_BOUNDS.branches.max}
          fieldIdPrefix="ourLocations.branches"
          addLabel={tx('Tambah Cabang', 'Add Branch')}
          getItemSummary={(branch) => branch.name[isEn ? 'en' : 'id'] || branch.id}
          onAdd={() =>
            onCommitChange((prev) => ({
              ...prev,
              branches: [
                ...prev.branches,
                {
                  id: generateSafeCmsId('branch'),
                  position: prev.branches.length,
                  visible: true,
                  status: 'active',
                  badge: { id: 'Cabang Baru', en: 'New Branch' },
                  city: { id: 'Kota', en: 'City' },
                  name: { id: 'Attentive Cabang Baru', en: 'Attentive New Branch' },
                  description: {
                    id: 'Ruang konseling privat yang nyaman dan tenang.',
                    en: 'Comfortable and private counseling space.',
                  },
                  address: { id: 'Alamat cabang baru', en: 'New branch address' },
                  highlights: [
                    { id: 'Konseling Tatap Muka & Online', en: 'In-Person & Online Counseling' },
                  ],
                },
              ],
            }))
          }
          onDuplicate={(idx) =>
            onCommitChange((prev) => {
              const source = prev.branches[idx]
              if (!source || prev.branches.length >= OUR_LOCATIONS_BOUNDS.branches.max) return prev
              const cloned = {
                ...structuredClone(source),
                id: generateSafeCmsId('branch'),
              }
              const nextBranches = [...prev.branches]
              nextBranches.splice(idx + 1, 0, cloned)
              return { ...prev, branches: reindexPositions(nextBranches) }
            })
          }
          onReorder={(nextBranches) =>
            onCommitChange((prev) => ({ ...prev, branches: nextBranches }))
          }
          onRemove={(_branch, idx) =>
            onCommitChange((prev) => ({
              ...prev,
              branches: prev.branches
                .filter((_, i) => i !== idx)
                .map((branch, position) => ({ ...branch, position })),
            }))
          }
          renderItem={(branch, idx) => (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  role="switch"
                  aria-checked={branch.visible !== false}
                  onClick={() =>
                    updateBranch(idx, (b) => ({ ...b, visible: b.visible === false }))
                  }
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500',
                    branch.visible !== false
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-slate-100 text-slate-600',
                  )}
                >
                  {branch.visible !== false ? (
                    <Eye className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <EyeOff className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>{tx('Tampilkan Cabang', 'Show Branch')}</span>
                </button>

                <div className="flex items-center gap-2">
                  <Label
                    htmlFor={`branch-status-${idx}`}
                    className="text-xs font-semibold text-slate-600"
                  >
                    {tx('Status', 'Status')}
                  </Label>
                  <select
                    id={`branch-status-${idx}`}
                    value={branch.status}
                    onChange={(e) =>
                      updateBranch(idx, (b) => ({
                        ...b,
                        status: e.target.value as 'active' | 'opening_soon',
                      }))
                    }
                    className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="active">{tx('Aktif', 'Active')}</option>
                    <option value="opening_soon">{tx('Segera Dibuka', 'Opening Soon')}</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-4 @[34rem]/editor:grid-cols-2">
                <BilingualField
                  label={tx('Badge Cabang', 'Branch Badge')}
                  fieldId={`ourLocations.branches.${idx}.badge`}
                  value={branch.badge}
                  localeMode={localeMode}
                  error={issueLookup.getFieldError('ourLocations', `branches.${idx}.badge`)}
                  onChange={(next) =>
                    updateBranch(
                      idx,
                      (b) => ({ ...b, badge: next }),
                      `ourLocations.branches.${idx}.badge`,
                    )
                  }
                />
                <BilingualField
                  label={tx('Kota / Wilayah', 'City / Region')}
                  fieldId={`ourLocations.branches.${idx}.city`}
                  value={branch.city}
                  localeMode={localeMode}
                  error={issueLookup.getFieldError('ourLocations', `branches.${idx}.city`)}
                  onChange={(next) =>
                    updateBranch(
                      idx,
                      (b) => ({ ...b, city: next }),
                      `ourLocations.branches.${idx}.city`,
                    )
                  }
                />
              </div>

              <BilingualField
                label={tx('Nama Cabang', 'Branch Name')}
                fieldId={`ourLocations.branches.${idx}.name`}
                value={branch.name}
                localeMode={localeMode}
                error={issueLookup.getFieldError('ourLocations', `branches.${idx}.name`)}
                onChange={(next) =>
                  updateBranch(
                    idx,
                    (b) => ({ ...b, name: next }),
                    `ourLocations.branches.${idx}.name`,
                  )
                }
              />

              <BilingualField
                label={tx('Deskripsi Cabang', 'Branch Description')}
                fieldId={`ourLocations.branches.${idx}.description`}
                value={branch.description}
                multiline
                localeMode={localeMode}
                error={issueLookup.getFieldError('ourLocations', `branches.${idx}.description`)}
                onChange={(next) =>
                  updateBranch(
                    idx,
                    (b) => ({ ...b, description: next }),
                    `ourLocations.branches.${idx}.description`,
                  )
                }
              />

              <BilingualField
                label={tx('Alamat Lengkap', 'Full Address')}
                fieldId={`ourLocations.branches.${idx}.address`}
                value={branch.address}
                multiline
                localeMode={localeMode}
                error={issueLookup.getFieldError('ourLocations', `branches.${idx}.address`)}
                onChange={(next) =>
                  updateBranch(
                    idx,
                    (b) => ({ ...b, address: next }),
                    `ourLocations.branches.${idx}.address`,
                  )
                }
              />

              <CmsUrlField
                label={tx('URL Google Maps', 'Google Maps URL')}
                fieldId={`ourLocations.branches.${idx}.mapsUrl`}
                value={branch.mapsUrl ?? ''}
                optional
                error={asFieldError(
                  issueLookup.getFieldError('ourLocations', `branches.${idx}.mapsUrl`),
                )}
                onChange={(nextUrl) =>
                  updateBranch(
                    idx,
                    (b) => ({ ...b, mapsUrl: nextUrl }),
                    `ourLocations.branches.${idx}.mapsUrl`,
                  )
                }
              />

              <div className="grid gap-4 @[34rem]/editor:grid-cols-2">
                <BilingualField
                  label={tx('Label Tombol CTA (Opsional)', 'CTA Label')}
                  fieldId={`ourLocations.branches.${idx}.ctaLabel`}
                  value={branch.ctaLabel ?? { id: '', en: '' }}
                  optional
                  localeMode={localeMode}
                  error={issueLookup.getFieldError('ourLocations', `branches.${idx}.ctaLabel`)}
                  onChange={(next) =>
                    updateBranch(
                      idx,
                      (b) => ({ ...b, ctaLabel: next }),
                      `ourLocations.branches.${idx}.ctaLabel`,
                    )
                  }
                />
                <CmsUrlField
                  label={tx('URL Tombol CTA', 'CTA URL')}
                  fieldId={`ourLocations.branches.${idx}.ctaUrl`}
                  value={branch.ctaUrl ?? ''}
                  optional
                  error={asFieldError(
                    issueLookup.getFieldError('ourLocations', `branches.${idx}.ctaUrl`),
                  )}
                  onChange={(nextUrl) =>
                    updateBranch(
                      idx,
                      (b) => ({ ...b, ctaUrl: nextUrl }),
                      `ourLocations.branches.${idx}.ctaUrl`,
                    )
                  }
                />
              </div>

              <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {tx('Sorotan Fasilitas Cabang (0–6)', 'Branch Highlights (0–6)')}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1 text-xs"
                    disabled={branch.highlights.length >= 6}
                    onClick={() =>
                      updateBranch(idx, (b) => ({
                        ...b,
                        highlights: [...b.highlights, { id: '', en: '' }],
                      }))
                    }
                  >
                    <Plus className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>{tx('Tambah Sorotan', 'Add Highlight')}</span>
                  </Button>
                </div>

                {branch.highlights.length > 0 && (
                  <div className="space-y-2">
                    {branch.highlights.map((hl, hIdx) => (
                      <div
                        key={`hl-${hIdx}`}
                        className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
                      >
                        <div className="mb-2 flex items-center justify-between">
                          <span className="tabular-nums text-[11px] font-bold text-slate-500">
                            #{hIdx + 1}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-6 px-2 text-rose-600 hover:bg-rose-50"
                            aria-label={tx(`Hapus sorotan ${hIdx + 1}`, `Remove highlight ${hIdx + 1}`)}
                            onClick={() =>
                              updateBranch(idx, (b) => ({
                                ...b,
                                highlights: b.highlights.filter((_, i) => i !== hIdx),
                              }))
                            }
                          >
                            <Trash2 className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                          </Button>
                        </div>
                        <BilingualField
                          label={tx(`Sorotan ${hIdx + 1}`, `Highlight ${hIdx + 1}`)}
                          fieldId={`ourLocations.branches.${idx}.highlights.${hIdx}`}
                          value={hl}
                          localeMode={localeMode}
                          error={issueLookup.getFieldError(
                            'ourLocations',
                            `branches.${idx}.highlights.${hIdx}`,
                          )}
                          onChange={(nextHl) =>
                            updateBranch(
                              idx,
                              (b) => ({
                                ...b,
                                highlights: b.highlights.map((entry, i) =>
                                  i === hIdx ? nextHl : entry,
                                ),
                              }),
                              `ourLocations.branches.${idx}.highlights.${hIdx}`,
                            )
                          }
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <MediaPickerField
                label={tx('Foto Cabang', 'Branch Photo')}
                fieldId={`ourLocations.branches.${idx}.media`}
                value={branch.media}
                localeMode={localeMode}
                aspectHint="16:10 (800×500)"
                error={asFieldError(
                  issueLookup.getFieldError('ourLocations', `branches.${idx}.media`),
                )}
                onUpload={(file) =>
                  onUploadMedia(file, {
                    itemPosition: idx,
                    slug: `location-${branch.id}`,
                    altId: branch.media?.alt?.id ?? branch.name.id,
                    altEn: branch.media?.alt?.en ?? branch.name.en,
                  })
                }
                onChange={(nextMedia) =>
                  updateBranch(idx, (b) => {
                    const updated = { ...b }
                    if (nextMedia) updated.media = nextMedia
                    else delete updated.media
                    return updated
                  })
                }
              />
            </div>
          )}
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 sm:p-5">
        <RepeaterList
          title={tx('Strip Jaminan Ruang Klinik (Reassurance)', 'Clinical Space Reassurance Strip')}
          description={tx(
            '1–4 poin kenyamanan & privasi ruang konseling di bagian bawah section lokasi.',
            '1–4 clinical privacy and comfort points at the bottom of the locations section.',
          )}
          items={section.reassurance}
          minItems={OUR_LOCATIONS_BOUNDS.reassurance.min}
          maxItems={OUR_LOCATIONS_BOUNDS.reassurance.max}
          fieldIdPrefix="ourLocations.reassurance"
          addLabel={tx('Tambah Poin Jaminan', 'Add Reassurance Point')}
          getItemSummary={(item) => item.title[isEn ? 'en' : 'id'] || item.id}
          onAdd={() =>
            onCommitChange((prev) => ({
              ...prev,
              reassurance: [
                ...prev.reassurance,
                {
                  id: generateSafeCmsId('reassurance'),
                  position: prev.reassurance.length,
                  title: { id: 'Jaminan Ruang Klinik', en: 'Clinic Space Assurance' },
                  description: {
                    id: 'Standar privasi dan kenyamanan ruang konseling.',
                    en: 'Counseling suite privacy and comfort standard.',
                  },
                },
              ],
            }))
          }
          onDuplicate={(idx) =>
            onCommitChange((prev) => {
              const source = prev.reassurance[idx]
              if (!source || prev.reassurance.length >= OUR_LOCATIONS_BOUNDS.reassurance.max) return prev
              const cloned = {
                ...structuredClone(source),
                id: generateSafeCmsId('reassurance'),
              }
              const nextReassurance = [...prev.reassurance]
              nextReassurance.splice(idx + 1, 0, cloned)
              return { ...prev, reassurance: reindexPositions(nextReassurance) }
            })
          }
          onReorder={(nextItems) =>
            onCommitChange((prev) => ({ ...prev, reassurance: nextItems }))
          }
          onRemove={(_item, idx) =>
            onCommitChange((prev) => ({
              ...prev,
              reassurance: prev.reassurance
                .filter((_, i) => i !== idx)
                .map((item, position) => ({ ...item, position })),
            }))
          }
          renderItem={(item, idx) => (
            <div className="space-y-4">
              <BilingualField
                label={tx('Judul Poin', 'Point Title')}
                fieldId={`ourLocations.reassurance.${idx}.title`}
                value={item.title}
                localeMode={localeMode}
                error={issueLookup.getFieldError('ourLocations', `reassurance.${idx}.title`)}
                onChange={(next) =>
                  onFieldChange(
                    (prev) => ({
                      ...prev,
                      reassurance: prev.reassurance.map((entry, i) =>
                        i === idx ? { ...entry, title: next } : entry,
                      ),
                    }),
                    `ourLocations.reassurance.${idx}.title`,
                  )
                }
              />
              <BilingualField
                label={tx('Deskripsi Poin', 'Point Description')}
                fieldId={`ourLocations.reassurance.${idx}.description`}
                value={item.description}
                multiline
                localeMode={localeMode}
                error={issueLookup.getFieldError(
                  'ourLocations',
                  `reassurance.${idx}.description`,
                )}
                onChange={(next) =>
                  onFieldChange(
                    (prev) => ({
                      ...prev,
                      reassurance: prev.reassurance.map((entry, i) =>
                        i === idx ? { ...entry, description: next } : entry,
                      ),
                    }),
                    `ourLocations.reassurance.${idx}.description`,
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
