/**
 * Registration page for creating a new Quilio account.
 */
import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuthStore from '../store/authStore';
import Auth11 from '../components/auth/Auth11';

/**
 * Render the account registration page.
 * @returns {JSX.Element}
 */
export default function Register() {
  const { register, googleLogin, isLoading, error, clearError } = useAuthStore();
  const navigate = useNavigate();
  const [localError, setLocalError] = useState('');

  const handleSubmit = async ({ name, email, password, confirmPassword }) => {
    setLocalError('');
    clearError?.();
    if (!name || name.trim().length < 2) {
      setLocalError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!email || !email.includes('@')) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (!password || password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }
    const result = await register(name.trim(), email.trim(), password);
    if (result?.success) navigate('/home');
    else setLocalError(result?.message || error || 'Registration failed');
  };

  const handleGoogle = useCallback(
    async (credential) => {
      setLocalError('');
      clearError?.();
      const result = await googleLogin(credential);
      if (result?.success) navigate('/home');
      else setLocalError(result?.message || 'Google sign-in failed');
    },
    [googleLogin, clearError, navigate]
  );

  return (
    <Auth11
      mode="register"
      onSubmit={handleSubmit}
      onGoogleCredential={handleGoogle}
      isLoading={isLoading}
      errorMessage={localError || error || ''}
    />
  );
}
