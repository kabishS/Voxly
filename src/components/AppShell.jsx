import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useVoxly } from '../context/VoxlyContext';
import { Header } from './Header';
import { TestVoiceAgentModal, UploadPdfModal } from './Modals';
import { Sidebar } from './Sidebar';

export function AppShell({ title, narrow = false, banner = null, children }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { toast } = useVoxly();

  return (
    <div className="app-shell">
      <Sidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />

      <div className="app-main-shell">
        <Header title={title} onOpenMobileMenu={() => setMobileOpen(true)} />

        {banner}

        <main className={`app-workspace ${narrow ? 'app-workspace--narrow' : ''}`}>
          {children}
        </main>
      </div>

      <TestVoiceAgentModal />
      <UploadPdfModal />

      {toast && (
        <div className="toast-banner" role="status" aria-live="polite">
          <CheckCircle2 size={16} aria-hidden="true" />
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
