import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { VoxlyProvider } from './context/VoxlyContext';
import { SystemUpdateScreen } from './components/SystemUpdateScreen';
import { RouteSeo } from './components/RouteSeo';
import LandingPage from './pages/LandingPage';
import AuthPage from './pages/AuthPage';
import Dashboard from './pages/Dashboard';
import KnowledgeBase from './pages/KnowledgeBase';
import VoiceAgents from './pages/VoiceAgents';
import VoiceStudio from './pages/VoiceStudio';
import EmbedIntegration from './pages/EmbedIntegration';
import Analytics from './pages/Analytics';
import Billing from './pages/Billing';
import Settings from './pages/Settings';

export default function App() {
  return (
    <VoxlyProvider>
      <SystemUpdateScreen />
      <BrowserRouter>
        <RouteSeo />
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/knowledge-base" element={<KnowledgeBase />} />
          <Route path="/voice-agents" element={<VoiceAgents />} />
          <Route path="/voice-studio" element={<VoiceStudio />} />
          <Route path="/embed" element={<EmbedIntegration />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/billing" element={<Billing />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </VoxlyProvider>
  );
}
