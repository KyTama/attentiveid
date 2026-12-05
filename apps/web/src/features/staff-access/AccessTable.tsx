import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, Lock } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  ACCESS_ACTIONS,
  ACCESS_MODULES,
  ACCESS_TREE,
  hasAccess,
  isAccessGroup,
  isGrantable,
  setPermission,
  type AccessAction,
  type AccessModule,
  type AccessNode,
  type Permissions,
} from '@attentiveid/shared'
import { useTx } from '../i18n/use-tx'
import { ACTION_NAME, builtInAllows, LOCK_NAME, type BuiltInRole } from './model'

function Box({ checked, partial, disabled, label, onChange }: { checked: boolean; partial?: boolean; disabled?: boolean; label: string; onChange?: (on: boolean) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = Boolean(partial) && !checked
  }, [partial, checked])
  return (
    <input
      aria-label={label}
      checked={checked}
      className="size-[18px] shrink-0 cursor-pointer accent-navy-700 disabled:cursor-default disabled:opacity-60"
      disabled={disabled}
      onChange={(event) => onChange?.(event.target.checked)}
      ref={ref}
      type="checkbox"
    />
  )
}

/** The menu as a tree: group rows that fold, and one row for every page. */
function TreeRows({ columns, stacked, row }: { columns: number; stacked?: boolean; row: (module: AccessModule, depth: number) => ReactNode }) {
  const { t } = useTranslation()
  const [closed, setClosed] = useState<Record<string, boolean>>({})
  const walk = (nodes: AccessNode[], depth: number): ReactNode =>
    nodes.map((node) => {
      if (!isAccessGroup(node)) return <Fragment key={node.id}>{row(node, depth)}</Fragment>
      const open = !closed[node.id]
      return (
        <Fragment key={node.id}>
          <tr className={`border-t border-slate-200 bg-slate-50 ${stacked ? 'max-sm:block' : ''}`}>
            <th className={`py-2 pr-2 text-left ${stacked ? 'max-sm:block' : ''}`} colSpan={columns} scope="colgroup" style={{ paddingLeft: 12 + depth * 18 }}>
              <button aria-expanded={open} className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-900" onClick={() => setClosed((current) => ({ ...current, [node.id]: open }))} type="button">
                <ChevronDown aria-hidden="true" className={`size-4 transition-transform ${open ? '' : '-rotate-90'}`} />
                {t(node.labelKey, node.label)}
              </button>
            </th>
          </tr>
          {open ? walk(node.children, depth + 1) : null}
        </Fragment>
      )
    })
  return <>{walk(ACCESS_TREE, 0)}</>
}

/** Module | Create | Read | Update | Delete. Editable for a custom role; read only for a built-in one. */
export function AccessTable({ permissions, builtIn, onChange }: { permissions: Permissions; builtIn: BuiltInRole | null; onChange: (next: Permissions) => void }) {
  const { t } = useTranslation()
  const { tx, isEn } = useTx()
  const editable = builtIn === null
  const actionName = (action: AccessAction) => ACTION_NAME[action][isEn ? 1 : 0]
  const allows = (module: AccessModule, action: AccessAction) => (builtIn ? builtInAllows(module, builtIn, action) !== 'no' : hasAccess(permissions, module.id, action))

  /** The state of a header or row box: over the boxes that can be ticked. */
  const stateOf = (cells: Array<[AccessModule, AccessAction]>) => {
    const open = cells.filter(([module, action]) => (editable ? isGrantable(module, action) : module.actions.includes(action)))
    const on = open.filter(([module, action]) => allows(module, action)).length
    return { open, all: open.length > 0 && on === open.length, some: on > 0 }
  }
  const setMany = (cells: Array<[AccessModule, AccessAction]>, on: boolean) => {
    let next = permissions
    // "Read" goes first when ticking and last when unticking, because removing it removes the rest.
    const ordered = [...cells].sort(([, a], [, b]) => (on ? Number(b === 'R') - Number(a === 'R') : Number(a === 'R') - Number(b === 'R')))
    for (const [module, action] of ordered) next = setPermission(next, module.id, action, on)
    onChange(next)
  }

  const everyCell = ACCESS_MODULES.flatMap((module) => ACCESS_ACTIONS.map((action) => [module, action] as [AccessModule, AccessAction]))
  const column = (action: AccessAction) => ACCESS_MODULES.map((module) => [module, action] as [AccessModule, AccessAction])
  const header = (label: string, cells: Array<[AccessModule, AccessAction]>, centered: boolean) => {
    const state = stateOf(cells)
    return (
      <label className={`flex gap-1 text-[11px] font-semibold text-slate-700 sm:flex-row sm:items-center sm:gap-2 sm:text-sm ${centered ? 'flex-col items-center sm:justify-start' : 'items-center gap-2'}`}>
        <Box checked={state.all} disabled={!editable} label={`${tx('Pilih semua', 'Select all')}: ${label}`} onChange={(on) => setMany(state.open, on)} partial={state.some} />
        <span>{label}</span>
      </label>
    )
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full table-fixed border-collapse text-sm max-sm:block [&>tbody]:max-sm:block [&>thead]:max-sm:block">
        <colgroup className="max-sm:hidden">
          <col />
          {ACCESS_ACTIONS.map((action) => <col className="w-28 lg:w-36" key={action} />)}
        </colgroup>
        <thead>
          <tr className="bg-slate-50 max-sm:grid max-sm:grid-cols-4">
            <th className="py-2.5 pr-2 pl-3 text-left max-sm:col-span-4" scope="col">{header(tx('Modul', 'Module'), everyCell, false)}</th>
            {ACCESS_ACTIONS.map((action) => <th className="border-slate-200 px-1 py-2.5 text-left sm:border-l sm:px-3" key={action} scope="col">{header(actionName(action), column(action), true)}</th>)}
          </tr>
        </thead>
        <tbody>
          <TreeRows
            columns={5}
            stacked
            row={(module, depth) => {
              const name = t(module.labelKey, module.label)
              const cells = ACCESS_ACTIONS.filter((action) => module.actions.includes(action)).map((action) => [module, action] as [AccessModule, AccessAction])
              const state = stateOf(cells)
              const fixedOn = state.open.length === 0 && cells.some(([, action]) => allows(module, action))
              const ownOnly = builtIn !== null && cells.some(([, action]) => builtInAllows(module, builtIn, action) === 'own')
              return (
                <tr className="border-t border-slate-200 max-sm:grid max-sm:grid-cols-4">
                  <th className="py-2.5 pr-2 text-left align-middle font-normal max-sm:col-span-4" scope="row" style={{ paddingLeft: 12 + depth * 18 }}>
                    <label className="flex items-start gap-2">
                      <Box checked={state.all || fixedOn} disabled={!editable || state.open.length === 0} label={name} onChange={(on) => setMany(state.open, on)} partial={state.some} />
                      <span className="min-w-0 break-words text-slate-900">
                        {name}
                        {editable && module.note ? <span className="block text-xs text-slate-500">{isEn ? module.note.en : module.note.id}</span> : null}
                        {ownOnly ? <span className="block text-xs text-slate-500">{tx('Hanya milik sendiri', 'Own records only')}</span> : null}
                      </span>
                    </label>
                  </th>
                  {ACCESS_ACTIONS.map((action) => {
                    const lock = editable ? module.locked?.[action] : undefined
                    return (
                      <td className="border-slate-200 px-1 text-center align-middle max-sm:min-h-7 max-sm:pb-2 sm:border-l sm:px-3 sm:text-left" key={action}>
                        {!module.actions.includes(action) ? null : lock ? (
                          <span className="inline-flex text-slate-400" role="img" aria-label={`${actionName(action)}: ${LOCK_NAME[lock][isEn ? 1 : 0]}`} title={LOCK_NAME[lock][isEn ? 1 : 0]}>
                            <Lock aria-hidden="true" className="size-4" />
                          </span>
                        ) : (
                          <Box checked={allows(module, action)} disabled={!editable || !isGrantable(module, action)} label={`${name}: ${actionName(action)}`} onChange={(on) => onChange(setPermission(permissions, module.id, action, on))} />
                        )}
                      </td>
                    )
                  })}
                </tr>
              )
            }}
          />
        </tbody>
      </table>
    </div>
  )
}

const OVERVIEW_ROLES: Array<{ role: BuiltInRole; name: [string, string] }> = [
  { role: 'superadmin', name: ['Super admin', 'Super admin'] },
  { role: 'admin', name: ['Administrator', 'Administrator'] },
  { role: 'psychologist', name: ['Psikolog', 'Psychologist'] },
]

function Letters({ module, role }: { module: AccessModule; role: BuiltInRole }) {
  const { isEn } = useTx()
  return (
    <span className="inline-flex flex-wrap justify-center gap-1">
      {ACCESS_ACTIONS.filter((action) => module.actions.includes(action)).map((action) => {
        const level = builtInAllows(module, role, action)
        const words = { yes: ['boleh', 'allowed'], own: ['milik sendiri', 'own only'], special: ['akun tertentu', 'certain accounts'], no: ['tidak', 'no'] }[level]
        const title = `${ACTION_NAME[action][isEn ? 1 : 0]}: ${words[isEn ? 1 : 0]}`
        return (
          <span
            aria-label={title}
            className={`grid size-5 place-items-center rounded text-[10px] font-bold ${level === 'yes' ? 'bg-emerald-100 text-emerald-800' : level === 'no' ? 'border border-slate-200 text-slate-400' : 'bg-amber-100 text-amber-900'}`}
            key={action}
            role="img"
            title={title}
          >
            {action}
          </span>
        )
      })}
    </span>
  )
}

/** Every menu and sub-menu with what each built-in role can do today. */
export function RoleOverviewTable() {
  const { t } = useTranslation()
  const { tx, isEn } = useTx()
  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-500">
        C {tx('tambah', 'create')} · R {tx('lihat', 'read')} · U {tx('ubah', 'update')} · D {tx('hapus', 'delete')}.{' '}
        {tx('Hijau: boleh. Kuning: hanya milik sendiri atau akun tertentu.', 'Green: allowed. Amber: own records or certain accounts only.')}
      </p>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full table-fixed border-collapse text-sm">
          <colgroup>
            <col />
            {OVERVIEW_ROLES.map(({ role }) => <col className="w-[62px] sm:w-32 lg:w-40" key={role} />)}
          </colgroup>
          <thead>
            <tr className="bg-slate-50 text-[11px] text-slate-700 sm:text-sm">
              <th className="px-3 py-2.5 text-left" scope="col">{tx('Menu', 'Menu')}</th>
              {OVERVIEW_ROLES.map(({ role, name }) => <th className="border-l border-slate-200 px-1 py-2.5 text-center break-words" key={role} scope="col">{name[isEn ? 1 : 0]}</th>)}
            </tr>
          </thead>
          <tbody>
            <TreeRows
              columns={4}
              row={(module, depth) => (
                <tr className="border-t border-slate-200">
                  <th className="py-2.5 pr-2 text-left font-normal break-words text-slate-900" scope="row" style={{ paddingLeft: 12 + depth * 18 }}>{t(module.labelKey, module.label)}</th>
                  {OVERVIEW_ROLES.map(({ role }) => <td className="border-l border-slate-200 px-1 text-center" key={role}><Letters module={module} role={role} /></td>)}
                </tr>
              )}
            />
          </tbody>
        </table>
      </div>
    </div>
  )
}
