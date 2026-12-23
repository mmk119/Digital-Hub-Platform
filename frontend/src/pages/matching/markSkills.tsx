// Marks the skills a JD names inside a text (the JD itself, or a CV), as whole words,
// the same rule as the server: "Java" isn't marked in "JavaScript".

import { Fragment, type ReactNode } from 'react'

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function markSkills(text: string, skills: string[]): ReactNode {
  if (skills.length === 0) return text
  const words = [...skills].sort((a, b) => b.length - a.length).map(escapeRegex)
  const pattern = new RegExp(`(?<![a-z0-9])(${words.join('|')})(?![a-z0-9])`, 'gi')
  const parts = text.split(pattern)
  return parts.map((part, index) =>
    // split() puts the matched words at the odd places
    index % 2 === 1 ? (
      <mark key={index} className="rounded bg-brand-tint px-0.5 font-semibold text-brand-dark">
        {part}
      </mark>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    ),
  )
}
