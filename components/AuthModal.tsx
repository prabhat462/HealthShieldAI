import React, { useState } from 'react';
import { User } from '../types';
import { loginUser, registerUser } from '../services/localBackend';

interface AuthModalProps {
  isOpen: boolean;
  initialMode: 'login' | 'signup';
  onClose: () => void;
  onLoginSuccess: (user: User) => void;
}

const AuthModal: React.FC<AuthModalProps> = ({ isOpen, initialMode, onClose, onLoginSuccess }) => {
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Reset state when opening/changing modes if needed, 
  // but for simplicity we keep inputs for now.

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      let user: User;
      if (mode === 'signup') {
        if (!name || !email || !password) throw new Error("All fields are required");
        user = await registerUser(name, email, password);
      } else {
        if (!email || !password) throw new Error("All fields are required");
        user = await loginUser(email, password);
      }
      onLoginSuccess(user);
      onClose();
    } catch (err: any) {
      setError(err.message || "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm animate-fade-in">
        <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden flex flex-col">
            <div className="px-8 pt-8 pb-6">
                 <div className="text-center mb-8">
                     <span className="text-4xl">🩺</span>
                     <h2 className="mt-4 text-2xl font-bold text-gray-900">
                         {mode === 'login' ? 'Welcome Back' : 'Create Account'}
                     </h2>
                     <p className="mt-2 text-sm text-gray-500">
                         {mode === 'login' 
                            ? 'Enter your details to access your health locker.' 
                            : 'Join HealthShield AI to protect your health finance.'}
                     </p>
                 </div>

                 {error && (
                     <div className="mb-4 bg-red-50 border border-red-200 text-red-600 text-sm p-3 rounded-lg flex items-center gap-2">
                         <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                         {error}
                     </div>
                 )}

                 <form onSubmit={handleSubmit} className="space-y-4">
                     {mode === 'signup' && (
                         <div>
                             <label className="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
                             <input 
                                type="text" 
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                className="w-full px-4 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-shadow outline-none"
                                placeholder="John Doe"
                             />
                         </div>
                     )}
                     
                     <div>
                         <label className="block text-sm font-medium text-gray-700 mb-1">Email Address</label>
                         <input 
                            type="email" 
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full px-4 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-shadow outline-none"
                            placeholder="john@example.com"
                         />
                     </div>

                     <div>
                         <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
                         <input 
                            type="password" 
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full px-4 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-shadow outline-none"
                            placeholder="••••••••"
                         />
                     </div>

                     <button 
                        type="submit" 
                        disabled={loading}
                        className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 px-4 rounded-xl shadow-lg transition-all transform active:scale-95 disabled:opacity-70 disabled:active:scale-100 mt-2"
                     >
                        {loading ? 'Processing...' : (mode === 'login' ? 'Sign In' : 'Sign Up')}
                     </button>
                 </form>
            </div>

            <div className="bg-gray-50 px-8 py-4 border-t border-gray-100 text-center">
                <p className="text-sm text-gray-600">
                    {mode === 'login' ? "Don't have an account? " : "Already have an account? "}
                    <button 
                        onClick={() => {
                            setMode(mode === 'login' ? 'signup' : 'login');
                            setError('');
                        }} 
                        className="text-indigo-600 font-bold hover:underline"
                    >
                        {mode === 'login' ? 'Sign Up' : 'Log In'}
                    </button>
                </p>
                <button onClick={onClose} className="mt-4 text-xs text-gray-400 hover:text-gray-600">Cancel</button>
            </div>
        </div>
    </div>
  );
};

export default AuthModal;