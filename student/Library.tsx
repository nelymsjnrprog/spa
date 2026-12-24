
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Navbar, Container, Card } from '../ui/Layout';
import { libraryService } from '../services/libraryService';
import { LibraryResource } from '../core/types';
import { useAuth } from '../auth/AuthProvider';

type SearchField = 'all' | 'title' | 'description' | 'filename';

const StudentLibrary: React.FC = () => {
  const { profile } = useAuth();
  const [resources, setResources] = useState<LibraryResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedResource, setSelectedResource] = useState<LibraryResource | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchField, setSearchField] = useState<SearchField>('all');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const filterContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Wait for profile to load
    if (!profile) return;

    if (!profile.level) {
      setLoading(false);
      return;
    }
    
    let unsubscribed = false;
    setLoading(true);

    try {
      const unsub = libraryService.subscribeToLibrary(
        (data) => {
          if (!unsubscribed) {
            setResources(data);
            setLoading(false);
          }
        },
        { level: profile.level, onlyPublished: true }
      );
      
      return () => {
        unsubscribed = true;
        unsub();
      };
    } catch (err) {
      console.error('Library subscription error:', err);
      setLoading(false);
    }
  }, [profile]);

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
      if (!search) return true;
      const fields: Record<SearchField, string[]> = {
        all: [resource.title, resource.description || '', resource.fileName],
        title: [resource.title],
        description: [resource.description || ''],
        filename: [resource.fileName]
      };
      return fields[searchField].some(value => value.toLowerCase().includes(search));
    });
  }, [resources, searchQuery, searchField]);

  const formatFileSize = (fileSize?: number) => (
    fileSize ? `${(fileSize / 1024 / 1024).toFixed(1)} MB` : '—'
  );

  const formatUploadedDate = (value: LibraryResource['uploadedAt']) => {
    const date = value?.toDate?.()
      || (value?.seconds ? new Date(value.seconds * 1000) : new Date(value));
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString();
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <Container>
        <div className="mb-5">
          <h1 className="text-2xl font-black tracking-tight text-slate-900">Library</h1>
        </div>

        <div className="relative mb-3 w-full sm:max-w-xl" ref={filterContainerRef}>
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
              onClick={() => setIsFilterOpen(open => !open)}
              aria-label={`Search filters${searchField !== 'all' ? `, ${searchField} selected` : ''}`}
              aria-expanded={isFilterOpen}
              className={`relative mr-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                isFilterOpen ? 'bg-primary-50 text-primary-700' : 'text-slate-500 hover:bg-slate-100'
              }`}
            >
              <i className="fas fa-filter text-sm" aria-hidden="true"></i>
              {searchField !== 'all' && (
                <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-primary-600" aria-hidden="true"></span>
              )}
            </button>
          </div>

          {isFilterOpen && (
            <div className="absolute left-0 right-0 z-30 mt-2 rounded-xl border border-slate-200 bg-white p-4 shadow-xl animate-in fade-in slide-in-from-top-2 duration-150 sm:right-0 sm:left-auto sm:w-72">
              <p className="mb-2 text-xs font-semibold text-slate-600">Search within</p>
              <div className="space-y-1">
                {([
                  ['all', 'All details'],
                  ['title', 'Title'],
                  ['description', 'Description'],
                  ['filename', 'File name']
                ] as const).map(([field, label]) => (
                  <label key={field} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm text-slate-700 hover:bg-slate-50">
                    <input
                      type="radio"
                      name="library-search-field"
                      value={field}
                      checked={searchField === field}
                      onChange={() => setSearchField(field)}
                      className="text-primary-600 focus:ring-primary-500"
                    />
                    {label}
                  </label>
                ))}
              </div>
              <div className="mt-3 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setSearchField('all');
                    setSearchQuery('');
                    setIsFilterOpen(false);
                  }}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                >
                  Clear search and filters
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
          <span>Study materials</span>
          <span>{filteredResources.length} items</span>
        </div>

        <Card className="overflow-hidden border border-slate-300 shadow-sm">
          <div className="max-h-[70vh] overflow-auto">
            <table className="w-full min-w-[900px] border-collapse text-left text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700">
                  {['#', 'Study material', 'Description', 'File', 'Size', 'Added', 'Action'].map(heading => (
                    <th key={heading} scope="col" className="sticky top-0 z-10 border border-slate-300 bg-slate-100 px-3 py-3 text-[10px] font-black uppercase tracking-wide">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7} className="border border-slate-300 px-6 py-12 text-center font-medium text-slate-500">
                      <i className="fas fa-circle-notch mb-2 block animate-spin text-lg"></i>
                      Opening Library...
                    </td>
                  </tr>
                ) : filteredResources.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="border border-slate-300 px-6 py-12 text-center text-slate-500">
                      {resources.length === 0 ? 'No study materials are available yet.' : 'No materials match your search.'}
                    </td>
                  </tr>
                ) : (
                  filteredResources.map((resource, index) => (
                    <tr key={resource.id} className="odd:bg-white even:bg-slate-50 hover:bg-sky-50">
                      <td className="w-12 border border-slate-200 px-3 py-2.5 text-right tabular-nums text-slate-500">{index + 1}</td>
                      <td className="max-w-[260px] border border-slate-200 px-3 py-2.5 font-semibold text-slate-900">{resource.title}</td>
                      <td className="max-w-[360px] border border-slate-200 px-3 py-2.5 text-slate-600">{resource.description || '—'}</td>
                      <td className="max-w-[220px] border border-slate-200 px-3 py-2.5">
                        <span className="inline-flex items-center gap-2 text-slate-700">
                          <i className="fas fa-file-pdf text-red-500" aria-hidden="true"></i>
                          <span className="truncate">{resource.fileName || 'PDF handout'}</span>
                        </span>
                      </td>
                      <td className="whitespace-nowrap border border-slate-200 px-3 py-2.5 tabular-nums text-slate-600">{formatFileSize(resource.fileSize)}</td>
                      <td className="whitespace-nowrap border border-slate-200 px-3 py-2.5 text-slate-600">{formatUploadedDate(resource.uploadedAt)}</td>
                      <td className="border border-slate-200 px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => setSelectedResource(resource)}
                          className="inline-flex items-center gap-1.5 rounded-md bg-primary-600 px-3 py-1.5 font-semibold text-white transition hover:bg-primary-700"
                        >
                          <i className="fas fa-book-reader" aria-hidden="true"></i>
                          Read
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Enhanced PDF Reader Modal */}
        {selectedResource && (
          <PDFViewer 
            resource={selectedResource} 
            onClose={() => setSelectedResource(null)} 
          />
        )}
      </Container>
    </div>
  );
};

const PDFViewer: React.FC<{ resource: LibraryResource; onClose: () => void }> = ({ resource, onClose }) => {

  useEffect(() => {
    const handleContextMenu = (e: MouseEvent) => e.preventDefault();
    const handleKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };

    document.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-[#525659] animate-in fade-in duration-300">
      {/* Floating Close Button */}
      <button 
        onClick={onClose}
        className="absolute top-6 right-6 z-[110] w-12 h-12 rounded-full bg-black/40 text-white flex items-center justify-center hover:bg-black/60 transition-all shadow-2xl active:scale-90 border border-white/10 backdrop-blur-md"
        title="Close Reader (Esc)"
      >
        <i className="fas fa-times text-xl"></i>
      </button>

      {/* Full Screen PDF Content */}
      <div className="flex-1 relative">
        <iframe 
          src={`${resource.fileUrl}#toolbar=0&navpanes=0`} 
          className="w-full h-full border-none"
          title={resource.title}
        ></iframe>
      </div>
    </div>
  );
};

export default StudentLibrary;
