import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Mail, Lock, User, ArrowRight, CheckCircle, Sun, Moon } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import authService from '../../services/authService.js'
import Loader from '../../components/common/Loader.jsx'
import BrandLogo from '../../components/common/BrandLogo.jsx'
import './Auth.css'

const getAuthReturnPath = (from) =>
  from?.pathname ? `${from.pathname}${from.search || ''}${from.hash || ''}` : '/dashboard'

const Register = ({ theme, onThemeChange }) => {
  const [formData, setFormData] = useState({
    fullname: '',
    username: '',
    email: '',
    password: '',
    confirmPassword: '',
  })
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)
  const [errors, setErrors] = useState({})
  const [resendMessage, setResendMessage] = useState('')
  const [resendError, setResendError] = useState('')
  const [verificationSession, setVerificationSession] = useState('')
  const [verificationError, setVerificationError] = useState('')
  const [registered, setRegistered] = useState(false)
  
  const { register, completeVerificationLogin } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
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
          if (!cancelled) {
            try {
              window.localStorage.removeItem('worksphere-return-after-verification')
            } catch (error) {
              console.error('Unable to clear the saved post-verification destination:', error)
            }
            navigate(getAuthReturnPath(location.state?.from), { replace: true })
          }
          return
        }
        if (!cancelled) timeoutId = window.setTimeout(checkVerification, 5000)
      } catch (error) {
        if (!cancelled) {
          verificationPoll.current = null
          setVerificationError(error.response?.data?.message || 'Automatic sign-in expired. You can sign in after verifying your email.')
          setVerificationSession('')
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
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }))
    }
  }

  const validate = () => {
    const newErrors = {}
    if (!formData.fullname.trim()) {
      newErrors.fullname = 'Full name is required'
    }
    if (!formData.username.trim()) {
      newErrors.username = 'Username is required'
    } else if (formData.username.length < 3) {
      newErrors.username = 'Username must be at least 3 characters'
    }
    if (!formData.email) {
      newErrors.email = 'Email is required'
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = 'Email is invalid'
    }
    if (!formData.password) {
      newErrors.password = 'Password is required'
    } else if (formData.password.length < 6) {
      newErrors.password = 'Password must be at least 6 characters'
    }
    if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = 'Passwords do not match'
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
    try {
      const registerData = {
        fullname: formData.fullname,
        username: formData.username,
        email: formData.email,
        password: formData.password,
      }
      const result = await register(registerData)
      if (!result?.verificationSession) {
        throw new Error('Registration succeeded, but automatic sign-in could not be started. You can sign in after verifying your email.')
      }
      if (location.state?.from) {
        try {
          window.localStorage.setItem(
            'worksphere-return-after-verification',
            getAuthReturnPath(location.state.from),
          )
        } catch (error) {
          console.error('Unable to preserve the invitation link after verification:', error)
        }
      }
      setVerificationSession(result.verificationSession)
      setRegistered(true)
    } catch (error) {
      console.error('Registration error:', error)
      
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
        // Backend sent a general message (e.g., "User with email or username already exists")
        setErrors({ general: backendMessage })
      } else {
        setErrors({ general: error.message || 'Registration failed. Please try again.' })
      }
    } finally {
      setLoading(false)
    }
  }

  const handleResendVerification = async () => {
    setResending(true)
    setResendMessage('')
    setResendError('')

    try {
      await authService.resendVerificationEmail(formData.email, verificationSession)
      setResendMessage('A new verification email has been sent.')
    } catch (error) {
      setResendError(error.response?.data?.message || 'Failed to resend verification email. Please try again.')
    } finally {
      setResending(false)
    }
  }

  if (registered) {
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
            <div className="success-state">
              <div className="success-icon">
                <CheckCircle size={48} />
              </div>
              <h2>Registration Successful!</h2>
              <p>
                A verification email was sent to <strong>{formData.email}</strong>. Verify your email to finish signing in.
                If it is not in your inbox, check your Spam or Promotions folder.
              </p>
              <div className="auth-success" role="status">
                This page will sign you in automatically as soon as you verify your email.
              </div>
              {verificationError && <div className="auth-error" role="alert">{verificationError}</div>}
              {resendMessage && <div className="auth-success" role="status">{resendMessage}</div>}
              {resendError && <div className="auth-error" role="alert">{resendError}</div>}
              <button
                type="button"
                className="btn btn-secondary btn-full"
                onClick={handleResendVerification}
                disabled={resending}
              >
                {resending ? <Loader size="sm" /> : 'Resend verification email'}
              </button>
              <Link to="/login" state={location.state} className="btn btn-primary btn-full">
                Go to Login
              </Link>
            </div>
          </div>
        </div>
      </div>
    )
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
            <h1 className="auth-title">Create account</h1>
            <p className="auth-subtitle">Join WorkSphere and manage your projects</p>
          </div>

          {errors.general && (
            <div className="auth-error">{errors.general}</div>
          )}

          <form onSubmit={handleSubmit} className="auth-form">
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Full Name</label>
                <div className={`input-wrapper ${errors.fullname ? 'error' : ''}`}>
                  <User size={18} className="input-icon" />
                  <input
                    type="text"
                    name="fullname"
                    className="form-input"
                    placeholder="Enter your full name"
                    value={formData.fullname}
                    onChange={handleChange}
                    disabled={loading}
                  />
                </div>
                {errors.fullname && <span className="form-error">{errors.fullname}</span>}
              </div>

              <div className="form-group">
                <label className="form-label">Username</label>
                <div className={`input-wrapper ${errors.username ? 'error' : ''}`}>
                  <User size={18} className="input-icon" />
                  <input
                    type="text"
                    name="username"
                    className="form-input"
                    placeholder="Choose a username"
                    value={formData.username}
                    onChange={handleChange}
                    disabled={loading}
                  />
                </div>
                {errors.username && <span className="form-error">{errors.username}</span>}
              </div>
            </div>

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
                  disabled={loading}
                />
              </div>
              {errors.email && <span className="form-error">{errors.email}</span>}
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Password</label>
                <div className={`input-wrapper ${errors.password ? 'error' : ''}`}>
                  <Lock size={18} className="input-icon" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    className="form-input"
                    placeholder="Create password"
                    value={formData.password}
                    onChange={handleChange}
                    disabled={loading}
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

              <div className="form-group">
                <label className="form-label">Confirm Password</label>
                <div className={`input-wrapper ${errors.confirmPassword ? 'error' : ''}`}>
                  <Lock size={18} className="input-icon" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="confirmPassword"
                    className="form-input"
                    placeholder="Confirm password"
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    disabled={loading}
                  />
                </div>
                {errors.confirmPassword && <span className="form-error">{errors.confirmPassword}</span>}
              </div>
            </div>

            <button 
              type="submit" 
              className="btn btn-primary btn-full"
              disabled={loading}
            >
              {loading ? (
                <Loader size="sm" />
              ) : (
                <>
                  Create Account <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>

          <div className="auth-footer">
            <p>
              Already have an account?{' '}
              <Link to="/login" state={location.state} className="auth-link">Sign in</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Register
