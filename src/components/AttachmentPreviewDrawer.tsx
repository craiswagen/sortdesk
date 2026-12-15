import { useEffect, useMemo, useState } from 'react';
import { Download, FileText, X } from 'lucide-react';
import type { ExtractedAttachment } from '../types/organizer';
import { formatBytes, formatShortDate } from '../lib/folderExporter';
import { UNCATEGORIZED_FOLDER } from '../lib/companyDetector';

interface AttachmentPreviewDrawerProps {
  attachment: ExtractedAttachment | null;
  plannedPath: string;
  companyNames: string[];
  onClose: () => void;
  onDownload: (attachment: ExtractedAttachment) => void;
  onReassignCompany: (attachmentId: string, newCompany: string, saveAsRule: boolean) => void;
}

function parseCsvPreview(text: string): string[][] {
  return text
    .trim()
    .split(/\r?\n/)
    .slice(0, 60)
    .map((line) => {
      const cells: string[] = [];
      let current = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === ',' && !inQuotes) {
          cells.push(current.trim());
          current = '';
        } else {
          current += ch;
        }
      }
      cells.push(current.trim());
      return cells;
    });
}

export function AttachmentPreviewDrawer({
  attachment,
  plannedPath,
  companyNames,
  onClose,
  onDownload,
  onReassignCompany,
}: AttachmentPreviewDrawerProps) {
  const [companyDraft, setCompanyDraft] = useState('');
  const [saveRule, setSaveRule] = useState(true);

  useEffect(() => {
    if (attachment) {
      setCompanyDraft(attachment.company === UNCATEGORIZED_FOLDER ? '' : attachment.company);
      setSaveRule(true);
    }
  }, [attachment]);

  // Close drawer on Escape
  useEffect(() => {
    if (!attachment) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [attachment, onClose]);

  const blobUrl = useMemo(() => {
    if (!attachment) return null;
    const isPdf = attachment.category === 'pdf' || attachment.mimeType === 'application/pdf';
    const isImage = attachment.category === 'image';
    if (!isPdf && !isImage) return null;
    const blob = new Blob([new Uint8Array(attachment.content)], {
      type: attachment.mimeType || 'application/octet-stream',
    });
    return URL.createObjectURL(blob);
  }, [attachment]);

  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  const textContent = useMemo(() => {
    if (!attachment) return null;
    const ext = attachment.fileName.toLowerCase().split('.').pop() || '';
    const isTextLike =
      attachment.mimeType.startsWith('text/') ||
      attachment.mimeType === 'application/json' ||
      attachment.mimeType === 'application/xml' ||
      ['txt', 'md', 'csv', 'json', 'xml', 'log', 'tsv'].includes(ext);
    if (!isTextLike) return null;
    try {
      const sliced = attachment.content.slice(0, 120_000);
      return new TextDecoder('utf-8', { fatal: false }).decode(sliced);
    } catch {
      return null;
    }
  }, [attachment]);

  if (!attachment) return null;

  const isCsv =
    attachment.mimeType === 'text/csv' || attachment.fileName.toLowerCase().endsWith('.csv');
  const csvRows = isCsv && textContent ? parseCsvPreview(textContent) : null;

  const handleApplyCompany = () => {
    const trimmed = companyDraft.trim();
    if (!trimmed) return;
    onReassignCompany(attachment.id, trimmed, saveRule);
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/20">
      <div className="flex-1" onClick={onClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-label={`Preview ${attachment.fileName}`}
        className="w-full max-w-2xl bg-white border-l border-slate-200 h-full flex flex-col shadow-xl"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 truncate">
              {attachment.fileName}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums truncate">
              {plannedPath} · {formatBytes(attachment.size)} · {formatShortDate(attachment.emailDate)}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onDownload(attachment)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Company Reassignment & Email Provenance */}
        <div className="px-6 py-4 bg-slate-50/80 border-b border-slate-200 space-y-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs font-medium text-slate-700 whitespace-nowrap">
              Company folder
            </label>
            <input
              type="text"
              list="drawer-company-options"
              value={companyDraft}
              onChange={(e) => setCompanyDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleApplyCompany();
              }}
              placeholder="Enter company name..."
              className="flex-1 min-w-[180px] px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <datalist id="drawer-company-options">
              {companyNames
                .filter((n) => n !== UNCATEGORIZED_FOLDER)
                .map((name) => (
                  <option key={name} value={name} />
                ))}
            </datalist>
            <button
              type="button"
              disabled={!companyDraft.trim()}
              onClick={handleApplyCompany}
              className="px-3 py-1.5 text-xs font-medium text-slate-800 bg-white hover:bg-slate-100 disabled:opacity-40 border border-slate-300 rounded-md transition-colors whitespace-nowrap"
            >
              Update Folder
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <label className="inline-flex items-center gap-1.5 text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={saveRule}
                onChange={(e) => setSaveRule(e.target.checked)}
                className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span>Remember this sender/domain as a routing rule for future drops</span>
            </label>
          </div>

          <div className="pt-2 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
            <div className="truncate">
              <span className="text-slate-400">From: </span>
              <span className="text-slate-700 font-medium">
                {attachment.senderName
                  ? `${attachment.senderName} (${attachment.senderEmail})`
                  : attachment.senderEmail || 'Unknown'}
              </span>
            </div>
            <div className="truncate">
              <span className="text-slate-400">Matched by: </span>
              <span className="text-slate-700">{attachment.matchReason}</span>
            </div>
            <div className="truncate sm:col-span-2">
              <span className="text-slate-400">Email subject: </span>
              <span className="text-slate-700">{attachment.sourceEmailSubject}</span>
            </div>
          </div>
        </div>

        {/* Preview Canvas */}
        <div className="flex-1 overflow-auto p-6 bg-slate-100/60">
          {attachment.category === 'pdf' && blobUrl ? (
            <iframe
              src={blobUrl}
              title={attachment.fileName}
              className="w-full h-full min-h-[480px] bg-white border border-slate-200 rounded-lg"
            />
          ) : attachment.category === 'image' && blobUrl ? (
            <div className="bg-white border border-slate-200 rounded-lg p-6 flex items-center justify-center min-h-[320px]">
              <img
                src={blobUrl}
                alt={attachment.fileName}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-[60vh] object-contain"
              />
            </div>
          ) : csvRows && csvRows.length > 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg overflow-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 font-medium text-slate-600">
                  <tr>
                    {csvRows[0].map((cell, idx) => (
                      <th key={idx} className="px-3 py-2 whitespace-nowrap">
                        {cell}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums text-slate-800">
                  {csvRows.slice(1).map((row, rowIdx) => (
                    <tr key={rowIdx} className="hover:bg-slate-50">
                      {row.map((cell, cellIdx) => (
                        <td key={cellIdx} className="px-3 py-2 whitespace-nowrap">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : textContent !== null ? (
            <pre className="bg-white border border-slate-200 rounded-lg p-5 text-xs font-mono text-slate-800 whitespace-pre-wrap break-words leading-relaxed">
              {textContent}
            </pre>
          ) : (
            <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
              <FileText className="w-8 h-8 text-slate-400 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-900 mb-1">
                Inline preview unavailable for this format
              </p>
              <p className="text-xs text-slate-500 mb-5">
                {attachment.mimeType || 'Binary document'} · {formatBytes(attachment.size)} —
                included cleanly in your organized folder export.
              </p>
              <button
                type="button"
                onClick={() => onDownload(attachment)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-md"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Original File</span>
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
