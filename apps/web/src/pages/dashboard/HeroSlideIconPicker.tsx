import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown, Search, X } from 'lucide-react'
import { HERO_SLIDE_ICONS, type HeroSlideIcon } from '@attentiveid/shared'
import {
  HERO_SLIDE_ICON_COMPONENTS,
  HERO_SLIDE_ICON_LABELS,
} from '@/features/content/hero-slide-icons'

const PICKER_SPRING = { type: 'spring', stiffness: 400, damping: 30 } as const

interface HeroSlideIconPickerProps {
  label: string
  ariaLabel: string
  value: HeroSlideIcon
  onChange: (icon: HeroSlideIcon) => void
}

export function HeroSlideIconPicker({
  label,
  ariaLabel,
  value,
  onChange,
}: HeroSlideIconPickerProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const SelectedIcon = value !== 'none' ? HERO_SLIDE_ICON_COMPONENTS[value] : null
  const selectedMeta = HERO_SLIDE_ICON_LABELS[value]

  const filteredIcons = useMemo(() => {
    const trimmed = query.trim().toLowerCase()
    if (!trimmed) return HERO_SLIDE_ICONS
    return HERO_SLIDE_ICONS.filter((iconKey) => {
      const meta = HERO_SLIDE_ICON_LABELS[iconKey]
      return (
        iconKey.includes(trimmed) ||
        meta.id.toLowerCase().includes(trimmed) ||
        meta.en.toLowerCase().includes(trimmed) ||
        meta.keywords.toLowerCase().includes(trimmed)
      )
    })
  }, [query])

  useEffect(() => {
    if (!open) return
    searchRef.current?.focus()
    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  return (
    <div ref={containerRef} className="relative space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-700">{label}</span>

        <button
          type="button"
          aria-label={ariaLabel}
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-white focus:outline-none focus:ring-2 focus:ring-gold-500 cursor-pointer"
        >
          <span className="grid size-6 place-items-center rounded-md border border-amber-200 bg-amber-50 text-[#C08A2C]">
            {SelectedIcon ? (
              <SelectedIcon className="size-3.5" aria-hidden="true" />
            ) : (
              <span className="text-[10px] font-bold text-slate-400">—</span>
            )}
          </span>
          <span>{selectedMeta.id}</span>
          <ChevronDown
            className={`size-3.5 text-slate-500 ${open ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={PICKER_SPRING}
            className="rounded-xl border border-slate-200 bg-white p-3 shadow-lg space-y-2.5"
          >
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
              <Search className="size-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari ikon... (cth: waktu, tes, otak, kucing, online)"
                aria-label={`Cari ${label.toLowerCase()}`}
                className="w-full bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Hapus pencarian ikon"
                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>
                {filteredIcons.length} dari {HERO_SLIDE_ICONS.length} ikon
              </span>
              <span className="truncate font-medium text-slate-600">
                Terpilih: {selectedMeta.id}
              </span>
            </div>

            {filteredIcons.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                Ikon tidak ditemukan untuk &ldquo;{query}&rdquo;.
              </p>
            ) : (
              <div className="grid max-h-52 grid-cols-6 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-8">
                {filteredIcons.map((iconKey) => {
                  const IconComp = iconKey !== 'none' ? HERO_SLIDE_ICON_COMPONENTS[iconKey] : null
                  const meta = HERO_SLIDE_ICON_LABELS[iconKey]
                  const isSelected = value === iconKey
                  return (
                    <motion.button
                      key={iconKey}
                      type="button"
                      whileHover={{ scale: 1.06 }}
                      whileTap={{ scale: 0.94 }}
                      transition={PICKER_SPRING}
                      title={`${meta.id} (${meta.en})`}
                      aria-label={meta.id}
                      aria-pressed={isSelected}
                      onClick={() => {
                        onChange(iconKey)
                        setOpen(false)
                        setQuery('')
                      }}
                      className={`flex flex-col items-center justify-center rounded-lg border p-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 ${
                        isSelected
                          ? 'border-[#132B3A] bg-[#132B3A] text-amber-300 ring-2 ring-amber-400/70'
                          : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-amber-300 hover:bg-amber-50/60 hover:text-[#14284B]'
                      }`}
                    >
                      {IconComp ? (
                        <IconComp className="size-4" aria-hidden="true" />
                      ) : (
                        <span className="text-[11px] font-bold leading-none">—</span>
                      )}
                    </motion.button>
                  )
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
