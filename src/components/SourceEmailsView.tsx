import { useState } from 'react';
import { Search, Trash2, X } from 'lucide-react';
import type { ParsedEmail } from '../types/organizer';
import { formatShortDate } from '../lib/folderExporter';
import { UNCATEGORIZED_FOLDER } from '../lib/companyDetector';

interface SourceEmailsViewProps {
  emails: ParsedEmail[];
  companyNames: string[];
  onReassignEmailCompany: (emailId: string, newCompany: string) => void;
  onRemoveEmail: (emailId: string) => void;
  onAddMoreEmails: () => void;
}

export function SourceEmailsView({
  emails,
  companyNames,
  onReassignEmailCompany,
  onRemoveEmail,
  onAddMoreEmails,
}: SourceEmailsViewProps) {
  const [query, setQuery] = useState('');

  const filtered = emails.filter((em) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return `${em.sourceFileName} ${em.subject} ${em.senderEmail} ${em.senderName} ${em.detectedCompany} ${em.matchReason}`
      .toLowerCase()
      .includes(q);
  });

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="px-6 py-4 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-slate-900">Source Emails</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Inspect every dropped <span className="font-mono">.msg</span> and{' '}
            <span className="font-mono">.eml</span> file and see how its company folder was
            detected.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter source emails..."
            className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear filter"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-auto bg-white">
        {emails.length === 0 ? (
          <div className="py-20 px-6 text-center">
            <p className="text-sm font-medium text-slate-900 mb-1">No emails imported yet</p>
            <p className="text-xs text-slate-500 mb-4">
              Drop Outlook .msg or .eml files anywhere on the window to begin extracting
              attachments.
            </p>
            <button
              type="button"
              onClick={onAddMoreEmails}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md"
            >
              Select Email Files
            </button>
          </div>
        ) : (
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
              <tr>
                <th className="py-2.5 pl-6 pr-3">Email Subject & File</th>
                <th className="py-2.5 px-3">Sender</th>
                <th className="py-2.5 px-3 w-48">Assigned Company</th>
                <th className="py-2.5 px-3">Detection Reason</th>
                <th className="py-2.5 px-3 w-24 text-right">Files</th>
                <th className="py-2.5 px-3 w-28 text-right">Date</th>
                <th className="py-2.5 pl-2 pr-6 w-16 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((em) => (
                <tr key={em.id} className="hover:bg-slate-50/90">
                  <td className="py-2.5 pl-6 pr-3 max-w-xs">
                    <div className="text-xs font-medium text-slate-900 truncate" title={em.subject}>
                      {em.subject}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 font-mono truncate">
                      {em.sourceFormat.toUpperCase()} · {em.sourceFileName}
                    </div>
                    {em.error && (
                      <div className="mt-1 text-xs text-red-700">Error: {em.error}</div>
                    )}
                  </td>

                  <td className="py-2.5 px-3 max-w-[220px]">
                    <div className="text-xs text-slate-800 truncate">
                      {em.senderName || em.senderEmail || '—'}
                    </div>
                    {em.senderEmail && (
                      <div className="mt-0.5 text-xs text-slate-500 truncate">{em.senderEmail}</div>
                    )}
                    {em.forwardedFromEmail && (
                      <div className="mt-0.5 text-[11px] text-slate-500 truncate">
                        Fwd: {em.forwardedFromEmail}
                      </div>
                    )}
                  </td>

                  <td className="py-2.5 px-3">
                    <select
                      value={em.detectedCompany}
                      onChange={(e) => onReassignEmailCompany(em.id, e.target.value)}
                      aria-label={`Company folder for ${em.subject}`}
                      className={`w-full bg-transparent hover:bg-slate-100 border border-transparent hover:border-slate-300 rounded px-1.5 py-1 text-xs font-medium focus:bg-white focus:border-blue-600 focus:outline-none ${
                        em.detectedCompany === UNCATEGORIZED_FOLDER
                          ? 'text-amber-700'
                          : 'text-slate-900'
                      }`}
                    >
                      {companyNames.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                      {!companyNames.includes(em.detectedCompany) && (
                        <option value={em.detectedCompany}>{em.detectedCompany}</option>
                      )}
                    </select>
                  </td>

                  <td className="py-2.5 px-3 text-xs text-slate-600 max-w-xs truncate" title={em.matchReason}>
                    {em.matchReason}
                  </td>

                  <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                    {em.attachmentCount}
                    {em.inlineCount > 0 && (
                      <span className="text-slate-400"> (+{em.inlineCount})</span>
                    )}
                  </td>

                  <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                    {formatShortDate(em.date)}
                  </td>

                  <td className="py-2.5 pl-2 pr-6 text-right">
                    <button
                      type="button"
                      onClick={() => onRemoveEmail(em.id)}
                      title="Remove email and its attachments"
                      aria-label={`Remove ${em.sourceFileName}`}
                      className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
