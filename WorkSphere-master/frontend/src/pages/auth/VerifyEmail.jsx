import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { CheckCircle } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import authService from '../../services/authService.js'
import Loader from '../../components/common/Loader.jsx'
import BrandLogo from '../../components/common/BrandLogo.jsx'
import './Auth.css'

const getPostVerificationPath = () => {
  try {
    const destination = window.localStorage.getItem('worksphere-return-after-verification')
    if (destination) {
      window.localStorage.removeItem('worksphere-return-after-verification')
      return destination.startsWith('/') && !destination.startsWith('//') ? destination : '/dashboard'
    }
    return '/dashboard'
  } catch (error) {
    console.error('Unable to restore the saved post-verification destination:', error)
    return '/dashboard'
  }
}

const VerifyEmail = () => {
  const { token } = useParams()
  const [loading, setLoading] = useState(true)
  const [verified, setVerified] = useState(false)
  const [error, setError] = useState('')
  const [profileRefreshError, setProfileRefreshError] = useState('')
  const [signInError, setSignInError] = useState('')
  const verificationRequest = useRef(null)
  const { user, isAuthenticated, refreshUser, completeVerificationLogin } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const verificationSession = searchParams.get('verificationSession')

  const handleVerify = useCallback(async () => {
    setLoading(true)
    setError('')
    setSignInError('')
    try {
      await authService.verifyEmail(token)
      setVerified(true)
      if (verificationSession) {
        try {
          const result = await completeVerificationLogin(verificationSession)
          if (result.verified) {
            return true
          }
          setSignInError('Your email is verified. Sign in to continue to WorkSphere.')
        } catch (signInFailure) {
          setSignInError(
            signInFailure.response?.data?.message ||
              'Your email is verified, but automatic sign-in could not finish. Please sign in.',
          )
        }
      } else if (user) {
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
  }, [token, verificationSession, completeVerificationLogin, navigate, user, refreshUser])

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

  useEffect(() => {
    if (verified && isAuthenticated) {
      navigate(getPostVerificationPath(), { replace: true })
    }
  }, [verified, isAuthenticated, navigate])

  return (
    <div className="auth-page">
      <div className="auth-container">
        <div className="auth-card">
          <div className="auth-header">
            <div className="auth-logo">
              <BrandLogo className="auth-logo-image" />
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
          {signInError && <div className="auth-error" role="status">{signInError}</div>}
          {verified ? (
            <div className="success-state">
              <div className="success-icon">
                <CheckCircle size={48} />
              </div>
              <p className="auth-success" role="status">
                {signInError
                  ? 'Your account is ready. Sign in to continue.'
                  : 'Your email is verified. You can continue to WorkSphere.'}
              </p>
              <Link to={user ? '/dashboard' : '/login'} className="btn btn-secondary btn-full">
                {user ? 'Continue to WorkSphere' : 'Sign in on this device'}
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
