import { useMemo, useState } from 'react';
import {
  Download,
  Eye,
  EyeOff,
  FolderOutput,
  FolderPlus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import type {
  ExtractedAttachment,
  FileCategory,
  FolderStructure,
  OrganizerSettings,
} from '../types/organizer';
import { UNCATEGORIZED_FOLDER } from '../lib/companyDetector';
import {
  formatBytes,
  formatShortDate,
  type PlannedExportFile,
} from '../lib/folderExporter';

interface AttachmentTableProps {
  attachments: ExtractedAttachment[];
  exportPlanMap: Map<string, PlannedExportFile>;
  companyNames: string[];
  selectedFolder: string | null;
  settings: OrganizerSettings;
  inlineHiddenCount: number;
  onUpdateSettings: (patch: Partial<OrganizerSettings>) => void;
  onReassignCompany: (attachmentIds: string[], newCompany: string, saveAsRule: boolean) => void;
  onToggleExcluded: (attachmentIds: string[], excluded: boolean) => void;
  onPreviewAttachment: (attachment: ExtractedAttachment) => void;
  onDownloadSingle: (attachment: ExtractedAttachment) => void;
  onExportSelected: (attachmentIds: string[]) => void;
  onSaveToLocalFolder?: () => void;
  showLocalFolderAction: boolean;
}

const CATEGORY_TABS: { id: 'all' | FileCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'pdf', label: 'PDF' },
  { id: 'spreadsheet', label: 'Spreadsheets' },
  { id: 'document', label: 'Documents' },
  { id: 'image', label: 'Images' },
  { id: 'other', label: 'Other' },
];

const CATEGORY_SHORT_LABEL: Record<FileCategory, string> = {
  pdf: 'PDF',
  spreadsheet: 'Sheet',
  document: 'Doc',
  image: 'Image',
  archive: 'Archive',
  other: 'File',
};

export function AttachmentTable({
  attachments,
  exportPlanMap,
  companyNames,
  selectedFolder,
  settings,
  inlineHiddenCount,
  onUpdateSettings,
  onReassignCompany,
  onToggleExcluded,
  onPreviewAttachment,
  onDownloadSingle,
  onExportSelected,
  onSaveToLocalFolder,
  showLocalFolderAction,
}: AttachmentTableProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | FileCategory>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkCompanyInput, setBulkCompanyInput] = useState('');
  const [showBulkMove, setShowBulkMove] = useState(false);
  const [bulkSaveRule, setBulkSaveRule] = useState(true);

  // Filter rows by active folder, inline signature setting, category, and search query
  const visibleRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return attachments.filter((att) => {
      if (settings.excludeInlineImages && att.isInlineSignature) return false;
      if (selectedFolder !== null && att.company !== selectedFolder) return false;
      if (categoryFilter !== 'all') {
        if (categoryFilter === 'other') {
          if (att.category !== 'other' && att.category !== 'archive') return false;
        } else if (att.category !== categoryFilter) {
          return false;
        }
      }
      if (q) {
        const haystack =
          `${att.fileName} ${att.company} ${att.sourceEmailSubject} ${att.senderEmail} ${att.senderName}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [attachments, settings.excludeInlineImages, selectedFolder, categoryFilter, searchQuery]);

  const activeVisibleIds = useMemo(() => new Set(visibleRows.map((r) => r.id)), [visibleRows]);

  const effectiveSelectedIds = useMemo(
    () => Array.from(selectedIds).filter((id) => activeVisibleIds.has(id)),
    [selectedIds, activeVisibleIds]
  );

  const allVisibleSelected =
    visibleRows.length > 0 && effectiveSelectedIds.length === visibleRows.length;

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(visibleRows.map((r) => r.id)));
    }
  };

  const toggleRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleBulkMoveSubmit = () => {
    const target = bulkCompanyInput.trim();
    if (!target || effectiveSelectedIds.length === 0) return;
    onReassignCompany(effectiveSelectedIds, target, bulkSaveRule);
    setShowBulkMove(false);
    setBulkCompanyInput('');
    setSelectedIds(new Set());
  };

  const totalSize = useMemo(
    () => visibleRows.filter((r) => !r.excluded).reduce((sum, r) => sum + r.size, 0),
    [visibleRows]
  );

  const uniqueCompanyCount = useMemo(
    () => new Set(visibleRows.filter((r) => !r.excluded).map((r) => r.company)).size,
    [visibleRows]
  );

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Summary & Structure Controls Bar */}
      <div className="px-6 py-4 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold tracking-tight text-slate-900 truncate">
            {selectedFolder === null ? 'All Company Folders' : selectedFolder}
          </h1>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
            <span className="font-mono tabular-nums text-slate-700">
              {visibleRows.filter((r) => !r.excluded).length} files
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{formatBytes(totalSize)}</span>
            {selectedFolder === null && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{uniqueCompanyCount} company folders</span>
              </>
            )}
            {inlineHiddenCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ excludeInlineImages: !settings.excludeInlineImages })
                  }
                  className="text-slate-600 hover:text-blue-700 underline underline-offset-2 transition-colors"
                >
                  {settings.excludeInlineImages
                    ? `${inlineHiddenCount} signature logo${inlineHiddenCount === 1 ? '' : 's'} hidden`
                    : `Showing ${inlineHiddenCount} signature logo${inlineHiddenCount === 1 ? '' : 's'}`}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Folder Layout & Direct Save Controls */}
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <label className="flex items-center gap-2 text-xs text-slate-600 whitespace-nowrap">
            <span>Folder layout</span>
            <select
              value={settings.folderStructure}
              onChange={(e) =>
                onUpdateSettings({ folderStructure: e.target.value as FolderStructure })
              }
              aria-label="Folder structure layout"
              className="bg-slate-50 border border-slate-300 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="company">Company / File</option>
              <option value="company-month">Company / YYYY-MM / File</option>
              <option value="company-type">Company / File Type / File</option>
            </select>
          </label>

          {showLocalFolderAction && onSaveToLocalFolder && (
            <button
              type="button"
              onClick={onSaveToLocalFolder}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <FolderOutput className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Save to Local Folder</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="px-6 py-2.5 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        {/* Segmented Category Filter */}
        <div className="flex items-center gap-0.5 p-0.5 bg-slate-200/70 rounded-lg overflow-x-auto">
          {CATEGORY_TABS.map((tab) => {
            const active = categoryFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategoryFilter(tab.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Live Search */}
        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search filename, company, or sender..."
            className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Bulk Action Bar (Contextual when rows selected) */}
      {effectiveSelectedIds.length > 0 && (
        <div className="px-6 py-2.5 bg-blue-50 border-b border-blue-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs">
            <span className="font-mono tabular-nums font-medium text-blue-900">
              {effectiveSelectedIds.length} selected
            </span>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="text-blue-700 hover:underline whitespace-nowrap"
            >
              Clear selection
            </button>
          </div>

          {showBulkMove ? (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                list="company-folder-options"
                value={bulkCompanyInput}
                onChange={(e) => setBulkCompanyInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleBulkMoveSubmit();
                  if (e.key === 'Escape') setShowBulkMove(false);
                }}
                placeholder="Type or choose company folder..."
                autoFocus
                className="px-2.5 py-1 text-xs bg-white border border-blue-400 rounded-md text-slate-900 w-56 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={bulkSaveRule}
                  onChange={(e) => setBulkSaveRule(e.target.checked)}
                  className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                <span>Save rule</span>
              </label>
              <button
                type="button"
                onClick={handleBulkMoveSubmit}
                className="px-3 py-1 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md whitespace-nowrap"
              >
                Move
              </button>
              <button
                type="button"
                onClick={() => setShowBulkMove(false)}
                className="px-2 py-1 text-xs text-slate-600 hover:text-slate-900 whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowBulkMove(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-md whitespace-nowrap"
              >
                <FolderPlus className="w-3.5 h-3.5 text-slate-500" />
                <span>Move to Company</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleExcluded(effectiveSelectedIds, true);
                  setSelectedIds(new Set());
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-md whitespace-nowrap"
              >
                <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                <span>Exclude</span>
              </button>
              <button
                type="button"
                onClick={() => onExportSelected(effectiveSelectedIds)}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Selected ZIP</span>
              </button>
            </div>
          )}
        </div>
      )}

      <datalist id="company-folder-options">
        {companyNames
          .filter((n) => n !== UNCATEGORIZED_FOLDER)
          .map((name) => (
            <option key={name} value={name} />
          ))}
      </datalist>

      {/* High-Density Attachment Grid */}
      <div className="flex-1 overflow-auto bg-white">
        {visibleRows.length === 0 ? (
          <div className="py-20 px-6 text-center">
            <p className="text-sm font-medium text-slate-900 mb-1">No matching attachments</p>
            <p className="text-xs text-slate-500 mb-4">
              Try clearing your search filter or switching to All file types.
            </p>
            {(searchQuery || categoryFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategoryFilter('all');
                }}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
              <tr>
                <th className="py-2.5 pl-6 pr-2 w-10">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    aria-label="Select all visible attachments"
                    className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                </th>
                <th className="py-2.5 px-3">Attachment & Export Path</th>
                <th className="py-2.5 px-3 w-52">Company Folder</th>
                <th className="py-2.5 px-3">Source Email</th>
                <th className="py-2.5 px-3 w-28 text-right">Date</th>
                <th className="py-2.5 px-3 w-24 text-right">Size</th>
                <th className="py-2.5 pl-2 pr-6 w-28 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {visibleRows.map((att) => {
                const planned = exportPlanMap.get(att.id);
                const isSelected = selectedIds.has(att.id);
                const isUncategorized = att.company === UNCATEGORIZED_FOLDER;

                return (
                  <tr
                    key={att.id}
                    className={`group transition-colors ${
                      att.excluded
                        ? 'bg-slate-50/70 opacity-60'
                        : isSelected
                          ? 'bg-blue-50/40'
                          : 'hover:bg-slate-50/90'
                    }`}
                  >
                    <td className="py-2.5 pl-6 pr-2 align-middle">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleRow(att.id)}
                        aria-label={`Select ${att.fileName}`}
                        className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                      />
                    </td>

                    {/* Filename & Resolved Folder Path */}
                    <td className="py-2.5 px-3 align-middle max-w-xs">
                      <button
                        type="button"
                        onClick={() => onPreviewAttachment(att)}
                        className="text-left group/name block max-w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                      >
                        <div
                          className={`font-medium truncate group-hover/name:text-blue-700 transition-colors ${
                            att.excluded ? 'line-through text-slate-500' : 'text-slate-900'
                          }`}
                          title={att.fileName}
                        >
                          {att.fileName}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 truncate">
                          <span className="font-mono text-[11px] text-slate-500 shrink-0">
                            {CATEGORY_SHORT_LABEL[att.category]}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[11px] text-slate-400 truncate">
                            {att.excluded
                              ? 'Excluded from export'
                              : planned?.relativePath || `${att.company}/${att.fileName}`}
                          </span>
                        </div>
                      </button>
                    </td>

                    {/* Inline Company Selector */}
                    <td className="py-2.5 px-3 align-middle">
                      <CompanyInlineCell
                        value={att.company}
                        isUncategorized={isUncategorized}
                        companyNames={companyNames}
                        matchReason={att.matchReason}
                        onChange={(nextCompany) => onReassignCompany([att.id], nextCompany, false)}
                      />
                    </td>

                    {/* Source Email Metadata */}
                    <td className="py-2.5 px-3 align-middle max-w-xs">
                      <div className="text-xs font-medium text-slate-800 truncate" title={att.sourceEmailSubject}>
                        {att.sourceEmailSubject}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 truncate">
                        {att.senderEmail || att.senderName || att.sourceEmailFile}
                      </div>
                    </td>

                    {/* Date */}
                    <td className="py-2.5 px-3 align-middle text-right font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                      {formatShortDate(att.emailDate)}
                    </td>

                    {/* File Size */}
                    <td className="py-2.5 px-3 align-middle text-right font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                      {formatBytes(att.size)}
                    </td>

                    {/* Row Actions */}
                    <td className="py-2.5 pl-2 pr-6 align-middle text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onPreviewAttachment(att)}
                          title="Preview attachment"
                          aria-label={`Preview ${att.fileName}`}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDownloadSingle(att)}
                          title="Download single file"
                          aria-label={`Download ${att.fileName}`}
                          className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-slate-200/70 rounded transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        {att.excluded ? (
                          <button
                            type="button"
                            onClick={() => onToggleExcluded([att.id], false)}
                            title="Restore to export"
                            aria-label={`Restore ${att.fileName}`}
                            className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-slate-200/70 rounded transition-colors"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onToggleExcluded([att.id], true)}
                            title="Exclude from export"
                            aria-label={`Exclude ${att.fileName}`}
                            className="p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-200/70 rounded transition-colors"
                          >
                            <EyeOff className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

interface CompanyInlineCellProps {
  value: string;
  isUncategorized: boolean;
  companyNames: string[];
  matchReason: string;
  onChange: (nextCompany: string) => void;
}

function CompanyInlineCell({
  value,
  isUncategorized,
  companyNames,
  matchReason,
  onChange,
}: CompanyInlineCellProps) {
  const [creatingNew, setCreatingNew] = useState(false);
  const [newName, setNewName] = useState('');

  if (creatingNew) {
    return (
      <div className="flex items-center gap-1">
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && newName.trim()) {
              onChange(newName.trim());
              setCreatingNew(false);
              setNewName('');
            }
            if (e.key === 'Escape') {
              setCreatingNew(false);
              setNewName('');
            }
          }}
          placeholder="New company..."
          autoFocus
          className="w-32 px-2 py-1 text-xs bg-white border border-blue-600 rounded text-slate-900 focus:outline-none"
        />
        <button
          type="button"
          onClick={() => {
            if (newName.trim()) {
              onChange(newName.trim());
            }
            setCreatingNew(false);
            setNewName('');
          }}
          className="px-2 py-1 text-xs font-medium text-white bg-blue-700 rounded hover:bg-blue-800"
        >
          Set
        </button>
      </div>
    );
  }

  return (
    <div title={matchReason}>
      <select
        value={value}
        onChange={(e) => {
          if (e.target.value === '__new__') {
            setCreatingNew(true);
            return;
          }
          onChange(e.target.value);
        }}
        aria-label="Assigned company folder"
        className={`w-full max-w-[190px] bg-transparent hover:bg-slate-100 border border-transparent hover:border-slate-300 rounded px-1.5 py-1 text-xs font-medium focus:bg-white focus:border-blue-600 focus:outline-none transition-colors cursor-pointer ${
          isUncategorized ? 'text-amber-700' : 'text-slate-900'
        }`}
      >
        {companyNames.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
        {!companyNames.includes(value) && <option value={value}>{value}</option>}
        <option value="__new__">+ New company folder...</option>
      </select>
    </div>
  );
}
