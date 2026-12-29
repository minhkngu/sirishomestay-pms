'use client'

import { PERMISSION_LABELS, USE_PERMISSIONS, type Permission } from '@/domain/access'
import { LEVEL_LABELS, levelChoices, levelOf, withLevel, type PageAccessLevel } from '../domain/permission-matrix'

/** Mức quyền theo từng bảng, cột. Không truyền `onChange` thì chỉ xem. */
export function GrantList({
  value,
  onChange,
  disabled,
}: {
  value: Permission[]
  onChange?: (next: Permission[]) => void
  disabled?: boolean
}) {
  const held = new Set(value)
  return (
    <ul className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
      {USE_PERMISSIONS.map((key) => (
        <li key={key} className="flex items-center justify-between gap-2">
          <span>{PERMISSION_LABELS[key]}</span>
          {onChange ? (
            <select
              aria-label={PERMISSION_LABELS[key]}
              className="h-7 rounded-md border border-border bg-card px-1.5 text-xs"
              value={levelOf(held, key)}
              disabled={disabled}
              onChange={(e) => onChange(withLevel(value, key, e.target.value as PageAccessLevel))}
            >
              {levelChoices(key).map((level) => (
                <option key={level} value={level}>
                  {LEVEL_LABELS[level]}
                </option>
              ))}
            </select>
          ) : (
            <span className="text-muted-foreground">{LEVEL_LABELS[levelOf(held, key)]}</span>
          )}
        </li>
      ))}
    </ul>
  )
}
