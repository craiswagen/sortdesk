import { useState, type DragEvent } from 'react';
import { FolderInput, Upload } from 'lucide-react';
import { collectDroppedFiles } from '../lib/emailParser';

interface DropZoneEmptyProps {
  isProcessing: boolean;
  progressText: string;
  onFilesSelected: (files: File[]) => void;
  onTriggerFilePicker: () => void;
  onTriggerFolderPicker: () => void;
  onLoadSampleBatch: () => void;
}

export function DropZoneEmpty({
  isProcessing,
  progressText,
  onFilesSelected,
  onTriggerFilePicker,
  onTriggerFolderPicker,
  onLoadSampleBatch,
}: DropZoneEmptyProps) {
  const [isDragActive, setIsDragActive] = useState(false);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragActive) setIsDragActive(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragActive(false);
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
    const files = await collectDroppedFiles(e.dataTransfer);
    if (files.length > 0) {
      onFilesSelected(files);
    }
  };

  return (
    <div className="flex-1 flex flex-col justify-center max-w-4xl w-full mx-auto px-8 py-12">
      {/* Primary Dominant Anchor: Bulk Drop Surface */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`rounded-xl border border-dashed transition-colors duration-150 px-10 py-16 text-center ${
          isDragActive
            ? 'border-blue-600 bg-blue-50/60'
            : 'border-slate-300 bg-white hover:border-slate-400'
        }`}
      >
        <div className="w-12 h-12 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto mb-5">
          <Upload
            className={`w-5 h-5 ${isDragActive ? 'text-blue-700' : 'text-slate-700'}`}
          />
        </div>

        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 mb-2.5 [text-wrap:balance]">
          {isProcessing
            ? progressText || 'Extracting attachments from emails...'
            : isDragActive
              ? 'Release to extract and sort by company'
              : 'Drop bulk Outlook emails to organize attachments by company'}
        </h1>

        <p className="text-sm text-slate-600 max-w-xl mx-auto leading-relaxed mb-8">
          Drag Outlook <span className="font-mono text-slate-800">.msg</span> files,{' '}
          <span className="font-mono text-slate-800">.eml</span> exports,{' '}
          <span className="font-mono text-slate-800">.zip</span> archives, or entire folders here.
          Attachments are extracted privately on your device and grouped into clean company folders.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            disabled={isProcessing}
            onClick={onTriggerFilePicker}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span>Select Email Files</span>
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={onTriggerFolderPicker}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <FolderInput className="w-4 h-4 shrink-0 text-slate-500" />
            <span>Choose Folder</span>
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={onLoadSampleBatch}
            className="px-4 py-2.5 text-sm font-medium text-slate-600 hover:text-slate-900 underline-offset-4 hover:underline disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            Load Sample Batch
          </button>
        </div>

        <div className="mt-8 pt-6 border-t border-slate-100 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-slate-500">
          <span>Supports .msg, .eml, nested Outlook messages, and .zip batches</span>
          <span aria-hidden="true">·</span>
          <span>Auto-filters inline signature logos</span>
          <span aria-hidden="true">·</span>
          <span>Zero server upload</span>
        </div>
      </div>

      {/* Mechanism-to-Outcome 3-Column Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mt-10 pt-8 border-t border-slate-200/80">
        <div>
          <p className="text-xs font-mono text-slate-400 mb-1.5">01</p>
          <h2 className="text-sm font-semibold text-slate-900 mb-1">Bulk Outlook Parsing</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Reads binary <span className="font-mono text-xs text-slate-700">.msg</span> and MIME{' '}
            <span className="font-mono text-xs text-slate-700">.eml</span> headers, Exchange SMTP
            addresses, forwarded threads, and embedded attachments in one drop.
          </p>
        </div>

        <div>
          <p className="text-xs font-mono text-slate-400 mb-1.5">02</p>
          <h2 className="text-sm font-semibold text-slate-900 mb-1">Automatic Company Routing</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Groups files by sender corporate domain, forwarded client address, or your saved custom
            domain rules, with instant inline folder reassignment.
          </p>
        </div>

        <div>
          <p className="text-xs font-mono text-slate-400 mb-1.5">03</p>
          <h2 className="text-sm font-semibold text-slate-900 mb-1">Ready-to-File Folders</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Deduplicates colliding filenames automatically and exports a structured{' '}
            <span className="font-mono text-xs text-slate-700">.zip</span> archive or writes
            straight into a local folder on your computer.
          </p>
        </div>
      </div>
    </div>
  );
}
