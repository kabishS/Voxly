import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CloudUpload,
  FolderOpen,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useVoxly } from '../context/VoxlyContext';
import { AppShell } from '../components/AppShell';
import { Badge, Button } from '../components/Buttons';
import { Modal } from '../components/Modals';

export default function KnowledgeBase() {
  const {
    agents,
    documents,
    totalChunks,
    uploadDocuments,
    reprocessDocument,
    reassignDocument,
    deleteDocument,
  } = useVoxly();

  const [query, setQuery] = useState('');
  const [agentFilter, setAgentFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [uploadAgentId, setUploadAgentId] = useState(agents[0]?.id || '');

  useEffect(() => {
    if (!uploadAgentId && agents[0]?.id) {
      setUploadAgentId(agents[0].id);
    }
  }, [agents, uploadAgentId]);
  const [uploadCategory, setUploadCategory] = useState('Help & FAQs');
  const [dragOver, setDragOver] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [confirmDoc, setConfirmDoc] = useState(null);
  const fileInputRef = useRef(null);

  const agentNameMap = useMemo(() => {
    const map = {};
    agents.forEach((a) => {
      map[a.id] = a.name;
    });
    return map;
  }, [agents]);

  const activePipelineDocs = useMemo(() => {
    const chunking = documents.filter((d) => d.status === 'Chunking');
    const ready = documents.filter((d) => d.status === 'Indexed').slice(0, chunking.length > 0 ? 1 : 2);
    return [...chunking.slice(0, 2), ...ready];
  }, [documents]);

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents.filter((doc) => {
      const matchesAgent = agentFilter === 'All' || doc.agentId === agentFilter;
      const matchesStatus = statusFilter === 'All' || doc.status === statusFilter;
      const agentLabel = (agentNameMap[doc.agentId] || '').toLowerCase();
      const matchesQuery =
        !q ||
        doc.fileName.toLowerCase().includes(q) ||
        doc.category.toLowerCase().includes(q) ||
        agentLabel.includes(q);
      return matchesAgent && matchesStatus && matchesQuery;
    });
  }, [documents, query, agentFilter, statusFilter, agentNameMap]);

  const handleFiles = async (files) => {
    if (!files || files.length === 0) return;
    const res = await uploadDocuments(files, uploadAgentId, uploadCategory);
    if (res.errors.length > 0) {
      setUploadError(res.errors.join(' '));
    } else {
      setUploadError('');
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <AppShell title="Knowledge base">
      {/* PDF Dropzone + Processing Pipeline */}
      <section className="grid-split-7-5">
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
              width: 56,
              height: 56,
              borderRadius: 'var(--radius-full)',
              backgroundColor: 'var(--color-info-container)',
            }}
          >
            <CloudUpload size={28} aria-hidden="true" />
          </span>

          <div className="stack-xs" style={{ maxWidth: 440 }}>
            <h2 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
              Drop PDF documents to train your voice agent
            </h2>
            <p className="text-body-md muted-text">
              Upload FAQs, product specs, pricing sheets, or service guides up to 25 MB each.
            </p>
          </div>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: 8,
              width: '100%',
              maxWidth: 480,
            }}
          >
            <select
              aria-label="Target Voice Agent for upload"
              className="field-select"
              style={{ flex: '1 1 180px', padding: '8px 12px' }}
              value={uploadAgentId}
              onChange={(e) => setUploadAgentId(e.target.value)}
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Document category for upload"
              className="field-select"
              style={{ flex: '1 1 140px', padding: '8px 12px' }}
              value={uploadCategory}
              onChange={(e) => setUploadCategory(e.target.value)}
            >
              <option>Help &amp; FAQs</option>
              <option>Pricing &amp; Plans</option>
              <option>Legal &amp; Security</option>
              <option>Developer Docs</option>
              <option>Returns</option>
            </select>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            multiple
            style={{ display: 'none' }}
            onChange={(e) => handleFiles(e.target.files)}
          />

          <Button variant="primary" onClick={() => fileInputRef.current?.click()}>
            <FolderOpen size={17} aria-hidden="true" />
            <span>Select PDF files</span>
          </Button>

          {uploadError && (
            <div className="badge badge--error" style={{ padding: '8px 12px' }}>
              {uploadError}
            </div>
          )}
        </div>

        {/* Active Processing Queue */}
        <article className="vox-card" style={{ justifyContent: 'space-between', gap: 'var(--gutter-md)' }}>
          <header className="flex-between">
            <h2 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
              Ingestion pipeline
            </h2>
            <span className="text-mono-sm primary-text tabular-nums">
              {totalChunks.toLocaleString()} total chunks
            </span>
          </header>

          <div className="stack-sm">
            {activePipelineDocs.map((doc) =>
              doc.status === 'Chunking' ? (
                <div key={doc.id} className="vox-subpanel stack-sm">
                  <div className="flex-between">
                    <span
                      className="text-label-lg"
                      style={{
                        color: 'var(--color-on-surface)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {doc.fileName}
                    </span>
                    <span
                      className="text-label-md tabular-nums"
                      style={{ color: 'var(--color-warning)' }}
                    >
                      {doc.progress}%
                    </span>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill progress-fill--warning"
                      style={{ width: `${doc.progress}%` }}
                    />
                  </div>
                  <span className="text-body-sm muted-text">
                    Extracting semantic embeddings • {doc.chunks} chunks
                  </span>
                </div>
              ) : (
                <div key={doc.id} className="vox-subpanel flex-between">
                  <div className="stack-xs" style={{ minWidth: 0 }}>
                    <span
                      className="text-label-lg"
                      style={{
                        color: 'var(--color-on-surface)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {doc.fileName}
                    </span>
                    <span className="text-body-sm muted-text tabular-nums">
                      {doc.chunks} chunks • Vector index synced
                    </span>
                  </div>
                  <Badge tone="success">Ready</Badge>
                </div>
              )
            )}
          </div>

          <footer className="flex-between divider-top" style={{ paddingTop: 12 }}>
            <span className="text-body-sm muted-text">Chunk size: 512 tokens • Overlap: 64</span>
            <span className="text-mono-sm primary-text">RAG-v3</span>
          </footer>
        </article>
      </section>

      {/* Uploaded Documents Library Table */}
      <section className="vox-card stack-md">
        <header className="flex-between flex-wrap">
          <div className="stack-xs">
            <h2 className="text-headline-sm" style={{ color: 'var(--color-on-surface)' }}>
              Uploaded documents ({documents.length})
            </h2>
            <p className="text-body-md muted-text">
              Manage documents available to your AI voice agents
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <select
              aria-label="Filter by agent"
              className="field-select"
              style={{ width: 'auto', padding: '7px 12px' }}
              value={agentFilter}
              onChange={(e) => setAgentFilter(e.target.value)}
            >
              <option value="All">All agents</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by status"
              className="field-select"
              style={{ width: 'auto', padding: '7px 12px' }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="All">All statuses</option>
              <option value="Indexed">Indexed</option>
              <option value="Chunking">Chunking</option>
            </select>

            <div style={{ position: 'relative' }}>
              <Search
                size={15}
                style={{
                  position: 'absolute',
                  left: 11,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--color-on-surface-variant)',
                }}
                aria-hidden="true"
              />
              <input
                type="search"
                className="field-input"
                style={{ paddingLeft: 32, paddingTop: 7, paddingBottom: 7, minWidth: 200 }}
                placeholder="Filter PDFs..."
                aria-label="Filter PDFs"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </div>
        </header>

        {filteredDocs.length === 0 ? (
          <div className="empty-state">
            <p className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
              No documents match your filter
            </p>
            <p className="text-body-md muted-text">
              Adjust your search term or upload a new PDF document above.
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setQuery('');
                setAgentFilter('All');
                setStatusFilter('All');
              }}
            >
              Clear filters
            </Button>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="vox-table">
              <thead>
                <tr>
                  <th scope="col">Document</th>
                  <th scope="col">Assigned agent</th>
                  <th scope="col">Chunks</th>
                  <th scope="col">Size</th>
                  <th scope="col">Status</th>
                  <th scope="col" style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredDocs.map((doc) => (
                  <tr key={doc.id}>
                    <td>
                      <div className="stack-xs">
                        <span className="text-label-lg" style={{ color: 'var(--color-on-surface)' }}>
                          {doc.fileName}
                        </span>
                        <span className="text-body-sm muted-text">{doc.category}</span>
                      </div>
                    </td>
                    <td>
                      <select
                        aria-label={`Assign agent for ${doc.fileName}`}
                        className="field-select"
                        style={{ width: 'auto', padding: '5px 10px', fontSize: 13 }}
                        value={doc.agentId}
                        onChange={(e) => reassignDocument(doc.id, e.target.value)}
                      >
                        {agents.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="tabular-nums">
                      <span className="text-body-md">{doc.chunks}</span>
                    </td>
                    <td className="tabular-nums">
                      <span className="text-body-md">{doc.sizeLabel}</span>
                    </td>
                    <td>
                      <Badge tone={doc.status === 'Indexed' ? 'success' : 'warning'} dot>
                        {doc.status}
                      </Badge>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                        <Button
                          variant="tertiary"
                          size="sm"
                          disabled={doc.status === 'Chunking'}
                          onClick={() => reprocessDocument(doc.id)}
                        >
                          <RefreshCw
                            size={13}
                            className={doc.status === 'Chunking' ? 'animate-spin' : ''}
                            aria-hidden="true"
                          />
                          <span>{doc.status === 'Chunking' ? 'Processing' : 'Re-index'}</span>
                        </Button>
                        <button
                          type="button"
                          className="btn-icon"
                          aria-label={`Delete ${doc.fileName}`}
                          onClick={() => setConfirmDoc(doc)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal
        open={Boolean(confirmDoc)}
        onClose={() => setConfirmDoc(null)}
        title="Delete Knowledge Base PDF"
        subtitle={`Remove "${confirmDoc?.fileName}" from your workspace?`}
      >
        <p className="text-body-md muted-text">
          This permanently deletes all {confirmDoc?.chunks} indexed vector chunks. Voice Agents will no longer cite this document.
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button variant="secondary" onClick={() => setConfirmDoc(null)}>Cancel</Button>
          <Button
            variant="danger"
            onClick={() => {
              deleteDocument(confirmDoc.id);
              setConfirmDoc(null);
            }}
          >
            Delete PDF
          </Button>
        </div>
      </Modal>
    </AppShell>
  );
}
