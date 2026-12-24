import { useState } from 'react'
import { User, Mail, Shield, Edit2, CheckCircle, AlertCircle, Save, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import UserAvatar, { getUserInitials, profileAvatarOptions } from '../components/common/UserAvatar.jsx'
import authService from '../services/authService.js'
import Loader from '../components/common/Loader.jsx'
import './Profile.css'

const Profile = () => {
  const { user, updateUser } = useAuth()
  const [activeTab, setActiveTab] = useState('info')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState({ type: '', text: '' })
  const [editingProfile, setEditingProfile] = useState(false)
  const [profileErrors, setProfileErrors] = useState({})
  const [avatarChoice, setAvatarChoice] = useState(() => user?.profileEmoji || 'initials')
  const [avatarError, setAvatarError] = useState('')
  const [profileForm, setProfileForm] = useState({
    fullname: user?.fullname || '',
    username: user?.username || '',
    email: user?.pendingEmail || user?.email || '',
  })
  
  const [passwordForm, setPasswordForm] = useState({
    oldPassword: '',
    newPassword: '',
    confirmPassword: ''
  })

  const displayName = user?.fullname || user?.fullName || user?.username

  const handleAvatarChoice = async (choice) => {
    setLoading(true)
    setAvatarError('')
    try {
      const profileEmoji = choice === 'initials' ? null : choice
      const result = await authService.updateProfile({ profileEmoji })
      if (!result?.user) throw new Error('The server did not return the updated profile.')
      updateUser(result.user)
      setAvatarChoice(profileEmoji || 'initials')
      setMessage({ type: 'success', text: 'Profile picture updated and saved to your WorkSphere profile.' })
    } catch (error) {
      setAvatarError(error.response?.data?.message || error.message || 'Could not save your profile picture.')
    } finally {
      setLoading(false)
    }
  }

  const beginProfileEdit = () => {
    setProfileForm({
      fullname: user?.fullname || '',
      username: user?.username || '',
      email: user?.pendingEmail || user?.email || '',
    })
    setProfileErrors({})
    setMessage({ type: '', text: '' })
    setEditingProfile(true)
  }

  const handleProfileChange = (event) => {
    const { name, value } = event.target
    setProfileForm((current) => ({ ...current, [name]: value }))
    if (profileErrors[name]) {
      setProfileErrors((current) => ({ ...current, [name]: '' }))
    }
  }

  const handleProfileUpdate = async (event) => {
    event.preventDefault()
    setMessage({ type: '', text: '' })

    const normalized = {
      fullname: profileForm.fullname.trim(),
      username: profileForm.username.trim().toLowerCase(),
      email: profileForm.email.trim().toLowerCase(),
    }
    const validationErrors = {}
    if (!normalized.fullname) validationErrors.fullname = 'Full name is required'
    if (!/^[a-z0-9_]{3,30}$/.test(normalized.username)) {
      validationErrors.username = 'Use 3-30 letters, numbers, or underscores'
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized.email)) {
      validationErrors.email = 'Enter a valid email address'
    }

    if (Object.keys(validationErrors).length > 0) {
      setProfileErrors(validationErrors)
      return
    }

    const profileData = {}
    if (normalized.fullname !== user?.fullname) profileData.fullname = normalized.fullname
    if (normalized.username !== user?.username) profileData.username = normalized.username
    if (user?.pendingEmail || normalized.email !== user?.email) profileData.email = normalized.email

    if (Object.keys(profileData).length === 0) {
      setMessage({ type: 'success', text: 'There are no profile changes to save.' })
      setEditingProfile(false)
      return
    }

    setLoading(true)
    try {
      const result = await authService.updateProfile(profileData)
      if (!result?.user) throw new Error('The server did not return the updated profile.')
      updateUser(result.user)
      setMessage({ type: 'success', text: result.message || 'Profile updated successfully.' })
      setEditingProfile(false)
    } catch (error) {
      setMessage({
        type: 'error',
        text: error.response?.data?.message || error.message || 'Failed to update profile',
      })
    } finally {
      setLoading(false)
    }
  }

  const handlePasswordChange = async (e) => {
    e.preventDefault()
    setMessage({ type: '', text: '' })

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setMessage({ type: 'error', text: 'New passwords do not match' })
      return
    }

    if (passwordForm.newPassword.length < 6) {
      setMessage({ type: 'error', text: 'Password must be at least 6 characters' })
      return
    }

    setLoading(true)
    try {
      await authService.changePassword(passwordForm.oldPassword, passwordForm.newPassword)
      setMessage({ type: 'success', text: 'Password changed successfully!' })
      setPasswordForm({ oldPassword: '', newPassword: '', confirmPassword: '' })
    } catch (error) {
      setMessage({ 
        type: 'error', 
        text: error.response?.data?.message || 'Failed to change password' 
      })
    } finally {
      setLoading(false)
    }
  }

  const handleResendVerification = async () => {
    setLoading(true)
    try {
      await authService.resendVerificationEmail()
      setMessage({ type: 'success', text: 'Verification email sent!' })
    } catch (error) {
      setMessage({ 
        type: 'error', 
        text: error.response?.data?.message || 'Failed to send verification email' 
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="profile-page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Profile</h1>
          <p className="page-subtitle">Manage your account settings</p>
        </div>
      </div>

      <div className="profile-layout">
        <div className="profile-sidebar card">
          <div className="profile-avatar-section">
            <UserAvatar user={user} className="profile-avatar" />
            <h3 className="profile-name">{displayName}</h3>
            <p className="profile-username">@{user?.username}</p>
            <span className={`verification-badge ${user?.isEmailVerified ? 'verified' : 'unverified'}`}>
              {user?.isEmailVerified ? (
                <><CheckCircle size={14} /> Verified</>
              ) : (
                <><AlertCircle size={14} /> Unverified</>
              )}
            </span>
            <div className="profile-avatar-picker">
              <p className="avatar-picker-title">Profile picture</p>
              <p className="avatar-picker-hint">Choose one of the provided professional emojis or reset to initials.</p>
              <div className="avatar-choice-list" role="group" aria-label="Choose a profile picture">
                {profileAvatarOptions.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`avatar-choice ${avatarChoice === option.value ? 'selected' : ''}`}
                    onClick={() => handleAvatarChoice(option.value)}
                    disabled={loading}
                    aria-label={`Use ${option.label} profile picture`}
                    aria-pressed={avatarChoice === option.value}
                    title={option.label}
                  >
                    {option.emoji || getUserInitials(user)}
                  </button>
                ))}
              </div>
              <p className="avatar-picker-hint">Your selection is saved to your profile and shown to project members.</p>
              {avatarError && <p className="avatar-picker-error" role="alert">{avatarError}</p>}
            </div>
          </div>

          <nav className="profile-nav">
            <button 
              className={`profile-nav-item ${activeTab === 'info' ? 'active' : ''}`}
              onClick={() => setActiveTab('info')}
            >
              <User size={18} /> Personal Info
            </button>
            <button 
              className={`profile-nav-item ${activeTab === 'security' ? 'active' : ''}`}
              onClick={() => setActiveTab('security')}
            >
              <Shield size={18} /> Security
            </button>
          </nav>
        </div>

        <div className="profile-content">
          {activeTab === 'info' && (
            <div className="profile-section card">
              <div className="section-header">
                <h2 className="section-title">Personal Information</h2>
                {!editingProfile && (
                  <button className="btn btn-secondary btn-sm" onClick={beginProfileEdit}>
                    <Edit2 size={14} /> Edit
                  </button>
                )}
              </div>

              {message.text && (
                <div className={`alert alert-${message.type}`} role={message.type === 'error' ? 'alert' : 'status'}>
                  {message.type === 'success' ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
                  {message.text}
                </div>
              )}

              {editingProfile ? (
                <form onSubmit={handleProfileUpdate} className="profile-edit-form">
                  <div className="form-group">
                    <label className="form-label" htmlFor="profile-fullname">Full Name</label>
                    <input
                      id="profile-fullname"
                      name="fullname"
                      className="form-input"
                      value={profileForm.fullname}
                      onChange={handleProfileChange}
                      maxLength={80}
                      required
                      disabled={loading}
                    />
                    {profileErrors.fullname && <span className="form-error">{profileErrors.fullname}</span>}
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="profile-email">Email Address</label>
                    <input
                      id="profile-email"
                      name="email"
                      type="email"
                      className="form-input"
                      value={profileForm.email}
                      onChange={handleProfileChange}
                      required
                      disabled={loading}
                    />
                    <span className="form-hint">A new email address takes effect after you confirm it from your inbox.</span>
                    {profileErrors.email && <span className="form-error">{profileErrors.email}</span>}
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="profile-username">Username</label>
                    <input
                      id="profile-username"
                      name="username"
                      className="form-input"
                      value={profileForm.username}
                      onChange={handleProfileChange}
                      minLength={3}
                      maxLength={30}
                      pattern="[A-Za-z0-9_]+"
                      required
                      disabled={loading}
                    />
                    <span className="form-hint">Use 3-30 letters, numbers, or underscores.</span>
                    {profileErrors.username && <span className="form-error">{profileErrors.username}</span>}
                  </div>

                  <div className="profile-edit-actions">
                    <button type="submit" className="btn btn-primary" disabled={loading}>
                      {loading ? <Loader size="sm" /> : <><Save size={16} /> Save Changes</>}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setEditingProfile(false)}
                      disabled={loading}
                    >
                      <X size={16} /> Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="profile-info-grid">
                  <div className="info-item">
                    <label className="info-label">
                      <User size={14} /> Full Name
                    </label>
                    <p className="info-value">{displayName}</p>
                  </div>

                  <div className="info-item">
                    <label className="info-label">
                      <Mail size={14} /> Email Address
                    </label>
                    <p className="info-value">{user?.email}</p>
                  </div>

                  <div className="info-item">
                    <label className="info-label">
                      <User size={14} /> Username
                    </label>
                    <p className="info-value">{user?.username}</p>
                  </div>
                </div>
              )}

              {user?.pendingEmail && !editingProfile && (
                <div className="verification-alert">
                  <Mail size={20} />
                  <div>
                    <p>Confirm the new email address</p>
                    <span>A confirmation link was sent to {user.pendingEmail}. Your current email remains active until you confirm it.</span>
                  </div>
                </div>
              )}

              {!user?.isEmailVerified && (
                <div className="verification-alert">
                  <AlertCircle size={20} />
                  <div>
                    <p>Your email is not verified</p>
                    <button 
                      className="btn btn-primary btn-sm"
                      onClick={handleResendVerification}
                      disabled={loading}
                    >
                      {loading ? <Loader size="sm" /> : 'Resend Verification Email'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'security' && (
            <div className="profile-section card">
              <div className="section-header">
                <h2 className="section-title">Change Password</h2>
              </div>

              {message.text && (
                <div className={`alert alert-${message.type}`}>
                  {message.type === 'success' ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
                  {message.text}
                </div>
              )}

              <form onSubmit={handlePasswordChange} className="password-form">
                <div className="form-group">
                  <label className="form-label">Current Password</label>
                  <input
                    type="password"
                    className="form-input"
                    value={passwordForm.oldPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, oldPassword: e.target.value })}
                    placeholder="Enter current password"
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">New Password</label>
                  <input
                    type="password"
                    className="form-input"
                    value={passwordForm.newPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                    placeholder="Enter new password"
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Confirm New Password</label>
                  <input
                    type="password"
                    className="form-input"
                    value={passwordForm.confirmPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                    placeholder="Confirm new password"
                    required
                  />
                </div>

                <button 
                  type="submit" 
                  className="btn btn-primary"
                  disabled={loading}
                >
                  {loading ? <Loader size="sm" /> : 'Change Password'}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default Profile
