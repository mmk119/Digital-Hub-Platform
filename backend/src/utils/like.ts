// Text for ILIKE: % and _ are wildcards, so "50%" must search for the text "50%".
// The backslash is the escape character PostgreSQL uses for LIKE by default.

export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (char) => '\\' + char)
}

// Anywhere in the text: "bil" finds "Bilal Odeh"
export function likePattern(text: string): string {
  return '%' + escapeLike(text) + '%'
}

// Only at the start: "full" finds "Full stack", but "bil" doesn't find "Mobile development"
export function prefixPattern(text: string): string {
  return escapeLike(text) + '%'
}
