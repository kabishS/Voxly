import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { NEURAL_VOICES } from '../data/voices';
import {
  MOCK_AGENTS,
  MOCK_ANALYTICS,
  MOCK_DOCUMENTS,
  MOCK_WORKSPACE,
} from '../data/mockData';
import { isApiConfigured, voxlyApi } from '../services/api';

const VoxlyContext = createContext(null);

const EMPTY_WORKSPACE = {
  businessId: '',
  name: '',
  shortName: 'Workspace',
  plan: 'Starter',
  fallbackEmail: '',
  timezone: 'UTC',
  usedVoiceMinutes: 0,
  maxVoiceMinutes: 100,
  agentLimit: 1,
  storeTranscripts: true,
  piiRedaction: true,
  apiKey: '',
  webhookUrl: '',
  allowedDomains: [],
};

const EMPTY_ANALYTICS = {
  totalCalls: '0',
  growth: '0%',
  resolutionRate: '0%',
  avgLatency: '—',
  peakTraffic: '—',
  avgDuration: '0m 00s',
  callerCsat: '—',
  handoffRate: '0%',
  bars: [],
  latencyStages: [],
  recentSessions: [],
};

export function VoxlyProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('voxly_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [user, setUser] = useState(null);
  const [workspace, setWorkspace] = useState(() =>
    isApiConfigured() ? EMPTY_WORKSPACE : MOCK_WORKSPACE
  );
  const [agents, setAgents] = useState(() => (isApiConfigured() ? [] : MOCK_AGENTS));
  const [documents, setDocuments] = useState(() => (isApiConfigured() ? [] : MOCK_DOCUMENTS));
  const [selectedAgentId, setSelectedAgentId] = useState(null);
  const [analyticsByRange, setAnalyticsByRange] = useState(() =>
    isApiConfigured() ? {} : MOCK_ANALYTICS
  );
  const [loading, setLoading] = useState(() => isApiConfigured());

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

  const refreshWorkspaceData = useCallback(async () => {
    if (!isApiConfigured()) {
      setWorkspace(MOCK_WORKSPACE);
      setAgents(MOCK_AGENTS);
      setDocuments(MOCK_DOCUMENTS);
      setSelectedAgentId((prev) => prev || MOCK_AGENTS[0]?.id || null);
      setAnalyticsByRange(MOCK_ANALYTICS);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const [meRes, bizRes, agentsRes] = await Promise.allSettled([
        voxlyApi.auth.me(),
        voxlyApi.business.get(),
        voxlyApi.agents.list(),
      ]);

      if (meRes.status === 'fulfilled' && meRes.value) {
        const u = meRes.value.user || meRes.value;
        setUser(u);
      }

      if (bizRes.status === 'fulfilled' && bizRes.value) {
        const b = bizRes.value.business || bizRes.value;
        setWorkspace({ ...EMPTY_WORKSPACE, ...b });
      }

      if (agentsRes.status === 'fulfilled' && agentsRes.value) {
        const agentList = Array.isArray(agentsRes.value)
          ? agentsRes.value
          : agentsRes.value.agents || [];
        setAgents(agentList);
        setSelectedAgentId((prev) => prev || agentList[0]?.id || null);

        if (agentList.length > 0) {
          const docResults = await Promise.allSettled(
            agentList.map((a) => voxlyApi.documents.list(a.id))
          );
          const mergedDocs = docResults.flatMap((res) => {
            if (res.status !== 'fulfilled' || !res.value) return [];
            return Array.isArray(res.value) ? res.value : res.value.documents || [];
          });
          setDocuments(mergedDocs);
        } else {
          setDocuments([]);
        }
      }
    } catch (err) {
      showToast(err.message || 'Failed to load workspace data', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    refreshWorkspaceData();
  }, [refreshWorkspaceData]);

  const fetchAnalytics = useCallback(
    async (range = '30d') => {
      if (!isApiConfigured()) {
        const normalized = MOCK_ANALYTICS[range] || EMPTY_ANALYTICS;
        setAnalyticsByRange((prev) => ({ ...prev, [range]: normalized }));
        return normalized;
      }
      try {
        const data = await voxlyApi.analytics.overview(range);
        const normalized = { ...EMPTY_ANALYTICS, ...(data || {}) };
        setAnalyticsByRange((prev) => ({ ...prev, [range]: normalized }));
        return normalized;
      } catch (err) {
        showToast(err.message || 'Failed to load analytics', 'error');
        return EMPTY_ANALYTICS;
      }
    },
    [showToast]
  );

  const primaryAgent = useMemo(() => {
    return agents.find((a) => a.status === 'Live') || agents[0] || null;
  }, [agents]);

  const totalChunks = useMemo(
    () => documents.reduce((acc, doc) => acc + (Number(doc.chunks) || 0), 0),
    [documents]
  );

  // Agent Actions
  const createAgent = useCallback(
    async (payload) => {
      const voice = NEURAL_VOICES.find((v) => v.id === payload.voiceId) || NEURAL_VOICES[0];
      const slug =
        payload.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_|_$/g, '')
          .slice(0, 10) || 'agent';

      const agentBody = {
        name: payload.name.trim(),
        shortName: `${payload.name.trim().split(' ')[0]}-v1`,
        voiceId: voice.id,
        voiceLabel: `${voice.name} (${voice.accent.split('•')[1]?.trim() || 'Neural'})`,
        language: payload.language || 'English (US)',
        status: payload.publishNow ? 'Live' : 'Draft',
        calls30d: 0,
        resolutionRate: 0,
        avgLatencyMs: 0,
        description: payload.description.trim(),
        greeting:
          payload.greeting?.trim() ||
          `Hi, I'm ${payload.name.trim().split(' ')[0]}${workspace.shortName ? ` from ${workspace.shortName}` : ''}. How can I help you today?`,
        speakingSpeed: 1.0,
        turnTakingPauseMs: 450,
        buttonLabel: 'Talk to Support',
        screenPosition: 'bottom-right',
        theme: 'cobalt',
        websiteWidget: Boolean(payload.publishNow),
        bargeIn: true,
        humanHandoff: true,
        handoffConfidence: 70,
        domain: payload.domain?.trim() || workspace.allowedDomains[0] || '',
        verifiedAt: payload.publishNow ? 'Just now' : 'Not installed',
      };

      if (isApiConfigured()) {
        try {
          const created = await voxlyApi.agents.create(agentBody);
          const newAgent = created?.agent || created;
          setAgents((prev) => [newAgent, ...prev]);
          setSelectedAgentId(newAgent.id);
          showToast(`Created Voice Agent "${newAgent.name}"`);
          return newAgent;
        } catch (err) {
          showToast(err.message || 'Failed to create agent', 'error');
          throw err;
        }
      }

      const newAgent = {
        id: `agt_${slug}_${Math.random().toString(16).slice(2, 8)}`,
        ...agentBody,
      };
      setAgents((prev) => [newAgent, ...prev]);
      setSelectedAgentId(newAgent.id);
      showToast(`Created Voice Agent "${newAgent.name}"`);
      return newAgent;
    },
    [showToast, workspace.allowedDomains, workspace.shortName]
  );

  const updateAgent = useCallback(
    async (agentId, patch, toastMessage) => {
      if (isApiConfigured()) {
        try {
          await voxlyApi.agents.update(agentId, patch);
        } catch (err) {
          showToast(err.message || 'Failed to update agent', 'error');
          return;
        }
      }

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
    async (agentId) => {
      if (isApiConfigured()) {
        try {
          await voxlyApi.agents.remove(agentId);
        } catch (err) {
          showToast(err.message || 'Failed to delete agent', 'error');
          return;
        }
      }

      setAgents((prev) => {
        const next = prev.filter((a) => a.id !== agentId);
        if (selectedAgentId === agentId) {
          setSelectedAgentId(next[0]?.id || null);
        }
        return next;
      });
      showToast('Voice Agent removed');
    },
    [selectedAgentId, showToast]
  );

  // Document Actions
  const uploadDocuments = useCallback(
    async (files, agentId, category = 'Help & FAQs') => {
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

      const targetAgentId = agentId || primaryAgent?.id || '';

      if (isApiConfigured()) {
        if (!targetAgentId) {
          return { added: 0, errors: ['Create a Voice Agent before uploading PDFs.'] };
        }
        const uploadedDocs = [];
        for (const file of validFiles) {
          const formData = new FormData();
          formData.append('file', file);
          formData.append('category', category);
          try {
            const res = await voxlyApi.documents.upload(targetAgentId, formData);
            const doc = res?.document || res;
            if (doc) uploadedDocs.push(doc);
          } catch (err) {
            errors.push(`${file.name}: ${err.message || 'Upload failed'}`);
          }
        }
        if (uploadedDocs.length > 0) {
          setDocuments((prev) => [...uploadedDocs, ...prev]);
          showToast(
            `Uploaded ${uploadedDocs.length} PDF${uploadedDocs.length > 1 ? 's' : ''} for indexing`
          );
        }
        return { added: uploadedDocs.length, errors };
      }

      const newDocs = validFiles.map((file, idx) => {
        const kb = file.size / 1024;
        const sizeLabel =
          kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(kb))} KB`;
        return {
          id: `doc_${Date.now()}_${idx}`,
          fileName: file.name,
          category,
          agentId: targetAgentId,
          chunks: 0,
          sizeLabel,
          sizeBytes: file.size || 0,
          updatedAt: 'Just now',
          status: 'Queued',
          progress: 0,
        };
      });

      setDocuments((prev) => [...newDocs, ...prev]);
      showToast(
        `Queued ${newDocs.length} PDF${newDocs.length > 1 ? 's' : ''} (connect backend to index)`
      );
      return { added: newDocs.length, errors };
    },
    [primaryAgent, showToast]
  );

  const reprocessDocument = useCallback(
    async (docId) => {
      if (isApiConfigured()) {
        try {
          const res = await voxlyApi.documents.reprocess(docId);
          const updated = res?.document || res;
          setDocuments((prev) =>
            prev.map((doc) =>
              doc.id === docId
                ? { ...doc, ...(updated || {}), status: 'Chunking', updatedAt: 'Just now' }
                : doc
            )
          );
          showToast('Re-indexing PDF chunks...');
          return;
        } catch (err) {
          showToast(err.message || 'Failed to reprocess document', 'error');
          return;
        }
      }
      showToast('Connect backend API to reprocess PDF chunks');
    },
    [showToast]
  );

  const reassignDocument = useCallback(
    async (docId, agentId) => {
      if (isApiConfigured()) {
        try {
          const res = await voxlyApi.documents.update(docId, { agentId });
          const updated = res?.document || res;
          setDocuments((prev) =>
            prev.map((doc) => (doc.id === docId ? { ...doc, ...(updated || { agentId }) } : doc))
          );
          showToast('Updated document agent assignment');
          return;
        } catch (err) {
          showToast(err.message || 'Failed to reassign document', 'error');
          return;
        }
      }
      setDocuments((prev) =>
        prev.map((doc) => (doc.id === docId ? { ...doc, agentId, updatedAt: 'Just now' } : doc))
      );
      showToast('Updated document agent assignment');
    },
    [showToast]
  );

  const deleteDocument = useCallback(
    async (docId) => {
      if (isApiConfigured()) {
        try {
          await voxlyApi.documents.remove(docId);
        } catch (err) {
          showToast(err.message || 'Failed to remove document', 'error');
          return;
        }
      }
      setDocuments((prev) => prev.filter((doc) => doc.id !== docId));
      showToast('Document removed from Knowledge Base');
    },
    [showToast]
  );

  // Workspace Actions
  const updateWorkspace = useCallback(
    async (patch, toastMessage) => {
      if (isApiConfigured()) {
        try {
          const res = await voxlyApi.business.update(patch);
          const updated = res?.business || res;
          setWorkspace((prev) => ({ ...prev, ...(updated || patch) }));
          if (toastMessage) showToast(toastMessage);
          return;
        } catch (err) {
          showToast(err.message || 'Failed to update workspace', 'error');
          return;
        }
      }
      setWorkspace((prev) => ({ ...prev, ...patch }));
      if (toastMessage) showToast(toastMessage);
    },
    [showToast]
  );

  const rotateApiKey = useCallback(async () => {
    if (isApiConfigured()) {
      try {
        const res = await voxlyApi.business.update({ rotateApiKey: true });
        const nextKey = res?.apiKey || res?.business?.apiKey || '';
        setWorkspace((prev) => ({ ...prev, apiKey: nextKey }));
        showToast('New live secret key generated');
        return nextKey;
      } catch (err) {
        showToast(err.message || 'Failed to rotate API key', 'error');
        return '';
      }
    }
    showToast('Connect backend API to generate and rotate live secret keys');
    return '';
  }, [showToast]);

  const authenticateUser = useCallback(
    async ({ mode, email, password, companyName, plan }) => {
      const cleanEmail = email?.trim() || '';
      if (isApiConfigured()) {
        const res =
          mode === 'signup'
            ? await voxlyApi.auth.register({
                email: cleanEmail,
                password,
                companyName: companyName?.trim(),
                ...(plan ? { plan } : {}),
              })
            : await voxlyApi.auth.login({ email: cleanEmail, password });
        if (res?.user) setUser(res.user);
        await refreshWorkspaceData();
        showToast(`Signed in as ${cleanEmail}`);
        return res;
      }

      const localPart = cleanEmail.split('@')[0] || 'User';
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

      setUser({
        userId: `usr_${Date.now()}`,
        email: cleanEmail,
        name: formattedName || 'User',
        initials: initials || 'U',
        role: 'Business Owner',
      });

      if (companyName && companyName.trim()) {
        setWorkspace((prev) => ({
          ...prev,
          name: companyName.trim(),
          shortName: companyName.trim().replace(/\s+(Inc\.|LLC|Ltd\.?)$/i, ''),
          fallbackEmail: prev.fallbackEmail || cleanEmail,
        }));
      }
      showToast(`Workspace ready for ${cleanEmail}`);
      return null;
    },
    [refreshWorkspaceData, showToast]
  );

  const deleteWorkspace = useCallback(async () => {
    if (isApiConfigured()) {
      await voxlyApi.business.remove();
    }
    setUser(null);
    setWorkspace(EMPTY_WORKSPACE);
    setAgents([]);
    setDocuments([]);
    setSelectedAgentId(null);
    setAnalyticsByRange({});
  }, []);

  const signOutUser = useCallback(async () => {
    if (isApiConfigured()) {
      try {
        await voxlyApi.auth.logout();
      } catch {
        // Proceed with local cleanup
      }
    }
    setUser(null);
    setWorkspace(EMPTY_WORKSPACE);
    setAgents([]);
    setDocuments([]);
    setSelectedAgentId(null);
    setAnalyticsByRange({});
  }, []);

  const testAgentQuery = useCallback(
    async (agentId, message) => {
      if (!isApiConfigured()) {
        throw new Error('Backend API is not configured. Set VITE_API_BASE_URL to test live RAG responses.');
      }
      const res = await voxlyApi.agents.test(agentId, { message });
      // Refresh usage, agent call counts, and analytics in the background
      Promise.allSettled([
        voxlyApi.business.get().then((b) => {
          const biz = b?.business || b;
          if (biz) setWorkspace((prev) => ({ ...prev, ...biz }));
        }),
        voxlyApi.agents.list().then((a) => {
          const list = Array.isArray(a) ? a : a?.agents || [];
          setAgents(list);
        }),
        fetchAnalytics('30d'),
      ]).catch(() => {});
      return res;
    },
    [fetchAnalytics]
  );

  // Poll indexing status while any uploaded document is still processing
  useEffect(() => {
    if (!isApiConfigured()) return undefined;
    const pending = documents.filter((d) => d.status === 'Chunking' || d.status === 'Queued');
    if (pending.length === 0) return undefined;

    const timer = setInterval(async () => {
      const updates = await Promise.allSettled(
        pending.map((d) => voxlyApi.documents.status(d.id))
      );
      setDocuments((prev) =>
        prev.map((doc) => {
          const idx = pending.findIndex((p) => p.id === doc.id);
          if (idx === -1) return doc;
          const res = updates[idx];
          if (res?.status !== 'fulfilled' || !res.value) return doc;
          const fresh = res.value.document || res.value;
          return { ...doc, ...fresh };
        })
      );
    }, 1500);

    return () => clearInterval(timer);
  }, [documents]);

  const value = {
    theme,
    setTheme,
    toggleTheme,
    isLiveApi: isApiConfigured(),
    loading,
    user,
    workspace,
    agents,
    documents,
    selectedAgentId,
    setSelectedAgentId,
    primaryAgent,
    totalChunks,
    analyticsByRange,
    fetchAnalytics,
    refreshWorkspaceData,
    createAgent,
    updateAgent,
    deleteAgent,
    uploadDocuments,
    reprocessDocument,
    reassignDocument,
    deleteDocument,
    updateWorkspace,
    deleteWorkspace,
    rotateApiKey,
    authenticateUser,
    signOutUser,
    testAgentQuery,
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
