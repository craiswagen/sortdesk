import { useState, type FormEvent } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type {
  CompanyRule,
  FolderStructure,
  OrganizerSettings,
  RuleMatchType,
} from '../types/organizer';

interface RoutingRulesViewProps {
  rules: CompanyRule[];
  settings: OrganizerSettings;
  onAddRule: (matchType: RuleMatchType, pattern: string, companyName: string) => void;
  onDeleteRule: (ruleId: string) => void;
  onUpdateSettings: (patch: Partial<OrganizerSettings>) => void;
}

const MATCH_TYPE_LABELS: Record<RuleMatchType, string> = {
  domain: 'Domain',
  sender: 'Sender Email',
  keyword: 'Keyword',
};

export function RoutingRulesView({
  rules,
  settings,
  onAddRule,
  onDeleteRule,
  onUpdateSettings,
}: RoutingRulesViewProps) {
  const [matchType, setMatchType] = useState<RuleMatchType>('domain');
  const [pattern, setPattern] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [internalDomainDraft, setInternalDomainDraft] = useState('');

  const handleRuleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const p = pattern.trim();
    const c = companyName.trim();
    if (!p || !c) return;
    onAddRule(matchType, p, c);
    setPattern('');
    setCompanyName('');
  };

  const handleAddInternalDomain = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = internalDomainDraft.trim().toLowerCase().replace(/^@/, '');
    if (!cleaned) return;
    if (!settings.internalDomains.includes(cleaned)) {
      onUpdateSettings({ internalDomains: [...settings.internalDomains, cleaned] });
    }
    setInternalDomainDraft('');
  };

  const handleRemoveInternalDomain = (domain: string) => {
    onUpdateSettings({
      internalDomains: settings.internalDomains.filter((d) => d !== domain),
    });
  };

  return (
    <div className="flex-1 overflow-auto bg-slate-50/50">
      <div className="max-w-4xl mx-auto px-8 py-8 space-y-10">
        {/* Header */}
        <div className="pb-5 border-b border-slate-200">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Routing Rules & Folder Settings
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Customize how incoming Outlook emails map to company folders. Rules are saved locally in
            this browser and immediately re-sort your current workspace.
          </p>
        </div>

        {/* Section 1: Custom Company Routing Rules */}
        <section>
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Custom Company Rules</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Override automatic domain detection for specific vendors, parent companies, or
              contractors using personal email addresses.
            </p>
          </div>

          <form
            onSubmit={handleRuleSubmit}
            className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-end gap-3 mb-4"
          >
            <label className="flex flex-col gap-1 text-xs font-medium text-slate-700 w-36">
              <span>Match by</span>
              <select
                value={matchType}
                onChange={(e) => setMatchType(e.target.value as RuleMatchType)}
                className="px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="domain">Email Domain</option>
                <option value="sender">Exact Sender</option>
                <option value="keyword">Subject / Name Keyword</option>
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-slate-700 flex-1 min-w-[180px]">
              <span>
                {matchType === 'domain'
                  ? 'Domain (e.g. meridianfreight.com)'
                  : matchType === 'sender'
                    ? 'Sender address (e.g. mwebb@gmail.com)'
                    : 'Keyword (e.g. Project Orion)'}
              </span>
              <input
                type="text"
                value={pattern}
                onChange={(e) => setPattern(e.target.value)}
                placeholder={
                  matchType === 'domain'
                    ? 'acme-logistics.com'
                    : matchType === 'sender'
                      ? 'contractor@gmail.com'
                      : 'Acme Corp'
                }
                className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-slate-700 flex-1 min-w-[180px]">
              <span>Destination company folder</span>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Acme Logistics"
                className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </label>

            <button
              type="submit"
              disabled={!pattern.trim() || !companyName.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-40 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Rule</span>
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            {rules.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-slate-500">
                No custom rules configured yet. Add a rule above or check &ldquo;Remember as
                routing rule&rdquo; whenever you reassign an attachment.
              </div>
            ) : (
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                  <tr>
                    <th className="py-2.5 px-4 w-32">Type</th>
                    <th className="py-2.5 px-4">Pattern</th>
                    <th className="py-2.5 px-4">Company Folder</th>
                    <th className="py-2.5 px-4 w-20 text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rules.map((rule) => (
                    <tr key={rule.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 text-slate-600">
                        {MATCH_TYPE_LABELS[rule.matchType]}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-900">{rule.pattern}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        {rule.companyName}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteRule(rule.id)}
                          aria-label={`Delete rule for ${rule.pattern}`}
                          className="p-1 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded"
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
        </section>

        {/* Section 2: Internal Company Domains (Forwarded Email Handling) */}
        <section className="pt-8 border-t border-slate-200">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Your Own Company Domains (Skip on Forwards)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              When colleagues forward client emails internally, Sortdesk skips domains listed here
              and reads the original external sender inside the forwarded message instead.
            </p>
          </div>

          <form onSubmit={handleAddInternalDomain} className="flex items-center gap-2 mb-3 max-w-md">
            <input
              type="text"
              value={internalDomainDraft}
              onChange={(e) => setInternalDomainDraft(e.target.value)}
              placeholder="e.g. yourcompany.com"
              className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              disabled={!internalDomainDraft.trim()}
              className="px-3.5 py-2 text-xs font-medium text-slate-800 bg-white hover:bg-slate-50 disabled:opacity-40 border border-slate-300 rounded-md whitespace-nowrap"
            >
              Add Domain
            </button>
          </form>

          {settings.internalDomains.length > 0 ? (
            <ul className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-lg max-w-md">
              {settings.internalDomains.map((domain) => (
                <li
                  key={domain}
                  className="px-3.5 py-2 flex items-center justify-between text-xs font-mono text-slate-800"
                >
                  <span>@{domain}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveInternalDomain(domain)}
                    aria-label={`Remove internal domain ${domain}`}
                    className="p-1 text-slate-400 hover:text-red-700 rounded"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500">
              No internal domains configured. Forwarded subjects starting with FW: or Fwd: are still
              inspected automatically.
            </p>
          )}
        </section>

        {/* Section 3: Folder Structure & Attachment Hygiene */}
        <section className="pt-8 border-t border-slate-200">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Folder Structure & Extraction Options
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Control how exported ZIP archives and local directories organize extracted files.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
            <div className="p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-slate-900">Export Folder Hierarchy</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Choose flat company folders or add automatic month or file-type subfolders.
                </p>
              </div>
              <select
                value={settings.folderStructure}
                onChange={(e) =>
                  onUpdateSettings({ folderStructure: e.target.value as FolderStructure })
                }
                aria-label="Export folder hierarchy"
                className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="company">Company / Filename.pdf</option>
                <option value="company-month">Company / 2026-03 / Filename.pdf</option>
                <option value="company-type">Company / PDFs / Filename.pdf</option>
              </select>
            </div>

            <label className="p-4 flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <p className="text-xs font-medium text-slate-900">
                  Exclude Outlook inline signature logos
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Automatically skips small embedded signature images such as image001.png and
                  social icons.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.excludeInlineImages}
                onChange={(e) => onUpdateSettings({ excludeInlineImages: e.target.checked })}
                className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600 shrink-0"
              />
            </label>

            <label className="p-4 flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <p className="text-xs font-medium text-slate-900">
                  Prefix extracted filenames with email date
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Prepends <span className="font-mono">YYYY-MM-DD_</span> to filenames for
                  chronological sorting inside company folders.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.prefixWithDate}
                onChange={(e) => onUpdateSettings({ prefixWithDate: e.target.checked })}
                className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600 shrink-0"
              />
            </label>
          </div>
        </section>
      </div>
    </div>
  );
}
