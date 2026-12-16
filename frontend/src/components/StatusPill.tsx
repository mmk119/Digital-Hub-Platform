// The small rounded status labels. Pass a status from the database and the color follows.

import { STATUSES, type Tone } from './status'

const TONES: Record<Tone, string> = {
  green: 'text-ok bg-ok-tint',
  amber: 'text-warn bg-warn-tint',
  blue: 'text-brand bg-brand-tint',
  red: 'text-danger bg-danger-tint',
  grey: 'text-quiet bg-quiet-tint',
  cyan: 'text-accent-ink bg-accent-tint',
}

interface StatusPillProps {
  status?: string
  // Or set the words and color yourself, ex: <StatusPill tone="red">Under 80%</StatusPill>
  tone?: Tone
  children?: string
}

export function StatusPill({ status, tone, children }: StatusPillProps) {
  const known = status ? STATUSES[status] : undefined
  const finalTone = tone ?? known?.tone ?? 'grey'
  const text = children ?? known?.label ?? status ?? ''

  return (
    <span
      className={`inline-flex min-h-[26px] items-center rounded-full border border-current/30 px-3 text-[13px] leading-none font-semibold whitespace-nowrap ${TONES[finalTone]}`}
    >
      {text}
    </span>
  )
}
