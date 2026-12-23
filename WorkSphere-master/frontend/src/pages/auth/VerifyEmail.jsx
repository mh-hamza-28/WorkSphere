import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CheckCircle } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import authService from '../../services/authService.js'
import Loader from '../../components/common/Loader.jsx'
import './Auth.css'

const VerifyEmail = () => {
  const { token } = useParams()
  const [loading, setLoading] = useState(true)
  const [verified, setVerified] = useState(false)
  const [error, setError] = useState('')
  const [profileRefreshError, setProfileRefreshError] = useState('')
  const verificationRequest = useRef(null)
  const { user, refreshUser } = useAuth()

  const handleVerify = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      await authService.verifyEmail(token)
      setVerified(true)
      if (user) {
        try {
          await refreshUser()
        } catch (refreshError) {
          console.error('Verified email but failed to refresh the current profile:', refreshError)
          setProfileRefreshError('Your email is verified. Refresh the page to see the updated profile address.')
        }
      }
      return true
    } catch (requestError) {
      setError(
        requestError.response?.data?.message || 'Email verification failed. Please request a new link.',
      )
      return false
    } finally {
      setLoading(false)
    }
  }, [token, user, refreshUser])

  useEffect(() => {
    let active = true
    if (verificationRequest.current?.token !== token) {
      verificationRequest.current = { token, promise: handleVerify() }
    }
    verificationRequest.current.promise.then((succeeded) => {
      if (active) setVerified(succeeded)
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [handleVerify, token])

  return (
    <div className="auth-page">
      <div className="auth-container">
        <div className="auth-card">
          <div className="auth-header">
            <div className="auth-logo">
              <span className="logo-icon">W</span>
            </div>
            <h1 className="auth-title">Verify your email</h1>
            <p className="auth-subtitle">
              {verified
                ? 'Your email address has been verified.'
                : 'Confirm your email address to activate your WorkSphere account.'}
            </p>
          </div>

          {error && <div className="auth-error">{error}</div>}
          {profileRefreshError && <div className="auth-error" role="status">{profileRefreshError}</div>}
          {verified ? (
            <div className="success-state">
              <div className="success-icon">
                <CheckCircle size={48} />
              </div>
              <p className="auth-success" role="status">
                Your email is verified. If you started signing in on another device, that device
                will sign you in automatically.
              </p>
              <Link to="/login" className="btn btn-secondary btn-full">
                Sign in on this device
              </Link>
            </div>
          ) : (
            <>
              {loading && <Loader />}
              <button
                type="button"
                className="btn btn-primary btn-full"
                onClick={handleVerify}
                disabled={loading}
              >
                {loading ? <Loader size="sm" /> : 'Retry verification'}
              </button>
              <div className="auth-footer">
                <Link to="/login" className="auth-link">
                  Return to login
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default VerifyEmail
