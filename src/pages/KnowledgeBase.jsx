import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CloudUpload,
  FileText,
  FolderOpen,
  Globe,
  RefreshCw,
  Search,
  Trash2,
  Type,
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
    addWebsiteSource,
    addTextSource,
    reprocessDocument,
    reassignDocument,
    deleteDocument,
  } = useVoxly();

  const [query, setQuery] = useState('');
  const [agentFilter, setAgentFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [sourceTab, setSourceTab] = useState('files'); // files | url | text
  const [uploadAgentId, setUploadAgentId] = useState(agents[0]?.id || '');

  useEffect(() => {
    if (!uploadAgentId && agents[0]?.id) {
      setUploadAgentId(agents[0].id);
    }
  }, [agents, uploadAgentId]);
  const [uploadCategory, setUploadCategory] = useState('Help & FAQs');
  const [dragOver, setDragOver] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [websiteTitle, setWebsiteTitle] = useState('');
  const [textTitle, setTextTitle] = useState('');
  const [textContent, setTextContent] = useState('');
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
    setSubmitting(true);
    try {
      const res = await uploadDocuments(files, uploadAgentId, uploadCategory);
      if (res.errors.length > 0) {
        setUploadError(res.errors.join(' '));
      } else {
        setUploadError('');
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    } finally {
      setSubmitting(false);
    }
  };

  const handleWebsiteSubmit = async (e) => {
    e.preventDefault();
    if (!websiteUrl.trim()) {
      setUploadError('Enter a valid website URL (e.g. https://example.com/faq).');
      return;
    }
    setUploadError('');
    setSubmitting(true);
    try {
      await addWebsiteSource({
        url: websiteUrl.trim(),
        title: websiteTitle.trim(),
        agentId: uploadAgentId,
        category: uploadCategory,
      });
      setWebsiteUrl('');
      setWebsiteTitle('');
    } catch (err) {
      setUploadError(err?.message || 'Failed to index website URL.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTextSubmit = async (e) => {
    e.preventDefault();
    if (textTitle.trim().length < 2) {
      setUploadError('Enter a title (at least 2 characters).');
      return;
    }
    if (textContent.trim().length < 10) {
      setUploadError('Enter at least 10 characters of text.');
      return;
    }
    setUploadError('');
    setSubmitting(true);
    try {
      await addTextSource({
        title: textTitle.trim(),
        content: textContent.trim(),
        agentId: uploadAgentId,
        category: uploadCategory,
      });
      setTextTitle('');
      setTextContent('');
    } catch (err) {
      setUploadError(err?.message || 'Failed to index text entry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell title="Knowledge base">
      {/* Multi-Source Input + Processing Pipeline */}
      <section className="grid-split-7-5">
        <div className="vox-card stack-md">
          <div className="segmented-tabs segmented-tabs--grid" role="tablist" aria-label="Knowledge source type">
            <button
              type="button"
              role="tab"
              aria-selected={sourceTab === 'files'}
              className={`segmented-tab ${sourceTab === 'files' ? 'is-active' : ''}`}
              onClick={() => {
                setSourceTab('files');
                setUploadError('');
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
                setUploadError('');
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
                setUploadError('');
              }}
            >
              <Type size={14} style={{ marginRight: 5, verticalAlign: '-2px' }} aria-hidden="true" />
              Text feed
            </button>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <select
              id="kb-upload-agent"
              name="uploadAgentId"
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
              id="kb-upload-category"
              name="uploadCategory"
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
                  width: 52,
                  height: 52,
                  borderRadius: 'var(--radius-full)',
                  backgroundColor: 'var(--color-info-container)',
                }}
              >
                <CloudUpload size={26} aria-hidden="true" />
              </span>

              <div className="stack-xs" style={{ maxWidth: 440 }}>
                <h2 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
                  Drop PDF, CSV, or Excel files to train your voice agent
                </h2>
                <p className="text-body-sm muted-text">
                  Supports .pdf, .csv, .xlsx, and .xls up to 25 MB each.
                </p>
              </div>

              <input
                id="kb-file-input"
                name="knowledgeFiles"
                ref={fileInputRef}
                type="file"
                accept=".pdf,.csv,.xlsx,.xls,application/pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                multiple
                style={{ display: 'none' }}
                onChange={(e) => handleFiles(e.target.files)}
              />

              <Button variant="primary" disabled={submitting} onClick={() => fileInputRef.current?.click()}>
                <FolderOpen size={17} aria-hidden="true" />
                <span>{submitting ? 'Indexing...' : 'Select files'}</span>
              </Button>
            </div>
          )}

          {sourceTab === 'url' && (
            <form className="stack-md" onSubmit={handleWebsiteSubmit}>
              <div className="field-group">
                <label htmlFor="kb-url-input" className="field-label">
                  Website URL
                </label>
                <input
                  id="kb-url-input"
                  name="sourceUrl"
                  type="url"
                  className="field-input"
                  placeholder="https://example.com/pricing"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                />
              </div>
              <div className="field-group">
                <label htmlFor="kb-url-title" className="field-label">
                  Label (optional)
                </label>
                <input
                  id="kb-url-title"
                  name="sourceTitle"
                  type="text"
                  className="field-input"
                  placeholder="e.g. Watch Catalog & Warranty Page"
                  value={websiteTitle}
                  onChange={(e) => setWebsiteTitle(e.target.value)}
                />
              </div>
              <div>
                <Button type="submit" variant="primary" disabled={submitting}>
                  <Globe size={16} aria-hidden="true" />
                  <span>{submitting ? 'Fetching & indexing...' : 'Fetch & index URL'}</span>
                </Button>
              </div>
            </form>
          )}

          {sourceTab === 'text' && (
            <form className="stack-md" onSubmit={handleTextSubmit}>
              <div className="field-group">
                <label htmlFor="kb-text-title" className="field-label">
                  Entry title
                </label>
                <input
                  id="kb-text-title"
                  name="textTitle"
                  type="text"
                  className="field-input"
                  placeholder="e.g. Store Hours & Support FAQ"
                  value={textTitle}
                  onChange={(e) => setTextTitle(e.target.value)}
                />
              </div>
              <div className="field-group">
                <label htmlFor="kb-text-content" className="field-label">
                  Text knowledge feed
                </label>
                <textarea
                  id="kb-text-content"
                  name="textContent"
                  rows={4}
                  className="field-textarea"
                  placeholder="Paste FAQs, product details, pricing notes, or policies..."
                  value={textContent}
                  onChange={(e) => setTextContent(e.target.value)}
                />
              </div>
              <div>
                <Button type="submit" variant="primary" disabled={submitting}>
                  <Type size={16} aria-hidden="true" />
                  <span>{submitting ? 'Indexing...' : 'Save & index text'}</span>
                </Button>
              </div>
            </form>
          )}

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
            {activePipelineDocs.length === 0 ? (
              <div className="vox-subpanel" style={{ padding: '18px 16px' }}>
                <p className="text-body-sm muted-text">
                  Upload a PDF on the left to view live chunking and vector indexing progress.
                </p>
              </div>
            ) : (
              activePipelineDocs.map((doc) =>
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
              id="kb-filter-agent"
              name="agentFilter"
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
              id="kb-filter-status"
              name="statusFilter"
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
                id="kb-search-pdfs"
                name="query"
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
              {documents.length === 0 ? 'No PDFs uploaded yet' : 'No documents match your filter'}
            </p>
            <p className="text-body-md muted-text">
              {documents.length === 0
                ? 'Select or drop a PDF document above to index it for your Voice Agents.'
                : 'Adjust your search term or upload a new PDF document above.'}
            </p>
            {documents.length > 0 && (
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
            )}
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
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span className="text-label-lg" style={{ color: 'var(--color-on-surface)' }}>
                            {doc.fileName}
                          </span>
                          <Badge tone="info">
                            {(doc.sourceType || 'pdf').toUpperCase()}
                          </Badge>
                        </div>
                        <span className="text-body-sm muted-text">
                          {doc.category}
                          {doc.sourceUrl ? ` • ${doc.sourceUrl}` : ''}
                        </span>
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
