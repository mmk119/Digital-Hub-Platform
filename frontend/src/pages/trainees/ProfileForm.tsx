// My profile: react-hook-form keeps the values and knows what changed, so "Save changes" only
// works when something really changed. Zod checks the rules (profileRules.ts).
import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { api, errorMessage, fieldErrorsOf } from '../../api/client'
import { Button } from '../../components'
import { profileSchema, type CheckedProfile, type ProfileValues } from '../profile/profileRules'
import type { MyProfile, ProfileFields } from './myProfileTypes'

const field =
  'mt-2 block w-full rounded-control border border-line-strong bg-paper p-3 font-normal focus-visible:outline-2 focus-visible:outline-brand'

function valuesOf(profile: ProfileFields): ProfileValues {
  return {
    skills: profile.skills ?? '',
    githubUrl: profile.githubUrl ?? '',
    linkedinUrl: profile.linkedinUrl ?? '',
    portfolioUrl: profile.portfolioUrl ?? '',
    phone: profile.phone ?? '',
    bio: profile.bio ?? '',
  }
}

const links = [
  { name: 'githubUrl', label: 'GitHub link', placeholder: 'https://github.com/username' },
  { name: 'linkedinUrl', label: 'LinkedIn link', placeholder: 'https://www.linkedin.com/in/name' },
  { name: 'portfolioUrl', label: 'Portfolio link', placeholder: 'https://your-site.com' },
] as const

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} role="alert" className="mt-1 font-normal text-danger">
      {message}
    </p>
  )
}

export function ProfileForm({ profile }: { profile: MyProfile }) {
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError: setFieldError,
    formState: { errors, isDirty, isValid, isSubmitting },
  } = useForm<ProfileValues, unknown, CheckedProfile>({
    resolver: zodResolver(profileSchema),
    defaultValues: valuesOf(profile),
    mode: 'onChange',
  })
  const skills = useWatch({ control, name: 'skills' })

  function bind(name: keyof ProfileValues) {
    const message = errors[name]?.message
    return {
      ...register(name, {
        onChange: () => {
          setSaved(false)
          setError('')
        },
      }),
      'aria-invalid': message ? true : undefined,
      'aria-describedby': message ? `${name}-error` : undefined,
    }
  }

  async function save(values: CheckedProfile) {
    setSaved(false)
    setError('')
    try {
      const response = await api.put<{ data: MyProfile }>('/me/profile', values)
      // The saved profile is the new starting point
      reset(valuesOf(response.data))
      setEditing(false)
      setSaved(true)
    } catch (cause) {
      const serverErrors = fieldErrorsOf(cause)
      const names = (Object.keys(values) as (keyof ProfileValues)[]).filter(
        (name) => serverErrors[name],
      )
      names.forEach((name) => setFieldError(name, { message: serverErrors[name] }))
      if (names.includes('skills')) setEditing(true)
      if (!names.length) setError(errorMessage(cause))
    }
  }

  return (
    <form onSubmit={handleSubmit(save)} noValidate>
      <fieldset disabled={isSubmitting} className="min-w-0 space-y-5 text-sm font-semibold">
        <div>
          <p>Skills</p>
          <ul className="my-2 flex flex-wrap gap-2" aria-label="Current skills">
            {[
              ...new Set(
                skills
                  .split(',')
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
              {...bind('skills')}
              // The help line always, and the error too when there is one
              aria-describedby={errors.skills ? 'skills-help skills-error' : 'skills-help'}
            />
            <FieldError id="skills-error" message={errors.skills?.message} />
            <p id="skills-help" className="mt-1 font-normal text-muted">
              Separate skills with commas.
            </p>
          </div>
        </div>
        {links.map(({ name, label, placeholder }) => (
          <div key={name}>
            <label className="block">
              {label}
              <input
                type="url"
                className={field}
                maxLength={255}
                placeholder={placeholder}
                {...bind(name)}
              />
            </label>
            <FieldError id={`${name}-error`} message={errors[name]?.message} />
          </div>
        ))}
        <div>
          <label className="block">
            Phone
            <input
              type="tel"
              autoComplete="tel"
              className={field}
              maxLength={30}
              {...bind('phone')}
            />
          </label>
          <FieldError id="phone-error" message={errors.phone?.message} />
        </div>
        <div>
          <label className="block">
            Bio
            <textarea rows={5} className={field} maxLength={1000} {...bind('bio')} />
          </label>
          <FieldError id="bio-error" message={errors.bio?.message} />
        </div>
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="submit"
            loading={isSubmitting}
            disabled={!isDirty || !isValid}
            className="disabled:hover:bg-brand"
          >
            Save changes
          </Button>
          {saved && !isDirty && (
            <p role="status" className="text-ok">
              Profile saved.
            </p>
          )}
        </div>
      </fieldset>
    </form>
  )
}
