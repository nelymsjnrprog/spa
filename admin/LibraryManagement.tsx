
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Navbar, Container, Card, Modal } from '../ui/Layout';
import { libraryService } from '../services/libraryService';
import { LibraryResource } from '../core/types';
import { useAuth } from '../auth/AuthProvider';
import { adminService } from '../services/adminService';

type LibraryLevelFilter = 'all' | '100' | '200' | '300' | 'candidate';
type LibraryStatusFilter = 'all' | 'published' | 'draft';

const LibraryManagement: React.FC = () => {
  const { profile } = useAuth();
  const [resources, setResources] = useState<LibraryResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [activeLevelFilter, setActiveLevelFilter] = useState<LibraryLevelFilter>('all');
  const [draftLevelFilter, setDraftLevelFilter] = useState<LibraryLevelFilter>('all');
  const [activeStatusFilter, setActiveStatusFilter] = useState<LibraryStatusFilter>('all');
  const [draftStatusFilter, setDraftStatusFilter] = useState<LibraryStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [deleteModalData, setDeleteModalData] = useState<LibraryResource | null>(null);
  const [deleting, setDeleting] = useState(false);
  const filterContainerRef = useRef<HTMLDivElement>(null);

  // Form State
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    level: '100',
    published: true
  });
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);

  useEffect(() => {
    const filters = activeLevelFilter === 'all' ? {} : { level: activeLevelFilter };
    const unsub = libraryService.subscribeToLibrary(setResources, filters);
    setLoading(false);
    return () => unsub();
  }, [activeLevelFilter]);

  useEffect(() => {
    if (!isFilterOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !filterContainerRef.current?.contains(event.target)) {
        setIsFilterOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsFilterOpen(false);
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFilterOpen]);

  const filteredResources = useMemo(() => {
    const search = searchQuery.trim().toLowerCase();
    return resources.filter(resource => {
      if (activeStatusFilter === 'published' && !resource.published) return false;
      if (activeStatusFilter === 'draft' && resource.published) return false;
      if (!search) return true;
      return [resource.title, resource.description, resource.fileName, resource.level]
        .some(value => (value || '').toLowerCase().includes(search));
    });
  }, [resources, searchQuery, activeStatusFilter]);

  const activeFilterCount = Number(activeLevelFilter !== 'all') + Number(activeStatusFilter !== 'all');

  const applyFilters = () => {
    setActiveLevelFilter(draftLevelFilter);
    setActiveStatusFilter(draftStatusFilter);
    setIsFilterOpen(false);
  };

  const resetFilters = () => {
    setActiveLevelFilter('all');
    setDraftLevelFilter('all');
    setActiveStatusFilter('all');
    setDraftStatusFilter('all');
    setSearchQuery('');
    setIsFilterOpen(false);
  };

  const formatUploadedDate = (value: LibraryResource['uploadedAt']) => {
    const date = value?.toDate?.()
      || (value?.seconds ? new Date(value.seconds * 1000) : new Date(value));
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString();
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdfFile) return alert("Please select a PDF file.");
    if (!profile) return;

    setUploading(true);
    setUploadProgress(10); // Mock progress for start

    try {
      await libraryService.uploadResource(
        {
          title: formData.title,
          description: formData.description,
          level: formData.level,
          published: formData.published,
          fileName: pdfFile.name,
          uploadedBy: profile.uid,
          uploadedByName: profile.displayName || 'Admin'
        },
        pdfFile,
        thumbnailFile || undefined
      );

      setUploadProgress(100);
      setTimeout(() => {
        setUploading(false);
        setShowUploadModal(false);
        resetForm();
      }, 500);
    } catch (error) {
      console.error("Upload error:", error);
      alert("Failed to upload resource.");
      setUploading(false);
    }
  };

  const resetForm = () => {
    setFormData({ title: '', description: '', level: '100', published: true });
    setPdfFile(null);
    setThumbnailFile(null);
    setUploadProgress(0);
  };

  const executeDelete = async () => {
    if (!deleteModalData) return;
    setDeleting(true);
    try {
      await libraryService.deleteResource(deleteModalData.id, deleteModalData.fileUrl, deleteModalData.thumbnailUrl);
      if (profile) {
        await adminService.logAction(
          profile.uid,
          profile.displayName || 'Admin',
          'DELETE_RESOURCE',
          `Permanently deleted library resource: "${deleteModalData.title}"`
        );
      }
      setDeleteModalData(null);
    } catch (error) {
      alert("Failed to delete resource.");
    } finally {
      setDeleting(false);
    }
  };

  const togglePublish = async (resource: LibraryResource) => {
    try {
      await libraryService.togglePublish(resource.id, !resource.published);
    } catch (error) {
      alert("Failed to update status.");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <Container>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div ref={filterContainerRef} className="relative w-full sm:max-w-xl">
            <div className="flex items-center rounded-xl border border-slate-300 bg-white shadow-sm transition focus-within:ring-2 focus-within:ring-primary-500">
              <i className="fas fa-search ml-4 text-xs text-slate-400" aria-hidden="true"></i>
              <input
                type="search"
                value={searchQuery}
                onChange={event => setSearchQuery(event.target.value)}
                placeholder="Search title, description or filename"
                aria-label="Search library resources"
                className="min-w-0 flex-1 border-0 bg-transparent px-3 py-3 text-sm outline-none focus:ring-0"
              />
              <button
                type="button"
                onClick={() => {
                  setDraftLevelFilter(activeLevelFilter);
                  setDraftStatusFilter(activeStatusFilter);
                  setIsFilterOpen(open => !open);
                }}
                aria-label={`Filters${activeFilterCount ? `, ${activeFilterCount} active` : ''}`}
                aria-expanded={isFilterOpen}
                className={`relative mr-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                  isFilterOpen ? 'bg-primary-50 text-primary-700' : 'text-slate-500 hover:bg-slate-100'
                }`}
              >
                <i className="fas fa-filter text-sm" aria-hidden="true"></i>
                {activeFilterCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary-600 px-1 text-[9px] font-bold text-white">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </div>

            {isFilterOpen && (
              <div className="absolute left-0 right-0 z-30 mt-2 rounded-xl border border-slate-200 bg-white p-4 shadow-xl animate-in fade-in slide-in-from-top-2 duration-150 sm:w-80">
                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-slate-600">
                    Academic Level
                    <select
                      value={draftLevelFilter}
                      onChange={event => setDraftLevelFilter(event.target.value as LibraryLevelFilter)}
                      className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-100"
                    >
                      <option value="all">All levels</option>
                      <option value="100">Level 100</option>
                      <option value="200">Level 200</option>
                      <option value="300">Level 300</option>
                      <option value="candidate">Candidate</option>
                    </select>
                  </label>
                  <label className="block text-xs font-semibold text-slate-600">
                    Publication Status
                    <select
                      value={draftStatusFilter}
                      onChange={event => setDraftStatusFilter(event.target.value as LibraryStatusFilter)}
                      className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-100"
                    >
                      <option value="all">All statuses</option>
                      <option value="published">Published</option>
                      <option value="draft">Draft</option>
                    </select>
                  </label>
                </div>
                <div className="mt-4 flex flex-col-reverse gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:justify-between">
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                  >
                    Reset Filters
                  </button>
                  <button
                    type="button"
                    onClick={applyFilters}
                    className="rounded-lg bg-primary-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-primary-700"
                  >
                    Apply Filters
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            onClick={() => setShowUploadModal(true)}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-primary-700"
          >
            <i className="fas fa-plus"></i>
            Upload Resource
          </button>
        </div>

        <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
          <span>Library resources</span>
          <span>{filteredResources.length} of {resources.length}</span>
        </div>

        <Card className="overflow-hidden border border-slate-300 shadow-sm">
          <div className="max-h-[70vh] overflow-auto">
            <table className="w-full min-w-[1100px] border-collapse text-left text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700">
                  {['#', 'Title', 'Description', 'Level', 'PDF file', 'Status', 'Uploaded', 'Actions'].map(heading => (
                    <th key={heading} scope="col" className="sticky top-0 z-10 border border-slate-300 bg-slate-100 px-3 py-3 text-[10px] font-black uppercase tracking-wide">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={8} className="border border-slate-300 px-6 py-12 text-center font-medium text-slate-500">
                      <i className="fas fa-circle-notch mb-2 block animate-spin text-lg"></i>
                      Loading library resources...
                    </td>
                  </tr>
                ) : filteredResources.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="border border-slate-300 px-6 py-12 text-center text-slate-500">
                      {resources.length === 0 ? 'No resources found. Upload a PDF to get started.' : 'No resources match your search or filters.'}
                    </td>
                  </tr>
                ) : (
                  filteredResources.map((resource, index) => (
                    <tr key={resource.id} className="odd:bg-white even:bg-slate-50 hover:bg-sky-50">
                      <td className="w-12 border border-slate-200 px-3 py-2.5 text-right tabular-nums text-slate-500">{index + 1}</td>
                      <td className="max-w-[240px] border border-slate-200 px-3 py-2.5 font-semibold text-slate-900">{resource.title}</td>
                      <td className="max-w-[320px] border border-slate-200 px-3 py-2.5 text-slate-600">{resource.description || '—'}</td>
                      <td className="whitespace-nowrap border border-slate-200 px-3 py-2.5">
                        {resource.level.toLowerCase() === 'candidate' ? 'Candidate' : `Level ${resource.level}`}
                      </td>
                      <td className="max-w-[220px] border border-slate-200 px-3 py-2.5">
                        <a href={resource.fileUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 font-semibold text-primary-700 hover:underline">
                          <i className="fas fa-file-pdf text-red-500" aria-hidden="true"></i>
                          <span className="truncate">{resource.fileName || 'View PDF'}</span>
                        </a>
                      </td>
                      <td className="border border-slate-200 px-3 py-2.5">
                        <span className={`inline-flex rounded-full px-2 py-1 text-[10px] font-bold ${
                          resource.published ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'
                        }`}>
                          {resource.published ? 'Published' : 'Draft'}
                        </span>
                      </td>
                      <td className="whitespace-nowrap border border-slate-200 px-3 py-2.5 text-slate-600">{formatUploadedDate(resource.uploadedAt)}</td>
                      <td className="border border-slate-200 px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => togglePublish(resource)}
                            title={resource.published ? 'Unpublish' : 'Publish'}
                            aria-label={`${resource.published ? 'Unpublish' : 'Publish'} ${resource.title}`}
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 font-semibold transition ${
                              resource.published ? 'border-slate-300 text-slate-600 hover:bg-slate-100' : 'border-primary-200 text-primary-700 hover:bg-primary-50'
                            }`}
                          >
                            <i className={`fas ${resource.published ? 'fa-eye-slash' : 'fa-eye'}`} aria-hidden="true"></i>
                            {resource.published ? 'Unpublish' : 'Publish'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteModalData(resource)}
                            title="Delete resource"
                            aria-label={`Delete ${resource.title}`}
                            className="inline-flex items-center gap-1.5 rounded-md border border-red-200 px-2.5 py-1.5 font-semibold text-red-600 transition hover:bg-red-50"
                          >
                            <i className="fas fa-trash-alt" aria-hidden="true"></i>
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Upload Modal Overlay */}
        {showUploadModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center px-6">
            <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => !uploading && setShowUploadModal(false)}></div>
            <div className="relative w-full max-w-lg bg-white rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
              <div className="p-8 md:p-10">
                <div className="flex justify-between items-center mb-8">
                  <h2 className="text-2xl font-black text-black tracking-tight">Upload Resource</h2>
                  <button onClick={() => setShowUploadModal(false)} className="text-black hover:text-black">
                    <i className="fas fa-times text-xl"></i>
                  </button>
                </div>

                <form onSubmit={handleUpload} className="space-y-6">
                  <div className="space-y-4">
                    <div>
                      <label className="text-[10px] font-black uppercase tracking-[0.2em] text-black ml-4 mb-2 block">Resource Title</label>
                      <input 
                        type="text" 
                        required
                        placeholder="e.g. Anatomy & Physiology Handout"
                        className="w-full bg-slate-50 border border-slate-100 rounded-2xl py-4 px-6 outline-none focus:ring-2 focus:ring-primary-500 transition-all font-semibold"
                        value={formData.title}
                        onChange={e => setFormData({...formData, title: e.target.value})}
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-black uppercase tracking-[0.2em] text-black ml-4 mb-2 block">Description (Optional)</label>
                      <textarea 
                        rows={2}
                        placeholder="What's this handout about?"
                        className="w-full bg-slate-50 border border-slate-100 rounded-2xl py-4 px-6 outline-none focus:ring-2 focus:ring-primary-500 transition-all font-semibold resize-none"
                        value={formData.description}
                        onChange={e => setFormData({...formData, description: e.target.value})}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-[10px] font-black uppercase tracking-[0.2em] text-black ml-4 mb-2 block">Target Level</label>
                        <select 
                          className="w-full bg-slate-50 border border-slate-100 rounded-2xl py-4 px-6 outline-none focus:ring-2 focus:ring-primary-500 transition-all font-semibold"
                          value={formData.level}
                          onChange={e => setFormData({...formData, level: e.target.value})}
                        >
                          <option value="100">Level 100</option>
                          <option value="200">Level 200</option>
                          <option value="300">Level 300</option>
                          <option value="candidate">Candidate</option>
                        </select>
                      </div>
                      <div className="flex flex-col justify-end">
                        <label className="flex items-center gap-3 bg-slate-50 border border-slate-100 rounded-2xl py-4 px-6 cursor-pointer hover:bg-slate-100 transition-all">
                          <input 
                            type="checkbox" 
                            checked={formData.published}
                            onChange={e => setFormData({...formData, published: e.target.checked})}
                            className="w-5 h-5 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                          />
                          <span className="text-sm font-bold text-black">Published</span>
                        </label>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="relative">
                        <label className="text-[10px] font-black uppercase tracking-[0.2em] text-black ml-4 mb-2 block">PDF File</label>
                        <input 
                          type="file" 
                          accept=".pdf"
                          required
                          onChange={e => setPdfFile(e.target.files?.[0] || null)}
                          className="hidden"
                          id="pdf-upload"
                        />
                        <label htmlFor="pdf-upload" className={`w-full bg-slate-50 border border-dashed rounded-2xl py-8 flex flex-col items-center justify-center cursor-pointer hover:bg-slate-100 transition-all ${pdfFile ? 'border-primary-300 bg-primary-50' : 'border-slate-200'}`}>
                          <i className={`fas ${pdfFile ? 'fa-file-circle-check text-primary-500' : 'fa-file-pdf text-slate-300'} text-2xl mb-2`}></i>
                          <span className="text-[10px] font-black uppercase tracking-widest text-black text-center px-2 truncate w-full">
                            {pdfFile ? pdfFile.name : 'Select PDF'}
                          </span>
                        </label>
                      </div>
                      <div className="relative">
                        <label className="text-[10px] font-black uppercase tracking-[0.2em] text-black ml-4 mb-2 block">Cover (Optional)</label>
                        <input 
                          type="file" 
                          accept="image/*"
                          onChange={e => setThumbnailFile(e.target.files?.[0] || null)}
                          className="hidden"
                          id="thumb-upload"
                        />
                        <label htmlFor="thumb-upload" className={`w-full bg-slate-50 border border-dashed rounded-2xl py-8 flex flex-col items-center justify-center cursor-pointer hover:bg-slate-100 transition-all ${thumbnailFile ? 'border-primary-300 bg-primary-50' : 'border-slate-200'}`}>
                          <i className={`fas ${thumbnailFile ? 'fa-image text-primary-500' : 'fa-camera text-slate-300'} text-2xl mb-2`}></i>
                          <span className="text-[10px] font-black uppercase tracking-widest text-black text-center px-2 truncate w-full">
                            {thumbnailFile ? thumbnailFile.name : 'Select Image'}
                          </span>
                        </label>
                      </div>
                    </div>
                  </div>

                  {uploading ? (
                    <div className="space-y-4 pt-4">
                      <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-primary-600 transition-all duration-500" style={{ width: `${uploadProgress}%` }}></div>
                      </div>
                      <p className="text-center text-[10px] font-black uppercase tracking-widest text-primary-600 animate-pulse">Uploading Material...</p>
                    </div>
                  ) : (
                    <button 
                      type="submit"
                      className="w-full bg-slate-900 text-white py-5 rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-primary-600 transition-all shadow-xl active:scale-95"
                    >
                      Complete Upload
                    </button>
                  )}
                </form>
              </div>
            </div>
          </div>
        )}
      </Container>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={!!deleteModalData}
        onClose={() => !deleting && setDeleteModalData(null)}
        title="Remove Resource"
        variant="danger"
        footer={
          <>
            <button
              onClick={() => setDeleteModalData(null)}
              disabled={deleting}
              className="flex-1 py-3 rounded-xl bg-slate-100 text-black font-bold hover:bg-slate-200 transition disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              onClick={executeDelete}
              disabled={deleting}
              className="flex-1 py-3 rounded-xl bg-red-600 text-white font-black hover:bg-red-700 transition active:scale-95 shadow-xl shadow-red-200 disabled:opacity-50"
            >
              {deleting ? 'Deleting...' : 'Confirm Delete'}
            </button>
          </>
        }
      >
        <div className="text-center">
          <p className="mb-4 text-black">
            Are you sure you want to permanently remove <span className="font-bold text-black">"{deleteModalData?.title}"</span>?
          </p>
          <p className="text-xs text-red-600 font-bold bg-red-50 p-3 rounded-xl">
            <i className="fas fa-exclamation-triangle mr-2"></i>
            This will delete the file from cloud storage and remove it from the student library. This action cannot be undone.
          </p>
        </div>
      </Modal>
    </div>
  );
};

export default LibraryManagement;
