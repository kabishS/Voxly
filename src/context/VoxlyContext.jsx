import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  INITIAL_AGENTS,
  INITIAL_DOCUMENTS,
  INITIAL_USER,
  INITIAL_WORKSPACE,
  NEURAL_VOICES,
} from '../data/mockData';
import { isApiConfigured } from '../services/api';

const VoxlyContext = createContext(null);

export function VoxlyProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('voxly_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [user, setUser] = useState(INITIAL_USER);
  const [workspace, setWorkspace] = useState(INITIAL_WORKSPACE);
  const [agents, setAgents] = useState(INITIAL_AGENTS);
  const [documents, setDocuments] = useState(INITIAL_DOCUMENTS);
  const [selectedAgentId, setSelectedAgentId] = useState(INITIAL_AGENTS[0].id);

  // Global modal triggers (available from Top Header on every dashboard page)
  const [testModalAgentId, setTestModalAgentId] = useState(null);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);

  // Toast state
  const [toast, setToast] = useState(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('voxly_theme', theme);
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }, [theme]);

  const showToast = useCallback((message, tone = 'default') => {
    setToast({ id: Date.now(), message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const primaryAgent = useMemo(() => {
    return agents.find((a) => a.status === 'Live') || agents[0] || null;
  }, [agents]);

  const totalChunks = useMemo(
    () => documents.reduce((acc, doc) => acc + (Number(doc.chunks) || 0), 0),
    [documents]
  );

  // Agent Actions
  const createAgent = useCallback(
    (payload) => {
      const voice = NEURAL_VOICES.find((v) => v.id === payload.voiceId) || NEURAL_VOICES[0];
      const slug = payload.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 10) || 'agent';
      const newAgent = {
        id: `agt_${slug}_${Math.random().toString(16).slice(2, 8)}`,
        name: payload.name.trim(),
        shortName: `${payload.name.trim().split(' ')[0]}-v1`,
        voiceId: voice.id,
        voiceLabel: `${voice.name} (${voice.accent.split('•')[1]?.trim() || 'Neural'})`,
        language: payload.language || 'English (US)',
        status: payload.publishNow ? 'Live' : 'Draft',
        calls30d: 0,
        resolutionRate: 0,
        avgLatencyMs: 405,
        description: payload.description.trim(),
        greeting:
          payload.greeting?.trim() ||
          `Hi, I'm ${payload.name.trim().split(' ')[0]} from ${workspace.shortName}. How can I help you today?`,
        speakingSpeed: 1.0,
        turnTakingPauseMs: 450,
        buttonLabel: 'Talk to Support',
        screenPosition: 'bottom-right',
        theme: 'cobalt',
        websiteWidget: Boolean(payload.publishNow),
        bargeIn: true,
        humanHandoff: true,
        handoffConfidence: 70,
        domain: payload.domain?.trim() || workspace.allowedDomains[0] || 'app.acmecloud.io',
        verifiedAt: payload.publishNow ? 'Just now' : 'Not installed',
      };
      setAgents((prev) => [newAgent, ...prev]);
      setSelectedAgentId(newAgent.id);
      showToast(`Created Voice Agent "${newAgent.name}"`);
      return newAgent;
    },
    [showToast, workspace.allowedDomains, workspace.shortName]
  );

  const updateAgent = useCallback(
    (agentId, patch, toastMessage) => {
      setAgents((prev) =>
        prev.map((agent) => {
          if (agent.id !== agentId) return agent;
          const updated = { ...agent, ...patch };
          if (patch.voiceId) {
            const voice = NEURAL_VOICES.find((v) => v.id === patch.voiceId);
            if (voice) {
              updated.voiceLabel = `${voice.name} (${voice.accent.split('•')[1]?.trim() || 'Neural'})`;
            }
          }
          return updated;
        })
      );
      if (toastMessage) showToast(toastMessage);
    },
    [showToast]
  );

  const deleteAgent = useCallback(
    (agentId) => {
      setAgents((prev) => {
        const next = prev.filter((a) => a.id !== agentId);
        if (selectedAgentId === agentId && next[0]) {
          setSelectedAgentId(next[0].id);
        }
        return next;
      });
      showToast('Voice Agent removed');
    },
    [selectedAgentId, showToast]
  );

  // Document Actions
  const uploadDocuments = useCallback(
    (files, agentId, category = 'Help & FAQs') => {
      const validFiles = [];
      const errors = [];

      Array.from(files).forEach((file) => {
        const isPdf =
          file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
        if (!isPdf) {
          errors.push(`${file.name}: Only PDF files are supported.`);
          return;
        }
        if (file.size > 25 * 1024 * 1024) {
          errors.push(`${file.name}: Exceeds 25 MB limit.`);
          return;
        }
        validFiles.push(file);
      });

      if (validFiles.length === 0) {
        return { added: 0, errors };
      }

      const newDocs = validFiles.map((file, idx) => {
        const kb = file.size / 1024;
        const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.max(12, Math.round(kb))} KB`;
        const estChunks = Math.max(18, Math.min(260, Math.round((file.size || 250000) / 18000)));
        return {
          id: `doc_${Date.now()}_${idx}`,
          fileName: file.name,
          category,
          agentId: agentId || primaryAgent?.id || 'agt_aria_9f3c2a1b',
          chunks: estChunks,
          sizeLabel,
          sizeBytes: file.size || 250000,
          updatedAt: 'Just now',
          status: 'Chunking',
          progress: 24,
        };
      });

      setDocuments((prev) => [...newDocs, ...prev]);
      showToast(
        `Queued ${newDocs.length} PDF${newDocs.length > 1 ? 's' : ''} for vector indexing`
      );

      // Simulate realistic ingestion steps in local preview mode
      newDocs.forEach((doc) => {
        setTimeout(() => {
          setDocuments((prev) =>
            prev.map((item) =>
              item.id === doc.id ? { ...item, progress: 72, status: 'Chunking' } : item
            )
          );
        }, 700);
        setTimeout(() => {
          setDocuments((prev) =>
            prev.map((item) =>
              item.id === doc.id
                ? { ...item, progress: 100, status: 'Indexed', updatedAt: 'Just now' }
                : item
            )
          );
          showToast(`${doc.fileName} indexed (${doc.chunks} chunks)`);
        }, 1600);
      });

      return { added: newDocs.length, errors };
    },
    [primaryAgent, showToast]
  );

  const reprocessDocument = useCallback(
    (docId) => {
      setDocuments((prev) =>
        prev.map((doc) =>
          doc.id === docId ? { ...doc, status: 'Chunking', progress: 35, updatedAt: 'Just now' } : doc
        )
      );
      showToast('Re-indexing PDF chunks...');
      setTimeout(() => {
        setDocuments((prev) =>
          prev.map((doc) =>
            doc.id === docId ? { ...doc, status: 'Indexed', progress: 100, updatedAt: 'Just now' } : doc
          )
        );
        showToast('Document re-indexed into vector memory');
      }, 1100);
    },
    [showToast]
  );

  const reassignDocument = useCallback(
    (docId, agentId) => {
      setDocuments((prev) =>
        prev.map((doc) => (doc.id === docId ? { ...doc, agentId, updatedAt: 'Just now' } : doc))
      );
      showToast('Updated document agent assignment');
    },
    [showToast]
  );

  const deleteDocument = useCallback(
    (docId) => {
      setDocuments((prev) => prev.filter((doc) => doc.id !== docId));
      showToast('Document removed from Knowledge Base');
    },
    [showToast]
  );

  // Workspace Actions
  const updateWorkspace = useCallback(
    (patch, toastMessage) => {
      setWorkspace((prev) => ({ ...prev, ...patch }));
      if (toastMessage) showToast(toastMessage);
    },
    [showToast]
  );

  const rotateApiKey = useCallback(() => {
    const suffix = Math.random().toString(16).slice(2, 10) + Math.random().toString(16).slice(2, 10);
    const nextKey = `vx_live_${suffix.slice(0, 20)}`;
    setWorkspace((prev) => ({ ...prev, apiKey: nextKey }));
    showToast('New live secret key generated');
    return nextKey;
  }, [showToast]);

  const signInDemoUser = useCallback(
    ({ email, companyName }) => {
      const cleanEmail = email?.trim() || 'sarah@acmecloud.io';
      const localPart = cleanEmail.split('@')[0] || 'Sarah';
      const formattedName = localPart
        .split(/[._-]+/)
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ');
      const initials = formattedName
        .split(' ')
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();

      setUser((prev) => ({
        ...prev,
        email: cleanEmail,
        name: formattedName || prev.name,
        initials: initials || prev.initials,
      }));

      if (companyName && companyName.trim()) {
        setWorkspace((prev) => ({
          ...prev,
          name: companyName.trim(),
          shortName: companyName.trim().replace(/\s+(Inc\.|LLC|Ltd\.?)$/i, ''),
        }));
      }
      showToast(`Workspace ready for ${cleanEmail}`);
    },
    [showToast]
  );

  const value = {
    theme,
    setTheme,
    toggleTheme,
    isLiveApi: isApiConfigured(),
    user,
    workspace,
    agents,
    documents,
    selectedAgentId,
    setSelectedAgentId,
    primaryAgent,
    totalChunks,
    createAgent,
    updateAgent,
    deleteAgent,
    uploadDocuments,
    reprocessDocument,
    reassignDocument,
    deleteDocument,
    updateWorkspace,
    rotateApiKey,
    signInDemoUser,
    testModalAgentId,
    openTestModal: (agentId) =>
      setTestModalAgentId(agentId || primaryAgent?.id || agents[0]?.id || null),
    closeTestModal: () => setTestModalAgentId(null),
    uploadModalOpen,
    openUploadModal: () => setUploadModalOpen(true),
    closeUploadModal: () => setUploadModalOpen(false),
    toast,
    showToast,
  };

  return <VoxlyContext.Provider value={value}>{children}</VoxlyContext.Provider>;
}

export function useVoxly() {
  const ctx = useContext(VoxlyContext);
  if (!ctx) {
    throw new Error('useVoxly must be used inside VoxlyProvider');
  }
  return ctx;
}
