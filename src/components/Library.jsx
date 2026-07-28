import { ChevronDown, Search, UploadCloud, Loader2, Download, ListChecks, Trash2, CheckSquare, Square } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import { libraryMaterials } from '../data/mockData';
import { uploadLearningMaterialApi, fetchIngestedMaterialsApi, deleteLearningMaterialApi } from '../services/api';
import ConfirmDialog from './ConfirmDialog';

export default function Library() {
  const [subject, setSubject] = useState('All subjects');
  const [isUploading, setIsUploading] = useState(false);
  const [ingestedMaterials, setIngestedMaterials] = useState([]);
  const [isSelectingMaterials, setIsSelectingMaterials] = useState(false);
  const [selectedMaterialFilenames, setSelectedMaterialFilenames] = useState([]);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeletingMaterials, setIsDeletingMaterials] = useState(false);
  const fileInputRef = useRef(null);

  const loadMaterials = async () => {
    const uploaded = await fetchIngestedMaterialsApi();
    setIngestedMaterials(uploaded || []);
  };

  useEffect(() => {
    loadMaterials();
  }, []);

  const handleUploadClick = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setIsUploading(true);
    const res = await uploadLearningMaterialApi(file, file.name);
    setIsUploading(false);

    if (res.error) {
      alert(`Upload failed: ${res.message}`);
    } else {
      alert(`Success! Ingested ${res.result?.chunks_ingested || 0} chunks from ${file.name}. You can now download or generate flashcards based on this material.`);
      await loadMaterials();
    }

    // Reset input
    e.target.value = '';
  };

  const handleDownload = (material) => {
    if (!material) return;

    if (material.downloadUrl || material.filename) {
      const url = material.downloadUrl || `http://localhost:8000/api/library/download/${encodeURIComponent(material.filename)}`;
      const link = document.createElement('a');
      link.href = url;
      link.download = material.filename || `${material.title}.txt`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else {
      // For default mock materials without a physical file on backend, construct a downloadable text file
      const fileContent = `TITLE: ${material.title}\nSUBJECT: ${material.subject} (${material.grade})\nCOMPETENCY CODE: ${material.code}\nCOMPETENCY: ${material.competency}\n\nTEACHING NOTES / CONTENT:\n${material.content}`;
      const textBlob = new Blob([fileContent], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(textBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${material.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_material.txt`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
  };

  const toggleMaterialSelection = (filename) => {
    setSelectedMaterialFilenames((current) => (
      current.includes(filename)
        ? current.filter((selectedFilename) => selectedFilename !== filename)
        : [...current, filename]
    ));
  };

  const toggleMaterialSelectionMode = () => {
    setIsSelectingMaterials((current) => !current);
    setSelectedMaterialFilenames([]);
  };

  const handleDeleteSelectedMaterials = async () => {
    if (selectedMaterialFilenames.length === 0) return;
    setIsDeletingMaterials(true);
    const results = await Promise.all(selectedMaterialFilenames.map(deleteLearningMaterialApi));
    setIsDeletingMaterials(false);
    const failedResult = results.find((result) => result?.error);
    if (failedResult) {
      alert(failedResult.message);
      return;
    }
    setSelectedMaterialFilenames([]);
    setIsSelectingMaterials(false);
    setShowDeleteConfirm(false);
    await loadMaterials();
  };

  // Format uploaded materials into UI card format
  const customMaterialCards = ingestedMaterials.map((item, idx) => ({
    id: `uploaded-${idx}-${item.filename || item.source}`,
    title: item.source || item.filename,
    subject: item.subject || 'Uploaded',
    grade: item.grade || 'Grade 3',
    code: `UPLOADED · ${item.chunk_count || 1} VECTOR CHUNKS`,
    competency: `Uploaded material file: ${item.filename || item.source}`,
    content: `Ingested into RAG store on ${item.created_at ? new Date(item.created_at).toLocaleDateString() : 'recent upload'}. This material is fully available for download and grounded flashcard generation.`,
    filename: item.filename || item.source,
    downloadUrl: item.download_url ? `http://localhost:8000${item.download_url}` : null,
    isUploaded: true,
  }));

  const allMaterials = [...customMaterialCards, ...libraryMaterials];

  const shown = allMaterials.filter(
    (material) => subject === 'All subjects' || material.subject === subject
  );

  return (
    <div className="mx-auto max-w-6xl">
      <header className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-extrabold uppercase tracking-[0.16em] text-teal-600">
            Lakad library
          </p>
          <h1 className="mt-2 font-display text-4xl text-ink">
            Materials for the work in front of you.
          </h1>
          <p className="mt-2 max-w-2xl font-semibold text-ink/60">
            Reviewed by the Lakad team and mapped to Grade 3 competencies. Upload custom materials or download learning materials directly.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <input
            type="file"
            accept=".txt,.md,.pdf,.doc,.docx"
            className="hidden"
            ref={fileInputRef}
            onChange={handleFileChange}
          />
          <button
            onClick={handleUploadClick}
            disabled={isUploading}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-extrabold text-white transition hover:bg-teal-700 shadow-soft disabled:opacity-70"
          >
            {isUploading ? <Loader2 size={18} className="animate-spin" /> : <UploadCloud size={18} />}
            {isUploading ? 'Ingesting...' : 'Upload Material'}
          </button>
        </div>
      </header>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <label className="relative flex min-w-44 items-center rounded-xl border border-ink/10 bg-paper px-4 py-3 shadow-soft">
          <span className="text-sm font-extrabold">Grade 3</span>
          <ChevronDown className="ml-auto text-ink/50" size={18} />
          <select aria-label="Grade" className="absolute inset-0 cursor-pointer opacity-0">
            <option>Grade 3</option>
          </select>
        </label>
        <label className="relative flex min-w-48 items-center rounded-xl border border-ink/10 bg-paper px-4 py-3 shadow-soft">
          <span className="text-sm font-extrabold">{subject}</span>
          <ChevronDown className="ml-auto text-ink/50" size={18} />
          <select
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            aria-label="Subject"
            className="absolute inset-0 cursor-pointer opacity-0"
          >
            <option>All subjects</option>
            <option>Uploaded</option>
            <option>Math</option>
            <option>English</option>
            <option>Filipino</option>
          </select>
        </label>
        <div className="flex items-center gap-2 px-2 text-sm font-bold text-ink/50">
          <Search size={17} />
          {shown.length} materials
        </div>
      </div>

      {customMaterialCards.length > 0 && (
        <section className="mb-5 flex flex-wrap items-center gap-3 border-b border-ink/10 pb-5">
          <button
            onClick={toggleMaterialSelectionMode}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-extrabold transition ${
              isSelectingMaterials
                ? 'border-teal-600 bg-teal-50 text-teal-800'
                : 'border-ink/10 bg-paper text-ink/70 hover:bg-teal-50'
            }`}
          >
            <ListChecks size={17} />
            {isSelectingMaterials ? 'Cancel Selection' : 'Select Uploaded'}
          </button>

          {isSelectingMaterials && (
            <>
              <button
                onClick={() => setSelectedMaterialFilenames(
                  selectedMaterialFilenames.length === customMaterialCards.length
                    ? []
                    : customMaterialCards.map((material) => material.filename)
                )}
                className="text-sm font-extrabold text-teal-700 hover:text-teal-900"
              >
                {selectedMaterialFilenames.length === customMaterialCards.length ? 'Clear All' : 'Select All'}
              </button>
              <button
                onClick={() => setShowDeleteConfirm(true)}
                disabled={selectedMaterialFilenames.length === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-extrabold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Trash2 size={17} />
                Delete Selected ({selectedMaterialFilenames.length})
              </button>
            </>
          )}
        </section>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((material) => (
          <div
            key={material.id}
            className="group min-h-52 rounded-2xl border border-ink/5 bg-paper p-5 text-left shadow-soft transition hover:-translate-y-1 hover:shadow-lift flex flex-col justify-between"
          >
            <div>
              <div className="mb-5 flex items-start justify-between gap-2">
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-extrabold uppercase tracking-wider ${
                    material.isUploaded
                      ? 'bg-purple-100 text-purple-800'
                      : material.subject === 'Math'
                      ? 'bg-teal-50 text-teal-700'
                      : material.subject === 'English'
                      ? 'bg-orange-50 text-orange-700'
                      : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  {material.subject} · {material.grade}
                </span>
                {isSelectingMaterials && material.isUploaded && (
                  <span className="shrink-0 text-teal-700" title={selectedMaterialFilenames.includes(material.filename) ? 'Selected' : 'Not selected'}>
                    {selectedMaterialFilenames.includes(material.filename) ? <CheckSquare size={19} /> : <Square size={19} />}
                  </span>
                )}
              </div>
              <h2 className="break-words font-display text-xl leading-snug">{material.title}</h2>
              <p className="mt-2 text-xs font-extrabold text-ink/45">{material.code}</p>
            </div>
            <div className="mt-5 pt-3 border-t border-ink/5 flex items-center justify-end">
              <button
                onClick={() => {
                  if (isSelectingMaterials && material.isUploaded) {
                    toggleMaterialSelection(material.filename);
                  } else {
                    handleDownload(material);
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-extrabold text-white transition hover:bg-teal-700 shadow-soft"
              >
                {isSelectingMaterials && material.isUploaded ? (
                  <>
                    {selectedMaterialFilenames.includes(material.filename) ? <CheckSquare size={16} /> : <Square size={16} />}
                    {selectedMaterialFilenames.includes(material.filename) ? 'Selected' : 'Select Material'}
                  </>
                ) : (
                  <>
                    <Download size={16} />
                    Download Material
                  </>
                )}
              </button>
            </div>
          </div>
        ))}
      </div>

      <ConfirmDialog
        isOpen={showDeleteConfirm}
        title="Delete uploaded materials?"
        message={`You are about to permanently delete ${selectedMaterialFilenames.length === 1 ? '1 uploaded material' : `${selectedMaterialFilenames.length} uploaded materials`}. This cannot be undone.`}
        confirmLabel="Delete materials"
        isConfirming={isDeletingMaterials}
        onCancel={() => setShowDeleteConfirm(false)}
        onConfirm={handleDeleteSelectedMaterials}
      />
    </div>
  );
}