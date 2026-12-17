import React, { useEffect, useRef, useState } from 'react';
import {
  CloudUpload,
  FileText,
  Globe,
  MessageSquare,
  Mic,
  Send,
  Type,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { NEURAL_VOICES } from '../data/voices';
import { useVoxly } from '../context/VoxlyContext';
import { Badge, Button } from './Buttons';
import { VoiceOrb } from './VoiceOrb';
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

export function TestVoiceAgentModal() {
  const { agents, documents, testModalAgentId, closeTestModal, testAgentQuery, showToast } = useVoxly();
  const [activeAgentId, setActiveAgentId] = useState(testModalAgentId || agents[0]?.id);
  const [question, setQuestion] = useState('');
  const [interactionMode, setInteractionMode] = useState('chat'); // 'chat' | 'voice'
  const [voiceCaption, setVoiceCaption] = useState('');
  const [voiceMeta, setVoiceMeta] = useState('');
  const [voiceSessionActive, setVoiceSessionActive] = useState(false);
  const [stage, setStage] = useState('idle'); // idle | listening | retrieving | speaking | error
  const [speechEnabled, setSpeechEnabled] = useState(true);
  const [micSupported] = useState(
    () => typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)
  );
  const [transcript, setTranscript] = useState([]);
  const recognitionRef = useRef(null);
  const openedModalRef = useRef(null);
  const transcriptBoxRef = useRef(null);
  const inFlightRef = useRef(false);
  const voiceSessionRef = useRef(false);
  const restartTimerRef = useRef(null);
  const testSessionIdRef = useRef('');
  const transcriptRef = useRef(transcript);
  const activeAgentRef = useRef(null);

  const activeAgent = agents.find((a) => a.id === activeAgentId) || agents[0];
  const agentDocs = documents.filter((d) => d.agentId === activeAgent?.id);

  transcriptRef.current = transcript;
  activeAgentRef.current = activeAgent;

  const stopVoiceSession = () => {
    voiceSessionRef.current = false;
    setVoiceSessionActive(false);
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    try {
      recognitionRef.current?.abort?.();
      recognitionRef.current?.stop?.();
    } catch {
      // Ignore stop errors
    }
    recognitionRef.current = null;
    window.speechSynthesis?.cancel();
    setStage('idle');
  };

  useEffect(() => {
    const el = transcriptBoxRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [transcript, stage, interactionMode]);

  useEffect(() => {
    if (testModalAgentId) {
      if (openedModalRef.current !== testModalAgentId) {
        openedModalRef.current = testModalAgentId;
        testSessionIdRef.current = '';
        stopVoiceSession();
        setActiveAgentId(testModalAgentId);
        const target = agents.find((a) => a.id === testModalAgentId) || agents[0];
        setInteractionMode('chat');
        setVoiceCaption(target?.greeting || '');
        setVoiceMeta(target ? `${target.voiceLabel} • ${target.speakingSpeed}x` : '');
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
      }
    } else {
      openedModalRef.current = null;
      stopVoiceSession();
    }
  }, [testModalAgentId, agents]);

  const speakResponse = (text, onDone, langOverride = '') => {
    let completed = false;
    const finish = () => {
      if (completed) return;
      completed = true;
      if (onDone) onDone();
    };

    if (!speechEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      finish();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const currentAgent = activeAgentRef.current;
      const voiceMetaInfo = NEURAL_VOICES.find((v) => v.id === currentAgent?.voiceId);
      const targetLang = langOverride || voiceMetaInfo?.lang || 'en-US';
      utterance.rate = Number(currentAgent?.speakingSpeed || 1.0);
      utterance.pitch = Number(currentAgent?.voicePitch ?? voiceMetaInfo?.pitch ?? 1.0);
      utterance.lang = targetLang;
      const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      if (voices.length > 0) {
        const prefix = targetLang.split('-')[0].toLowerCase();
        const match =
          voices.find((v) => v.lang && v.lang.toLowerCase() === targetLang.toLowerCase()) ||
          voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(prefix));
        if (match) utterance.voice = match;
      }
      utterance.onend = finish;
      utterance.onerror = finish;
      window.speechSynthesis.speak(utterance);
      const fallbackMs = Math.min(18000, Math.max(3000, text.length * 70));
      setTimeout(finish, fallbackMs);
    } catch {
      finish();
    }
  };

  const scheduleNextListeningTurn = (delayMs = 250) => {
    if (!voiceSessionRef.current || inFlightRef.current) return;
    if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
    restartTimerRef.current = setTimeout(() => {
      if (voiceSessionRef.current && !inFlightRef.current) {
        startListeningTurn();
      }
    }, delayMs);
  };

  const runVoiceQuery = async (rawPrompt, { speakReply = false } = {}) => {
    const query = rawPrompt.trim();
    const targetAgent = activeAgentRef.current;
    if (!query || inFlightRef.current || !targetAgent) return;
    inFlightRef.current = true;
    const historyPayload = transcriptRef.current
      .filter(
        (item) =>
          item.source !== 'Opening greeting' &&
          item.source !== 'Backend connection required' &&
          item.source !== 'Request error'
      )
      .slice(-20)
      .map((item) => ({
        role: item.role === 'user' ? 'user' : 'assistant',
        content: item.text,
      }));
    setQuestion('');
    setVoiceCaption(`You: "${query}"`);
    setVoiceMeta('Searching Knowledge Base...');
    setTranscript((prev) => [...prev, { role: 'user', text: query }]);
    setStage('retrieving');

    try {
      const res = await testAgentQuery(
        targetAgent.id,
        query,
        historyPayload,
        testSessionIdRef.current
      );
      if (res?.sessionId) testSessionIdRef.current = res.sessionId;
      const answer =
        res?.answer ||
        res?.reply ||
        "I couldn't find verified details for that in the assigned Knowledge Base PDFs.";
      const sourceLabel = res?.source || 'Knowledge Base RAG';
      const langTag = res?.detectedLanguage?.name ? ` • ${res.detectedLanguage.name}` : '';
      const metaLabel = res?.latencyMs ? `${sourceLabel}${langTag} • ${res.latencyMs}ms` : `${sourceLabel}${langTag}`;
      setTranscript((prev) => [
        ...prev,
        {
          role: 'agent',
          text: answer,
          source: sourceLabel,
          confidence: res?.confidence ?? null,
          latencyMs: res?.latencyMs ?? null,
          stages: res?.latency || null,
        },
      ]);
      setVoiceCaption(answer);
      setVoiceMeta(metaLabel);

      inFlightRef.current = false;
      if (speakReply) {
        if (!voiceSessionRef.current && interactionMode === 'voice') {
          setStage('idle');
          return;
        }
        setStage('speaking');
        speakResponse(
          answer,
          () => {
            if (voiceSessionRef.current) {
              scheduleNextListeningTurn(250);
            } else {
              setStage('idle');
            }
          },
          res?.voiceLang || ''
        );
      } else {
        setStage('idle');
      }
    } catch (err) {
      inFlightRef.current = false;
      const msg =
        err?.message ||
        'Backend API is not connected. Set VITE_API_BASE_URL to test live voice RAG responses.';
      const isConfigErr = msg.includes('not configured') || msg.includes('API_NOT_CONFIGURED');
      const errSource = isConfigErr ? 'Backend connection required' : 'Request error';
      setTranscript((prev) => [
        ...prev,
        {
          role: 'agent',
          text: msg,
          source: errSource,
          latencyMs: null,
        },
      ]);
      setVoiceCaption(msg);
      setVoiceMeta(errSource);
      if (voiceSessionRef.current) {
        scheduleNextListeningTurn(600);
      } else {
        setStage('idle');
      }
    }
  };

  function startListeningTurn() {
    if (!voiceSessionRef.current || inFlightRef.current) return;

    if (!micSupported) {
      stopVoiceSession();
      showToast('Browser speech recognition unavailable — use Chat mode below');
      return;
    }

    try {
      window.speechSynthesis?.cancel();
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRec();
      const currentAgent = activeAgentRef.current;
      const voiceInfo = NEURAL_VOICES.find((v) => v.id === currentAgent?.voiceId);
      recognition.lang = voiceInfo?.lang || 'en-US';
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognitionRef.current = recognition;
      let submitted = false;
      setStage('listening');
      setVoiceCaption('Listening...');
      setVoiceMeta(currentAgent?.name || '');

      recognition.onresult = (event) => {
        if (submitted || !voiceSessionRef.current) return;
        let finalText = '';
        let interimText = '';
        for (let i = 0; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result?.[0]?.transcript || '';
          if (result.isFinal) {
            finalText += text;
          } else {
            interimText += text;
          }
        }

        if (finalText.trim()) {
          submitted = true;
          try {
            recognition.stop();
          } catch {
            // Ignore stop errors
          }
          runVoiceQuery(finalText.trim(), { speakReply: true });
        } else if (interimText.trim()) {
          setVoiceCaption(`"${interimText.trim()}"`);
        }
      };

      recognition.onerror = (event) => {
        const errCode = event?.error;
        if (errCode === 'not-allowed' || errCode === 'service-not-allowed' || errCode === 'audio-capture') {
          stopVoiceSession();
          setVoiceCaption('Microphone unavailable or denied — tap the orb to retry or switch to Chat.');
          showToast('Microphone unavailable or denied — use Chat mode to type');
          return;
        }
        // For 'no-speech' or transient silence, keep the continuous session alive
        if (voiceSessionRef.current && !submitted && !inFlightRef.current) {
          scheduleNextListeningTurn(250);
        } else {
          setStage((curr) => (curr === 'listening' ? 'idle' : curr));
        }
      };

      recognition.onend = () => {
        if (voiceSessionRef.current && !submitted && !inFlightRef.current) {
          scheduleNextListeningTurn(250);
        } else if (!voiceSessionRef.current) {
          setStage((curr) => (curr === 'listening' ? 'idle' : curr));
        }
      };

      recognition.start();
    } catch {
      stopVoiceSession();
      showToast('Microphone capture blocked — use Chat mode to type');
    }
  }

  const handleMicToggle = () => {
    setInteractionMode('voice');
    if (voiceSessionRef.current) {
      stopVoiceSession();
      return;
    }
    voiceSessionRef.current = true;
    setVoiceSessionActive(true);
    startListeningTurn();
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
              name="agentId"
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
            <div className="segmented-tabs" role="tablist" aria-label="Interaction mode">
              <button
                type="button"
                role="tab"
                aria-selected={interactionMode === 'chat'}
                className={`segmented-tab ${interactionMode === 'chat' ? 'is-active' : ''}`}
                onClick={() => {
                  stopVoiceSession();
                  setInteractionMode('chat');
                }}
              >
                <MessageSquare size={14} style={{ marginRight: 5, verticalAlign: '-2px' }} aria-hidden="true" />
                Chat
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={interactionMode === 'voice'}
                className={`segmented-tab ${interactionMode === 'voice' ? 'is-active' : ''}`}
                onClick={() => {
                  setInteractionMode('voice');
                  const lastAgentMsg = [...transcript].reverse().find((m) => m.role === 'agent');
                  if (lastAgentMsg) {
                    setVoiceCaption(lastAgentMsg.text);
                    setVoiceMeta(lastAgentMsg.source || activeAgent?.name || '');
                  }
                }}
              >
                <Mic size={14} style={{ marginRight: 5, verticalAlign: '-2px' }} aria-hidden="true" />
                Speak
              </button>
            </div>

            <Badge tone={stage === 'listening' ? 'warning' : stage === 'speaking' ? 'success' : 'info'} dot>
              {stage === 'idle' && `Ready • ${agentDocs.length} PDFs`}
              {stage === 'listening' && 'Listening...'}
              {stage === 'retrieving' && 'Retrieving PDF chunks...'}
              {stage === 'speaking' && 'Speaking answer'}
            </Badge>

            {interactionMode === 'voice' && (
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
            )}
          </div>
        </div>

        {interactionMode === 'voice' ? (
          <VoiceOrb
            stage={stage}
            theme={activeAgent?.theme || 'cobalt'}
            sessionActive={voiceSessionActive}
            onToggleMic={handleMicToggle}
            caption={voiceCaption}
            subLabel={voiceMeta}
            disabled={!activeAgent}
          />
        ) : (
          <>
            {/* Live Waveform Status Strip */}
            <div
              className="vox-subpanel flex-between"
              style={{ padding: '12px 16px' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div className="waveform-box">
                  <WaveformBars animated={stage === 'retrieving'} />
                </div>
                <div className="stack-xs">
                  <span className="text-label-lg" style={{ color: 'var(--color-on-surface)' }}>
                    {activeAgent?.name}
                  </span>
                  <span className="text-body-sm muted-text">
                    Chat mode (text replies) • Voice: {activeAgent?.voiceLabel}
                  </span>
                </div>
              </div>

              <Button
                variant="secondary"
                size="sm"
                onClick={handleMicToggle}
              >
                <Mic size={15} />
                <span>Speak instead</span>
              </Button>
            </div>

            {/* Transcript History */}
            <div
              ref={transcriptBoxRef}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                height: 300,
                overflowY: 'auto',
                padding: 16,
                borderRadius: 'var(--radius-lg)',
                border: '1px solid var(--color-outline-subtle)',
                backgroundColor: 'var(--color-surface)',
              }}
            >
              {transcript.map((item, idx) => {
                const isUser = item.role === 'user';
                return (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: isUser ? 'flex-end' : 'flex-start',
                      gap: 4,
                    }}
                  >
                    <span
                      className="text-body-sm muted-text"
                      style={{ fontSize: 11, fontWeight: 600, padding: '0 4px' }}
                    >
                      {isUser ? 'You' : activeAgent?.name?.split('—')[0]?.trim() || 'AI Agent'}
                    </span>
                    <div
                      style={{
                        maxWidth: '84%',
                        borderRadius: isUser ? '16px 16px 4px 16px' : '4px 16px 16px 16px',
                        padding: '10px 14px',
                        backgroundColor: isUser
                          ? 'var(--color-primary)'
                          : 'var(--color-surface-container-low)',
                        color: isUser
                          ? 'var(--color-on-primary)'
                          : 'var(--color-on-surface)',
                        border: isUser ? 'none' : '1px solid var(--color-outline-faint)',
                        boxShadow: isUser
                          ? '0 4px 12px rgba(0, 55, 176, 0.18)'
                          : '0 1px 3px rgba(15, 23, 42, 0.05)',
                      }}
                    >
                      <p className="text-body-md" style={{ lineHeight: 1.5 }}>{item.text}</p>
                      {!isUser && (item.source || item.latencyMs) && (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            marginTop: 8,
                            paddingTop: 6,
                            borderTop: '1px solid var(--color-outline-faint)',
                          }}
                        >
                          <span className="text-mono-sm muted-text" style={{ fontSize: 11 }}>
                            {item.source}
                          </span>
                          {item.latencyMs && (
                            <span
                              className="text-mono-sm tabular-nums"
                              style={{
                                fontSize: 11,
                                padding: '2px 7px',
                                borderRadius: 999,
                                backgroundColor: 'var(--color-secondary-container)',
                                color: 'var(--color-primary)',
                                fontWeight: 600,
                              }}
                            >
                              {item.latencyMs}ms
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              {stage === 'retrieving' && (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
                  <span className="text-body-sm muted-text" style={{ fontSize: 11, fontWeight: 600, padding: '0 4px' }}>
                    {activeAgent?.name?.split('—')[0]?.trim() || 'AI Agent'}
                  </span>
                  <div
                    style={{
                      borderRadius: '4px 16px 16px 16px',
                      padding: '10px 14px',
                      backgroundColor: 'var(--color-surface-container-low)',
                      border: '1px solid var(--color-outline-faint)',
                      display: 'inline-flex',
                      alignItems: 'center',
                    }}
                  >
                    <div className="vox-k-loader" aria-label="AI is thinking">
                      <span className="vox-k-badge">
                        <span className="vox-k-ring" />
                        <span className="vox-k-core">K</span>
                      </span>
                      <span className="text-body-sm muted-text">Thinking...</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Text Prompt Input (Chat Mode = Text-only AI reply) */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runVoiceQuery(question, { speakReply: false });
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 6px 6px 12px',
                borderRadius: 'var(--radius-full)',
                border: '1px solid var(--color-outline-variant)',
                backgroundColor: 'var(--color-surface-container-lowest)',
              }}
            >
              <input
                id="test-question-input"
                name="question"
                type="text"
                style={{
                  flex: 1,
                  border: 'none',
                  outline: 'none',
                  background: 'transparent',
                  color: 'var(--color-on-surface)',
                  fontSize: 14,
                }}
                placeholder="Message your AI agent..."
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                aria-label="Test question"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                style={{ borderRadius: 'var(--radius-full)', padding: '8px 14px' }}
                disabled={!question.trim() || stage === 'retrieving'}
              >
                <Send size={14} aria-hidden="true" />
                <span>Send</span>
              </Button>
            </form>
          </>
        )}

        <div
          className="text-body-sm muted-text"
          style={{ textAlign: 'center', fontSize: 11, paddingTop: 2 }}
        >
          Powered by Kural
        </div>
      </div>
    </Modal>
  );
}

export function UploadPdfModal() {
  const {
    agents,
    uploadModalOpen,
    closeUploadModal,
    uploadDocuments,
    addWebsiteSource,
    addTextSource,
    primaryAgent,
  } = useVoxly();
  const [selectedAgent, setSelectedAgent] = useState(primaryAgent?.id || agents[0]?.id || '');
  const [category, setCategory] = useState('Help & FAQs');
  const [sourceTab, setSourceTab] = useState('files'); // files | url | text
  const [dragOver, setDragOver] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [websiteTitle, setWebsiteTitle] = useState('');
  const [textTitle, setTextTitle] = useState('');
  const [textContent, setTextContent] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (uploadModalOpen) {
      setErrorMsg('');
      setSubmitting(false);
      setSelectedAgent(primaryAgent?.id || agents[0]?.id || '');
    }
  }, [uploadModalOpen, primaryAgent, agents]);

  const handleFiles = async (files) => {
    if (!files || files.length === 0) return;
    setErrorMsg('');
    setSubmitting(true);
    try {
      const result = await uploadDocuments(files, selectedAgent, category);
      if (result?.errors?.length > 0) {
        setErrorMsg(result.errors.join(' '));
        return;
      }
      if (result?.added > 0) {
        closeUploadModal();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleWebsiteSubmit = async (e) => {
    e.preventDefault();
    if (!websiteUrl.trim()) {
      setErrorMsg('Enter a website URL (e.g. https://example.com/faq).');
      return;
    }
    setErrorMsg('');
    setSubmitting(true);
    try {
      await addWebsiteSource({
        url: websiteUrl.trim(),
        title: websiteTitle.trim(),
        agentId: selectedAgent,
        category,
      });
      setWebsiteUrl('');
      setWebsiteTitle('');
      closeUploadModal();
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to crawl website URL.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTextSubmit = async (e) => {
    e.preventDefault();
    if (textTitle.trim().length < 2) {
      setErrorMsg('Enter a title (at least 2 characters).');
      return;
    }
    if (textContent.trim().length < 10) {
      setErrorMsg('Enter at least 10 characters of knowledge text.');
      return;
    }
    setErrorMsg('');
    setSubmitting(true);
    try {
      await addTextSource({
        title: textTitle.trim(),
        content: textContent.trim(),
        agentId: selectedAgent,
        category,
      });
      setTextTitle('');
      setTextContent('');
      closeUploadModal();
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to index text knowledge.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={uploadModalOpen}
      onClose={closeUploadModal}
      title="Add Knowledge Base Source"
      subtitle="Train your Voice Agent with PDF, CSV, Excel, Website URLs, or Text Feeds."
    >
      <div className="stack-md">
        <div className="segmented-tabs segmented-tabs--grid" role="tablist" aria-label="Knowledge source type">
          <button
            type="button"
            role="tab"
            aria-selected={sourceTab === 'files'}
            className={`segmented-tab ${sourceTab === 'files' ? 'is-active' : ''}`}
            onClick={() => {
              setSourceTab('files');
              setErrorMsg('');
            }}
          >
            <FileText size={14} style={{ marginRight: 5, verticalAlign: '-2px' }} aria-hidden="true" />
            PDF / CSV / Excel
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sourceTab === 'url'}
            className={`segmented-tab ${sourceTab === 'url' ? 'is-active' : ''}`}
            onClick={() => {
              setSourceTab('url');
              setErrorMsg('');
            }}
          >
            <Globe size={14} style={{ marginRight: 5, verticalAlign: '-2px' }} aria-hidden="true" />
            Website URL
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sourceTab === 'text'}
            className={`segmented-tab ${sourceTab === 'text' ? 'is-active' : ''}`}
            onClick={() => {
              setSourceTab('text');
              setErrorMsg('');
            }}
          >
            <Type size={14} style={{ marginRight: 5, verticalAlign: '-2px' }} aria-hidden="true" />
            Text feed
          </button>
        </div>

        <div className="grid-2">
          <div className="field-group">
            <label htmlFor="modal-pdf-agent" className="field-label">
              Assign to Voice Agent
            </label>
            <select
              id="modal-pdf-agent"
              name="modalAgentId"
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
              Category
            </label>
            <select
              id="modal-pdf-category"
              name="modalCategory"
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

        {sourceTab === 'files' && (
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
                Drag &amp; drop PDF, CSV, or Excel files
              </p>
              <p className="text-body-sm muted-text">
                Supports .pdf, .csv, .xlsx, and .xls up to 25 MB each.
              </p>
            </div>

            <input
              id="modal-pdf-file"
              name="knowledgeFiles"
              ref={inputRef}
              type="file"
              accept=".pdf,.csv,.xlsx,.xls,application/pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              multiple
              style={{ display: 'none' }}
              onChange={(e) => handleFiles(e.target.files)}
            />
            <Button variant="primary" disabled={submitting} onClick={() => inputRef.current?.click()}>
              <FileText size={16} aria-hidden="true" />
              <span>{submitting ? 'Indexing...' : 'Select files'}</span>
            </Button>
          </div>
        )}

        {sourceTab === 'url' && (
          <form className="stack-md" onSubmit={handleWebsiteSubmit}>
            <div className="field-group">
              <label htmlFor="modal-kb-url" className="field-label">
                Website URL
              </label>
              <input
                id="modal-kb-url"
                name="url"
                type="url"
                className="field-input"
                placeholder="https://example.com/pricing"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
              />
            </div>
            <div className="field-group">
              <label htmlFor="modal-kb-url-title" className="field-label">
                Label (optional)
              </label>
              <input
                id="modal-kb-url-title"
                name="urlTitle"
                type="text"
                className="field-input"
                placeholder="Pricing & FAQ page"
                value={websiteTitle}
                onChange={(e) => setWebsiteTitle(e.target.value)}
              />
            </div>
            <Button type="submit" variant="primary" disabled={submitting}>
              <Globe size={16} aria-hidden="true" />
              <span>{submitting ? 'Fetching & indexing...' : 'Fetch & index URL'}</span>
            </Button>
          </form>
        )}

        {sourceTab === 'text' && (
          <form className="stack-md" onSubmit={handleTextSubmit}>
            <div className="field-group">
              <label htmlFor="modal-kb-text-title" className="field-label">
                Title
              </label>
              <input
                id="modal-kb-text-title"
                name="textTitle"
                type="text"
                className="field-input"
                placeholder="e.g. Store Return Policy & Hours"
                value={textTitle}
                onChange={(e) => setTextTitle(e.target.value)}
              />
            </div>
            <div className="field-group">
              <label htmlFor="modal-kb-text-content" className="field-label">
                Knowledge text
              </label>
              <textarea
                id="modal-kb-text-content"
                name="textContent"
                rows={5}
                className="field-textarea"
                placeholder="Paste FAQs, product specifications, policies, or custom support instructions..."
                value={textContent}
                onChange={(e) => setTextContent(e.target.value)}
              />
            </div>
            <Button type="submit" variant="primary" disabled={submitting}>
              <Type size={16} aria-hidden="true" />
              <span>{submitting ? 'Indexing...' : 'Save & index text'}</span>
            </Button>
          </form>
        )}

        {errorMsg && (
          <div className="badge badge--error" style={{ width: '100%', padding: '10px 12px' }}>
            {errorMsg}
          </div>
        )}

        <div
          className="text-body-sm muted-text"
          style={{ textAlign: 'center', fontSize: 11, paddingTop: 2 }}
        >
          Powered by Kural
        </div>
      </div>
    </Modal>
  );
}
