import React, { useState, useEffect } from 'react';
import Header from './components/Header';
import LandingPage from './components/LandingPage';
import Dashboard from './components/Dashboard';
import Footer from './components/Footer';

// Modals
import ChatbotSection from './components/ChatbotSection';
import PolicyAssistantModal from './components/PolicyAssistantModal';
import HealthLocker from './components/HealthLocker';
import PolicyComparisonModal from './components/PolicyComparisonModal';
import ClaimAssessmentModal from './components/ClaimAssessmentModal';
import AuthModal from './components/AuthModal';

import { User, DriveFile } from './types';
import { localGetFiles, localUploadFile } from './services/localBackend';

function App() {
  const [isChatModalOpen, setIsChatModalOpen] = useState(false);
  const [isPolicyModalOpen, setIsPolicyModalOpen] = useState(false);
  const [isLockerOpen, setIsLockerOpen] = useState(false);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [isAssessOpen, setIsAssessOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  
  // Initialize user state from localStorage to persist session on refresh
  const [user, setUser] = useState<User | null>(() => {
    try {
        const savedSession = localStorage.getItem('healthshield_session');
        if (savedSession) {
            const { user, expiry } = JSON.parse(savedSession);
            // Check if session is still valid (1 hour window)
            if (new Date().getTime() < expiry) {
                return user;
            } else {
                localStorage.removeItem('healthshield_session');
            }
        }
    } catch (e) {
        console.error("Failed to parse session", e);
        localStorage.removeItem('healthshield_session');
    }
    return null;
  });

  const [lockerFiles, setLockerFiles] = useState<DriveFile[]>([]);

  // Wrapper to handle persistence when updating user state
  const handleSetUser = (newUser: User | null) => {
    if (newUser) {
        const expiry = new Date().getTime() + (60 * 60 * 1000); // 1 hour from now
        localStorage.setItem('healthshield_session', JSON.stringify({ user: newUser, expiry }));
    } else {
        localStorage.removeItem('healthshield_session');
    }
    setUser(newUser);
  };

  const handleOpenAuth = (mode: 'login' | 'signup') => {
      setAuthMode(mode);
      setIsAuthModalOpen(true);
  };

  // Initial load of files if user is present (fetched from LocalDB)
  useEffect(() => {
    if (user) {
        localGetFiles(user.email)
            .then(files => setLockerFiles(files))
            .catch(err => console.log("Failed to load docs", err));
    } else {
        setLockerFiles([]);
    }
  }, [user]);

  const handleUpload = async (file: File, folder: 'insurance' | 'reports') => {
      if(!user) return;
      try {
          const newFile = await localUploadFile(file, folder, user.email);
          setLockerFiles(prev => [...prev, newFile]);
      } catch (e) {
          console.error("Upload failed", e);
          alert("Failed to save file locally.");
      }
  };

  return (
    <div className="flex flex-col min-h-screen">
      <Header 
        onOpenChat={() => setIsChatModalOpen(true)} 
        onOpenPolicy={() => setIsPolicyModalOpen(true)}
        onOpenLocker={() => setIsLockerOpen(true)}
        onOpenCompare={() => setIsCompareOpen(true)}
        onOpenAssess={() => setIsAssessOpen(true)}
        onOpenAuth={handleOpenAuth}
        user={user}
        setUser={handleSetUser}
      />
      
      <main>
          {user ? (
            <Dashboard 
                user={user}
                files={lockerFiles}
                onOpenChat={() => setIsChatModalOpen(true)}
                onOpenLocker={() => setIsLockerOpen(true)}
                onOpenCompare={() => setIsCompareOpen(true)}
                onOpenAssess={() => setIsAssessOpen(true)}
                onOpenPolicy={() => setIsPolicyModalOpen(true)}
            />
          ) : (
            <LandingPage onOpenAuth={handleOpenAuth} />
          )}
      </main>

      {/* Only show Footer on Landing Page to maximize workspace on Dashboard */}
      {!user && <Footer />}
      
      {/* Modals */}
      
      <ChatbotSection 
          isModalOpen={isChatModalOpen} 
          setIsModalOpen={setIsChatModalOpen} 
          user={user}
          lockerFiles={lockerFiles}
      />
      
      <PolicyAssistantModal 
        isOpen={isPolicyModalOpen} 
        onClose={() => setIsPolicyModalOpen(false)} 
      />
      
      <HealthLocker 
        isOpen={isLockerOpen}
        onClose={() => setIsLockerOpen(false)}
        user={user}
        files={lockerFiles}
        onUpload={handleUpload}
      />
      
      <PolicyComparisonModal 
        isOpen={isCompareOpen}
        onClose={() => setIsCompareOpen(false)}
        files={lockerFiles}
      />
      
      <ClaimAssessmentModal
        isOpen={isAssessOpen}
        onClose={() => setIsAssessOpen(false)}
        files={lockerFiles}
        user={user}
      />

      <AuthModal 
        isOpen={isAuthModalOpen}
        initialMode={authMode}
        onClose={() => setIsAuthModalOpen(false)}
        onLoginSuccess={(u) => handleSetUser(u)}
      />
    </div>
  );
}

export default App;