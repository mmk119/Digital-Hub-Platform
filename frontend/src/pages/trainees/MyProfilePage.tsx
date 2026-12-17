import { api } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { Button, EmptyState, ErrorState, LoadingRows } from '../../components'
import { useApi } from '../../hooks/useApi'
import { CvUpload } from './CvUpload'
import { ProfileForm } from './ProfileForm'
import type { MyProfile } from './myProfileTypes'

export default function MyProfilePage() {
  const { user } = useAuth()
  const result = useApi(
    (signal) => api.get<{ data: MyProfile }>('/me/profile', { signal }),
    [user?.userId],
  )
  if (result.loading) return <LoadingRows label="Loading my profile" />
  if (result.error) return <ErrorState message={result.error} onRetry={result.reload} />
  const profile = result.data?.data
  if (!profile || profile.userId !== user?.userId) return <EmptyState title="Profile not found" />

  const initials = profile.fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((name) => name.charAt(0))
    .join('')
    .toUpperCase()
  return (
    <section
      key={profile.userId}
      className="mx-auto max-w-2xl space-y-5 rounded-card border border-line bg-paper p-5 text-ink sm:p-6"
    >
      <header className="flex items-center gap-4">
        <span
          aria-hidden="true"
          className="grid size-14 shrink-0 place-items-center rounded-full bg-accent-tint text-xl font-bold text-accent-ink"
        >
          {initials}
        </span>
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <h2 className="text-xl font-bold text-heading">My profile</h2>
          <p className="text-sm text-muted">{profile.fullName}</p>
        </div>
      </header>
      <ProfileForm profile={profile} />
      <CvUpload initial={profile} userId={profile.userId} />
      <Button type="submit" form="my-profile-form">
        Save profile
      </Button>
    </section>
  )
}
