// What a form page passes when it leaves after saving: FormPage lets it through without asking,
// and the next page can show the notice, ex: navigate('/staff', { state: savedState('Changes saved.') })

export function savedState(notice?: string) {
  return { formSaved: true, notice }
}

export function isSavedState(state: unknown): boolean {
  return typeof state === 'object' && state !== null && 'formSaved' in state
}
