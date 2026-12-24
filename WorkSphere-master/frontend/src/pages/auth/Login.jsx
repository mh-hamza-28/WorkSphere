import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Eye, EyeOff, Mail, Lock, ArrowRight, Sun, Moon } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import authService from '../../services/authService.js'
import Loader from '../../components/common/Loader.jsx'
import BrandLogo from '../../components/common/BrandLogo.jsx'
import './Auth.css'

const getAuthReturnPath = (from) =>
  from?.pathname ? `${from.pathname}${from.search || ''}${from.hash || ''}` : '/dashboard'

const Login = ({ theme, onThemeChange }) => {
  const [formData, setFormData] = useState({
    email: '',
    password: '',
  })
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState({})
  const [accountNotFound, setAccountNotFound] = useState(false)
  const [verificationState, setVerificationState] = useState('idle')
  
  const { login, completeVerificationLogin } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const verified = searchParams.get('verified') === 'true'
  const [verificationSession, setVerificationSession] = useState('')
  const verificationPoll = useRef(null)

  useEffect(() => {
    if (!verificationSession) return undefined

    let cancelled = false
    let timeoutId
    const checkVerification = async () => {
      try {
        if (!verificationPoll.current) {
          verificationPoll.current = completeVerificationLogin(verificationSession)
            .finally(() => { verificationPoll.current = null })
        }
        const result = await verificationPoll.current
        if (result.verified) {
          setVerificationSession('')
          navigate(getAuthReturnPath(location.state?.from), { replace: true })
          return
        }
        if (!cancelled) timeoutId = window.setTimeout(checkVerification, 5000)
      } catch (error) {
        if (!cancelled) {
          verificationPoll.current = null
          setVerificationSession('')
          setErrors({ general: error.response?.data?.message || 'Sign-in session expired. Please sign in again.' })
          setVerificationState('idle')
        }
      }
    }

    checkVerification()
    return () => {
      cancelled = true
      window.clearTimeout(timeoutId)
    }
  }, [verificationSession, completeVerificationLogin, navigate, location.state])

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({ ...prev, [name]: value }))
    setAccountNotFound(false)
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }))
    }
    if (errors.general) {
      setErrors(prev => ({ ...prev, general: '' }))
    }
  }

  const validate = () => {
    const newErrors = {}
    if (!formData.email) {
      newErrors.email = 'Email is required'
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = 'Email is invalid'
    }
    if (!formData.password) {
      newErrors.password = 'Password is required'
    }
    return newErrors
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    
    const validationErrors = validate()
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors)
      return
    }

    setLoading(true)
    setVerificationState('idle')
    setAccountNotFound(false)
    try {
      await login(formData)
      navigate(getAuthReturnPath(location.state?.from), { replace: true })
    } catch (error) {
      console.error('Login error:', error)
      if (error.response?.data?.verificationSession) {
        setVerificationSession(error.response.data.verificationSession)
        setErrors({})
        return
      }
      
      // Handle backend validation errors array
      const backendErrors = error.response?.data?.errors
      const backendMessage = error.response?.data?.message
      
      if (backendErrors && Array.isArray(backendErrors) && backendErrors.length > 0) {
        // Convert array of error objects to a single errors object
        const fieldErrors = {}
        backendErrors.forEach(errObj => {
          const [field, message] = Object.entries(errObj)[0]
          fieldErrors[field] = message
        })
        setErrors(fieldErrors)
      } else if (backendMessage) {
        // Backend sent a specific message (e.g., "User not found", "Invalid password")
        const userNotFound = /user not found/i.test(backendMessage)
        setAccountNotFound(userNotFound)
        setErrors({ general: userNotFound ? 'No account was found with this email address.' : backendMessage })
        setVerificationState(error.response?.status === 403 ? 'can-send' : 'idle')
      } else {
        setErrors({ general: error.message || 'Login failed. Please try again.' })
      }
    } finally {
      setLoading(false)
    }
  }

  const sendVerificationEmail = async (nextState) => {
    setLoading(true)
    try {
      await authService.resendVerificationEmail(formData.email, verificationSession)
      setErrors({ general: nextState === 'resent' ? 'Mail resent. Check your mail.' : 'Email sent. Check your mail.' })
      setVerificationState(nextState)
    } catch (error) {
      setErrors({ general: error.response?.data?.message || 'Failed to resend verification email' })
      setVerificationState('can-send')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-container">
        <div className="auth-card">
          <button
            type="button"
            className="auth-theme-toggle"
            onClick={() => onThemeChange(theme === 'dark' ? 'light' : 'dark')}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            aria-pressed={theme === 'dark'}
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <div className="auth-header">
            <div className="auth-logo">
              <BrandLogo className="auth-logo-image" />
            </div>
            <h1 className="auth-title">Welcome back</h1>
            <p className="auth-subtitle">Sign in to your WorkSphere account</p>
          </div>

          {verificationSession && (
            <div className="auth-success" role="status">
              Email verification is pending. This page will sign you in automatically as soon as
              you verify your email on any device.
              <button
                type="button"
                className="auth-inline-action"
                onClick={() => setVerificationSession('')}
              >
                Cancel waiting
              </button>
            </div>
          )}

          {errors.general && (
            <div className="auth-error">
              <p>{errors.general}</p>
              {accountNotFound && (
                <p>
                  Don't have an account?{' '}
                  <Link to="/register" state={location.state} className="auth-link">Sign up</Link>
                </p>
              )}

              {verificationState === 'can-send' && (
                <div className="resend">
                  <button
                    type="button"
                    className="auth-inline-action"
                    onClick={() => sendVerificationEmail('sent')}
                  >
                    Send verification email
                  </button>
                </div>
              )}

              {verificationState === 'sent' && (
                <div className="resend">
                  <p>Didn't receive it?</p>
                  <button
                    type="button"
                    className="auth-inline-action"
                    onClick={() => sendVerificationEmail('resent')}
                  >
                    Resend verification email
                  </button>
                </div>
              )}
            </div>
          )}

          {verified && !errors.general && !verificationSession && (
            <div className="auth-success">Email verified. You can sign in now.</div>
          )}

          <form onSubmit={handleSubmit} className="auth-form">
            <div className="form-group">
              <label className="form-label">Email Address</label>
              <div className={`input-wrapper ${errors.email ? 'error' : ''}`}>
                <Mail size={18} className="input-icon" />
                <input
                  type="email"
                  name="email"
                  className="form-input"
                  placeholder="Enter your email"
                  value={formData.email}
                  onChange={handleChange}
                  disabled={loading || Boolean(verificationSession)}
                />
              </div>
              {errors.email && <span className="form-error">{errors.email}</span>}
            </div>

            <div className="form-group">
              <label className="form-label">Password</label>
              <div className={`input-wrapper ${errors.password ? 'error' : ''}`}>
                <Lock size={18} className="input-icon" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  className="form-input"
                  placeholder="Enter your password"
                  value={formData.password}
                  onChange={handleChange}
                  disabled={loading || Boolean(verificationSession)}
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {errors.password && <span className="form-error">{errors.password}</span>}
            </div>

            <div className="form-options">
              <Link to="/forgot-password" className="forgot-link">
                Forgot password?
              </Link>
            </div>

            <button 
              type="submit" 
              className="btn btn-primary btn-full"
              disabled={loading || Boolean(verificationSession)}
            >
              {loading ? (
                <Loader size="sm" />
              ) : (
                <>
                  Sign In <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>

          <div className="auth-footer">
            <p>
              Don't have an account?{' '}
              <Link to="/register" state={location.state} className="auth-link">Sign up</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Login
