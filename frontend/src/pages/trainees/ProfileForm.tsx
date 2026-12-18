import { useState, type FormEvent } from 'react'
import { api, errorMessage } from '../../api/client'
import { Button } from '../../components'
import type { MyProfile, ProfileFields } from './myProfileTypes'

const field =
  'mt-2 block w-full rounded-control border border-line-strong bg-paper p-3 font-normal focus-visible:outline-2 focus-visible:outline-brand'

function fields(profile: ProfileFields) {
  const { phone, githubUrl, skills, bio } = profile
  return { phone, githubUrl, skills, bio }
}

export function ProfileForm({ profile }: { profile: MyProfile }) {
  const [values, setValues] = useState(() => fields(profile))
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  function edit(key: keyof ProfileFields, value: string) {
    setValues({ ...values, [key]: value })
    setSaved(false)
    setError('')
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setSaved(false)
    setError('')
    try {
      const response = await api.put<{ data: MyProfile }>('/me/profile', values)
      setValues(fields(response.data))
      setEditing(false)
      setSaved(true)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save}>
      <fieldset disabled={saving} className="min-w-0 space-y-5 text-sm font-semibold">
        <div>
          <p>Skills</p>
          <ul className="my-2 flex flex-wrap gap-2" aria-label="Current skills">
            {[
              ...new Set(
                values.skills
                  ?.split(',')
                  .map((skill) => skill.trim())
                  .filter(Boolean),
              ),
            ].map((skill) => (
              <li
                className="rounded-full border border-line bg-paper-2 px-3 py-1 font-medium [overflow-wrap:anywhere]"
                key={skill}
              >
                {skill}
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="cursor-pointer py-1 text-brand hover:underline focus-visible:outline-2"
            aria-expanded={editing}
            aria-controls="skills-editor"
            onClick={() => setEditing(!editing)}
          >
            {editing ? 'Hide editor' : 'Edit skills'}
          </button>
          <div id="skills-editor" hidden={!editing}>
            <input
              aria-label="Skills"
              className={field}
              maxLength={500}
              value={values.skills ?? ''}
              aria-describedby="skills-help"
              onChange={(event) => edit('skills', event.target.value)}
            />
            <p id="skills-help" className="mt-1 font-normal text-muted">
              Separate skills with commas.
            </p>
          </div>
        </div>
        <label className="block">
          GitHub link
          <input
            type="url"
            className={field}
            value={values.githubUrl ?? ''}
            maxLength={255}
            placeholder="https://github.com/username"
            pattern="https://github[.]com/[A-Za-z0-9_\-]+/?"
            title="Enter your GitHub profile URL"
            onChange={(event) => edit('githubUrl', event.target.value)}
          />
        </label>
        <label className="block">
          Phone
          <input
            type="tel"
            autoComplete="tel"
            className={field}
            value={values.phone ?? ''}
            minLength={6}
            maxLength={30}
            pattern="[+]?[0-9 ]+"
            title="Use digits, spaces and an optional leading +"
            onChange={(event) => edit('phone', event.target.value)}
          />
        </label>
        <label className="block">
          Bio
          <textarea
            rows={5}
            className={field}
            maxLength={1000}
            value={values.bio ?? ''}
            onChange={(event) => edit('bio', event.target.value)}
          />
        </label>
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" loading={saving}>
            Save profile
          </Button>
          {saved && (
            <p role="status" className="text-ok">
              Profile saved.
            </p>
          )}
        </div>
      </fieldset>
    </form>
  )
}
