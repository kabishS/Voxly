import React, { useEffect, useRef, useState } from 'react';
import {
  CloudUpload,
  FileText,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { MOCK_QA_KNOWLEDGE, NEURAL_VOICES } from '../data/mockData';
import { useVoxly } from '../context/VoxlyContext';
import { Badge, Button } from './Buttons';
import { WaveformBars } from './VoxlyLogo';

export function Modal({ open, onClose, title, subtitle, large = false, children }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`modal-card ${large ? 'modal-card--lg' : ''}`}>
        <header className="flex-between divider-bottom">
          <div className="stack-xs">
            <h2 className="text-headline-sm" style={{ color: 'var(--color-on-surface)' }}>
              {title}
            </h2>
            {subtitle && <p className="text-body-sm muted-text">{subtitle}</p>}
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close modal">
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}

const SAMPLE_PROMPTS = [
  'Does Pro include SOC 2 audit logs?',
  'How do I verify webhooks?',
  'What is your hardware warranty?',
];

export function TestVoiceAgentModal() {
  const { agents, documents, testModalAgentId, closeTestModal, showToast } = useVoxly();
  const [activeAgentId, setActiveAgentId] = useState(testModalAgentId || agents[0]?.id);
  const [question, setQuestion] = useState('');
  const [stage, setStage] = useState('idle'); // idle | listening | retrieving | speaking | error
  const [speechEnabled, setSpeechEnabled] = useState(true);
  const [micSupported] = useState(
    () => typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)
  );
  const [transcript, setTranscript] = useState([]);
  const recognitionRef = useRef(null);

  useEffect(() => {
    if (testModalAgentId) {
      setActiveAgentId(testModalAgentId);
      const target = agents.find((a) => a.id === testModalAgentId) || agents[0];
      setStage('idle');
      setTranscript(
        target
          ? [
              {
                role: 'agent',
                text: target.greeting,
                source: 'Opening greeting',
                latencyMs: null,
              },
            ]
          : []
      );
    } else {
      window.speechSynthesis?.cancel();
      recognitionRef.current?.stop();
    }
  }, [testModalAgentId, agents]);

  const activeAgent = agents.find((a) => a.id === activeAgentId) || agents[0];
  const agentDocs = documents.filter((d) => d.agentId === activeAgent?.id);

  const speakResponse = (text) => {
    if (!speechEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const voiceMeta = NEURAL_VOICES.find((v) => v.id === activeAgent?.voiceId);
      utterance.rate = Number(activeAgent?.speakingSpeed || 1.0);
      utterance.pitch = voiceMeta?.pitch || 1.0;
      utterance.lang = voiceMeta?.lang || 'en-US';
      utterance.onend = () => setStage('idle');
      window.speechSynthesis.speak(utterance);
    } catch {
      // Graceful fallback if speech synthesis is blocked
    }
  };

  const runVoiceQuery = (rawPrompt) => {
    const query = rawPrompt.trim();
    if (!query || stage === 'retrieving') return;
    setQuestion('');
    setTranscript((prev) => [...prev, { role: 'user', text: query }]);
    setStage('retrieving');

    const normalized = query.toLowerCase();
    const match = MOCK_QA_KNOWLEDGE.find((item) =>
      item.keywords.some((kw) => normalized.includes(kw))
    );

    setTimeout(() => {
      if (match) {
        const totalMs =
          match.latency.stt + match.latency.rag + match.latency.llm + match.latency.tts;
        setTranscript((prev) => [
          ...prev,
          {
            role: 'agent',
            text: match.answer,
            source: match.source,
            confidence: match.confidence,
            latencyMs: totalMs,
            stages: match.latency,
          },
        ]);
        setStage('speaking');
        speakResponse(match.answer);
        setTimeout(() => setStage((curr) => (curr === 'speaking' ? 'idle' : curr)), 2600);
      } else {
        const fallback =
          "I couldn't find verified details for that in the assigned Knowledge Base PDFs. Would you like me to route your question to our support team?";
        setTranscript((prev) => [
          ...prev,
          {
            role: 'agent',
            text: fallback,
            source: 'Grounded fallback (no matching PDF chunk)',
            confidence: 42,
            latencyMs: 365,
          },
        ]);
        setStage('speaking');
        speakResponse(fallback);
        setTimeout(() => setStage((curr) => (curr === 'speaking' ? 'idle' : curr)), 2200);
      }
    }, 520);
  };

  const handleMicToggle = () => {
    if (stage === 'listening') {
      recognitionRef.current?.stop();
      setStage('idle');
      return;
    }

    if (!micSupported) {
      showToast('Browser speech recognition unavailable — type a prompt below to test');
      return;
    }

    try {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRec();
      recognition.lang = 'en-US';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognitionRef.current = recognition;
      setStage('listening');

      recognition.onresult = (event) => {
        const spoken = event.results?.[0]?.[0]?.transcript || '';
        setStage('idle');
        if (spoken) runVoiceQuery(spoken);
      };

      recognition.onerror = () => {
        setStage('idle');
        showToast('Microphone unavailable or denied — use the prompt input below');
      };

      recognition.onend = () => {
        setStage((curr) => (curr === 'listening' ? 'idle' : curr));
      };

      recognition.start();
    } catch {
      setStage('idle');
      showToast('Microphone capture blocked — type a prompt below to test');
    }
  };

  return (
    <Modal
      open={Boolean(testModalAgentId)}
      onClose={closeTestModal}
      large
      title="Test Voice Agent"
      subtitle="Simulated microphone & Retrieval-Augmented Generation (RAG) preview"
    >
      <div className="stack-md">
        <div className="flex-between flex-wrap" style={{ gap: 12 }}>
          <div className="field-group" style={{ flex: '1 1 220px' }}>
            <label htmlFor="test-agent-select" className="field-label">
              Active voice agent
            </label>
            <select
              id="test-agent-select"
              className="field-select"
              value={activeAgent?.id || ''}
              onChange={(e) => {
                const next = agents.find((a) => a.id === e.target.value);
                setActiveAgentId(e.target.value);
                if (next) {
                  setTranscript([
                    {
                      role: 'agent',
                      text: next.greeting,
                      source: 'Opening greeting',
                      latencyMs: null,
                    },
                  ]);
                }
              }}
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.status})
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingTop: 18 }}>
            <Badge tone={stage === 'listening' ? 'warning' : stage === 'speaking' ? 'success' : 'info'} dot>
              {stage === 'idle' && `Ready • ${agentDocs.length} PDFs`}
              {stage === 'listening' && 'Listening...'}
              {stage === 'retrieving' && 'Retrieving PDF chunks...'}
              {stage === 'speaking' && 'Speaking answer'}
            </Badge>

            <button
              type="button"
              className="btn-icon btn-icon--bordered"
              aria-label={speechEnabled ? 'Mute spoken voice output' : 'Enable spoken voice output'}
              title={speechEnabled ? 'Mute voice playback' : 'Enable voice playback'}
              onClick={() => {
                const next = !speechEnabled;
                setSpeechEnabled(next);
                if (!next) window.speechSynthesis?.cancel();
              }}
            >
              {speechEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </button>
          </div>
        </div>

        {/* Live Waveform Status Strip */}
        <div
          className="vox-subpanel flex-between"
          style={{ padding: '12px 16px' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="waveform-box">
              <WaveformBars animated={stage === 'listening' || stage === 'speaking'} />
            </div>
            <div className="stack-xs">
              <span className="text-label-lg" style={{ color: 'var(--color-on-surface)' }}>
                {activeAgent?.name}
              </span>
              <span className="text-body-sm muted-text">
                Voice: {activeAgent?.voiceLabel} • Speed {activeAgent?.speakingSpeed}x
              </span>
            </div>
          </div>

          <Button
            variant={stage === 'listening' ? 'danger' : 'primary'}
            size="sm"
            onClick={handleMicToggle}
          >
            {stage === 'listening' ? <MicOff size={15} /> : <Mic size={15} />}
            <span>{stage === 'listening' ? 'Stop mic' : 'Speak question'}</span>
          </Button>
        </div>

        {/* Transcript History */}
        <div
          className="stack-sm"
          style={{
            maxHeight: 240,
            overflowY: 'auto',
            padding: 12,
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--color-outline-faint)',
            backgroundColor: 'var(--color-surface)',
          }}
        >
          {transcript.map((item, idx) => (
            <div
              key={idx}
              style={{
                alignSelf: item.role === 'user' ? 'flex-end' : 'flex-start',
                maxWidth: '88%',
                borderRadius: 'var(--radius-md)',
                padding: '10px 14px',
                backgroundColor:
                  item.role === 'user'
                    ? 'var(--color-surface-container-low)'
                    : 'var(--color-primary)',
                color:
                  item.role === 'user'
                    ? 'var(--color-on-surface)'
                    : 'var(--color-on-primary)',
              }}
            >
              <p className="text-body-md">{item.text}</p>
              {item.role === 'agent' && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    marginTop: 6,
                    paddingTop: 6,
                    borderTop: '1px solid rgba(255,255,255,0.2)',
                  }}
                >
                  <span className="text-mono-sm" style={{ opacity: 0.9 }}>
                    {item.source}
                  </span>
                  {item.latencyMs && (
                    <span className="text-mono-sm tabular-nums">{item.latencyMs}ms</span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Quick Sample Prompts */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {SAMPLE_PROMPTS.map((sample) => (
            <button
              key={sample}
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => runVoiceQuery(sample)}
            >
              {sample}
            </button>
          ))}
        </div>

        {/* Text Prompt Fallback */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runVoiceQuery(question);
          }}
          style={{ display: 'flex', gap: 8 }}
        >
          <input
            type="text"
            className="field-input"
            placeholder="Ask a question grounded in your uploaded PDFs..."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            aria-label="Test question"
          />
          <Button type="submit" variant="primary" disabled={!question.trim() || stage === 'retrieving'}>
            <Send size={15} aria-hidden="true" />
            <span>Ask</span>
          </Button>
        </form>
      </div>
    </Modal>
  );
}

export function UploadPdfModal() {
  const { agents, uploadModalOpen, closeUploadModal, uploadDocuments, primaryAgent } = useVoxly();
  const [selectedAgent, setSelectedAgent] = useState(primaryAgent?.id || agents[0]?.id || '');
  const [category, setCategory] = useState('Help & FAQs');
  const [dragOver, setDragOver] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (uploadModalOpen) {
      setErrorMsg('');
      setSelectedAgent(primaryAgent?.id || agents[0]?.id || '');
    }
  }, [uploadModalOpen, primaryAgent, agents]);

  const handleFiles = (files) => {
    if (!files || files.length === 0) return;
    const result = uploadDocuments(files, selectedAgent, category);
    if (result.errors.length > 0) {
      setErrorMsg(result.errors.join(' '));
      return;
    }
    if (result.added > 0) {
      closeUploadModal();
    }
  };

  return (
    <Modal
      open={uploadModalOpen}
      onClose={closeUploadModal}
      title="Upload Knowledge Base PDF"
      subtitle="Files are validated (PDF only, up to 25 MB) and chunked for vector retrieval."
    >
      <div className="stack-md">
        <div className="grid-2">
          <div className="field-group">
            <label htmlFor="modal-pdf-agent" className="field-label">
              Assign to Voice Agent
            </label>
            <select
              id="modal-pdf-agent"
              className="field-select"
              value={selectedAgent}
              onChange={(e) => setSelectedAgent(e.target.value)}
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="modal-pdf-category" className="field-label">
              Document category
            </label>
            <select
              id="modal-pdf-category"
              className="field-select"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option>Help &amp; FAQs</option>
              <option>Pricing &amp; Plans</option>
              <option>Legal &amp; Security</option>
              <option>Developer Docs</option>
              <option>Returns</option>
            </select>
          </div>
        </div>

        <div
          className={`dropzone ${dragOver ? 'is-dragover' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            handleFiles(e.dataTransfer.files);
          }}
        >
          <span
            className="icon-box"
            style={{
              width: 48,
              height: 48,
              borderRadius: 'var(--radius-full)',
              backgroundColor: 'var(--color-info-container)',
            }}
          >
            <CloudUpload size={24} />
          </span>
          <div className="stack-xs">
            <p className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
              Drag &amp; drop PDF files here
            </p>
            <p className="text-body-sm muted-text">
              Supports multi-page FAQs, pricing sheets, and SLA manuals up to 25 MB.
            </p>
          </div>

          <input
            ref={inputRef}
            type="file"
            accept=".pdf,application/pdf"
            multiple
            style={{ display: 'none' }}
            onChange={(e) => handleFiles(e.target.files)}
          />
          <Button variant="primary" onClick={() => inputRef.current?.click()}>
            <FileText size={16} aria-hidden="true" />
            <span>Select PDF files</span>
          </Button>
        </div>

        {errorMsg && (
          <div className="badge badge--error" style={{ width: '100%', padding: '10px 12px' }}>
            {errorMsg}
          </div>
        )}
      </div>
    </Modal>
  );
}
