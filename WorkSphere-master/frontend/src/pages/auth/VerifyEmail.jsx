import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CheckCircle } from 'lucide-react'
import authService from '../../services/authService.js'
import Loader from '../../components/common/Loader.jsx'
import './Auth.css'

const VerifyEmail = () => {
  const { token } = useParams()
  const [loading, setLoading] = useState(false)
  const [verified, setVerified] = useState(false)
  const [error, setError] = useState('')

  const handleVerify = async () => {
    setLoading(true)
    setError('')
    try {
      await authService.verifyEmail(token)
      setVerified(true)
    } catch (requestError) {
      setError(
        requestError.response?.data?.message || 'Email verification failed. Please request a new link.',
      )
    } finally {
      setLoading(false)
    }
  }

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
          {verified ? (
            <div className="success-state">
              <div className="success-icon">
                <CheckCircle size={48} />
              </div>
              <Link to="/login" className="btn btn-primary btn-full">
                Continue to login
              </Link>
            </div>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-primary btn-full"
                onClick={handleVerify}
                disabled={loading}
              >
                {loading ? <Loader size="sm" /> : 'Verify email'}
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
