const avatarColors = [
  { background: '#dbeafe', foreground: '#1e3a8a' },
  { background: '#dcfce7', foreground: '#166534' },
  { background: '#fef3c7', foreground: '#92400e' },
  { background: '#ede9fe', foreground: '#5b21b6' },
  { background: '#ffe4e6', foreground: '#9f1239' },
  { background: '#cffafe', foreground: '#155e75' },
  { background: '#e2e8f0', foreground: '#334155' },
]

export const profileAvatarOptions = [
  { value: 'initials', label: 'Initials', emoji: null },
  { value: '🧭', label: 'Compass', emoji: '🧭' },
  { value: '📊', label: 'Chart', emoji: '📊' },
  { value: '🗂️', label: 'Files', emoji: '🗂️' },
  { value: '🧩', label: 'Puzzle', emoji: '🧩' },
  { value: '🌿', label: 'Leaf', emoji: '🌿' },
  { value: '💡', label: 'Idea', emoji: '💡' },
  { value: '⚙️', label: 'Settings', emoji: '⚙️' },
  { value: '📚', label: 'Books', emoji: '📚' },
]

const getUserName = (user) =>
  user?.fullname || user?.fullName || user?.username || user?.email || 'User'

const compactText = (value) => String(value || '').replace(/[^a-z0-9]/gi, '')

export const getAvatarUserKey = (user, index = 0) =>
  String(user?._id || user?.username || `${compactText(getUserName(user)) || 'User'}-${index}`)

export const getUserInitials = (user) => {
  const name = getUserName(user).trim()
  const words = name.split(/\s+/).filter(Boolean)
  if (words.length > 1) {
    return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase()
  }
  return compactText(name).slice(0, 2).toUpperCase() || 'U'
}

export const getUniqueUserInitials = (users) => {
  const entries = users.map((user, index) => {
    const name = compactText(getUserName(user)) || 'User'
    const key = getAvatarUserKey(user, index)
    const userId = compactText(user?._id) || String(index)
    const uniqueSource = `${name}${compactText(user?.username)}${userId}`
    return {
      key,
      initials: getUserInitials(user),
      source: uniqueSource || 'User',
    }
  })
  const extraLengths = entries.map(() => 0)
  const maxSourceLength = entries.reduce(
    (max, entry) => Math.max(max, entry.source.length),
    1,
  )

  for (let pass = 0; pass < maxSourceLength; pass += 1) {
    const groups = new Map()
    entries.forEach((entry, index) => {
      const start = entry.initials.length
      const candidate = `${entry.initials}${entry.source.slice(start, start + extraLengths[index])}`.toUpperCase()
      groups.set(candidate, [...(groups.get(candidate) || []), index])
    })

    let hasDuplicates = false
    groups.forEach((indices) => {
      if (indices.length > 1) {
        hasDuplicates = true
        indices.forEach((index) => {
          extraLengths[index] = Math.min(
            extraLengths[index] + 1,
            Math.max(entries[index].source.length - entries[index].initials.length, 0),
          )
        })
      }
    })

    if (!hasDuplicates) break
  }

  return new Map(
    entries.map((entry, index) => [
      entry.key,
      `${entry.initials}${entry.source.slice(
        entry.initials.length,
        entry.initials.length + extraLengths[index],
      )}`.toUpperCase(),
    ]),
  )
}

const getAvatarColor = (user) => {
  const identity = String(user?._id || user?.username || user?.email || getUserName(user))
  const hash = [...identity].reduce((value, character) => (value * 31 + character.charCodeAt(0)) >>> 0, 0)
  return avatarColors[hash % avatarColors.length]
}

const UserAvatar = ({ user, initials, className = 'user-avatar' }) => {
  const color = getAvatarColor(user)
  const selectedEmoji = profileAvatarOptions.find((option) => option.value === user?.profileEmoji)?.emoji

  return (
    <div
      className={className}
      style={{ backgroundColor: color.background, color: color.foreground }}
      aria-hidden="true"
    >
      {selectedEmoji ? (
        <span className="avatar-emoji">{selectedEmoji}</span>
      ) : user?.avatar?.url ? (
        <img src={user.avatar.url} alt="" />
      ) : (
        <span>{initials || getUserInitials(user)}</span>
      )}
    </div>
  )
}

export default UserAvatar
