import { useState } from 'react';
import {
  Check,
  Download,
  Folder,
  FolderOpen,
  Mail,
  Pencil,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type { ActiveView, CompanyFolderSummary } from '../types/organizer';
import { UNCATEGORIZED_FOLDER } from '../lib/companyDetector';
import { formatBytes } from '../lib/folderExporter';

interface SidebarProps {
  activeView: ActiveView;
  selectedFolder: string | null;
  folders: CompanyFolderSummary[];
  totalActiveAttachments: number;
  totalEmails: number;
  rulesCount: number;
  onSelectAllFolders: () => void;
  onSelectFolder: (companyName: string) => void;
  onSelectView: (view: ActiveView) => void;
  onRenameFolder: (oldName: string, newName: string) => void;
  onExportSingleFolder: (companyName: string) => void;
  onClearWorkspace: () => void;
}

export function Sidebar({
  activeView,
  selectedFolder,
  folders,
  totalActiveAttachments,
  totalEmails,
  rulesCount,
  onSelectAllFolders,
  onSelectFolder,
  onSelectView,
  onRenameFolder,
  onExportSingleFolder,
  onClearWorkspace,
}: SidebarProps) {
  const [editingFolder, setEditingFolder] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const startRename = (folderName: string) => {
    setEditingFolder(folderName);
    setDraftName(folderName);
  };

  const commitRename = () => {
    if (editingFolder && draftName.trim() && draftName.trim() !== editingFolder) {
      onRenameFolder(editingFolder, draftName.trim());
    }
    setEditingFolder(null);
    setDraftName('');
  };

  const cancelRename = () => {
    setEditingFolder(null);
    setDraftName('');
  };

  return (
    <aside className="w-64 shrink-0 bg-slate-100/80 border-r border-slate-200 flex flex-col h-full select-none">
      {/* Brand Wordmark */}
      <div className="h-14 px-5 flex items-center border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={onSelectAllFolders}
          className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
        >
          Sortdesk
        </button>
      </div>

      {/* Primary Workspace Navigation */}
      <nav className="px-3 pt-4 pb-3 space-y-0.5 border-b border-slate-200/80">
        <button
          type="button"
          onClick={onSelectAllFolders}
          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
            activeView === 'folders' && selectedFolder === null
              ? 'bg-white text-slate-900 border border-slate-200/90'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 border border-transparent'
          }`}
        >
          <span className="flex items-center gap-2.5 truncate">
            <FolderOpen className="w-4 h-4 shrink-0 text-slate-500" />
            <span>All Folders</span>
          </span>
          <span className="font-mono text-xs tabular-nums text-slate-500 shrink-0">
            {totalActiveAttachments}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectView('emails')}
          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
            activeView === 'emails'
              ? 'bg-white text-slate-900 border border-slate-200/90'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 border border-transparent'
          }`}
        >
          <span className="flex items-center gap-2.5 truncate">
            <Mail className="w-4 h-4 shrink-0 text-slate-500" />
            <span>Source Emails</span>
          </span>
          <span className="font-mono text-xs tabular-nums text-slate-500 shrink-0">
            {totalEmails}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectView('rules')}
          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
            activeView === 'rules'
              ? 'bg-white text-slate-900 border border-slate-200/90'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 border border-transparent'
          }`}
        >
          <span className="flex items-center gap-2.5 truncate">
            <SlidersHorizontal className="w-4 h-4 shrink-0 text-slate-500" />
            <span>Routing Rules</span>
          </span>
          <span className="font-mono text-xs tabular-nums text-slate-500 shrink-0">
            {rulesCount}
          </span>
        </button>
      </nav>

      {/* Company Folder Tree */}
      <div className="flex-1 overflow-y-auto px-3 py-4">
        <div className="px-2.5 mb-2 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">Company Folders</span>
          <span className="font-mono text-xs tabular-nums text-slate-400">{folders.length}</span>
        </div>

        {folders.length === 0 ? (
          <p className="px-2.5 py-3 text-xs text-slate-500 leading-relaxed">
            Folders appear automatically by company as soon as you drop Outlook emails.
          </p>
        ) : (
          <ul className="space-y-0.5">
            {folders.map((folder) => {
              const isSelected = activeView === 'folders' && selectedFolder === folder.name;
              const isEditing = editingFolder === folder.name;

              return (
                <li key={folder.name} className="group">
                  {isEditing ? (
                    <div className="flex items-center gap-1 px-1.5 py-1 bg-white border border-blue-600 rounded-md">
                      <input
                        type="text"
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRename();
                          if (e.key === 'Escape') cancelRename();
                        }}
                        autoFocus
                        aria-label="Rename company folder"
                        className="w-full min-w-0 text-xs text-slate-900 bg-transparent focus:outline-none px-1 py-0.5"
                      />
                      <button
                        type="button"
                        onClick={commitRename}
                        aria-label="Save folder name"
                        className="p-1 text-blue-700 hover:bg-blue-50 rounded"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={cancelRename}
                        aria-label="Cancel rename"
                        className="p-1 text-slate-500 hover:bg-slate-100 rounded"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div
                      className={`flex items-center justify-between gap-1 rounded-md transition-colors ${
                        isSelected
                          ? 'bg-white text-slate-900 border border-slate-200/90'
                          : 'text-slate-700 hover:bg-slate-200/60 border border-transparent'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectFolder(folder.name)}
                        title={`${folder.name} — ${folder.fileCount} files (${formatBytes(folder.totalSize)})`}
                        className="flex-1 min-w-0 flex items-center gap-2 px-2.5 py-1.5 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md"
                      >
                        <Folder
                          className={`w-4 h-4 shrink-0 ${
                            folder.isUncategorized
                              ? 'text-amber-600'
                              : isSelected
                                ? 'text-blue-700'
                                : 'text-slate-400'
                          }`}
                        />
                        <span
                          className={`truncate ${
                            folder.isUncategorized
                              ? 'text-amber-800 font-medium'
                              : isSelected
                                ? 'font-semibold text-slate-900'
                                : 'font-normal'
                          }`}
                        >
                          {folder.name}
                        </span>
                      </button>

                      <div className="flex items-center pr-1.5 shrink-0">
                        <div className="hidden group-hover:flex items-center gap-0.5 mr-1">
                          {folder.name !== UNCATEGORIZED_FOLDER && (
                            <button
                              type="button"
                              onClick={() => startRename(folder.name)}
                              title="Rename or merge folder"
                              aria-label={`Rename ${folder.name}`}
                              className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onExportSingleFolder(folder.name)}
                            title={`Download ${folder.name} folder as ZIP`}
                            aria-label={`Download ${folder.name} as ZIP`}
                            className="p-1 text-slate-500 hover:text-blue-700 hover:bg-slate-200/70 rounded"
                          >
                            <Download className="w-3 h-3" />
                          </button>
                        </div>
                        <span className="font-mono text-xs tabular-nums text-slate-500 px-1">
                          {folder.fileCount}
                        </span>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Footer Utility Area */}
      <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between gap-2 text-xs text-slate-500 shrink-0">
        <span className="truncate">Processed locally in browser</span>
        {totalEmails > 0 && (
          <button
            type="button"
            onClick={onClearWorkspace}
            title="Clear current batch"
            className="inline-flex items-center gap-1 text-slate-500 hover:text-red-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        )}
      </div>
    </aside>
  );
}
