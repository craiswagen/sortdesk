import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { ChevronRight, Download, Plus, X } from 'lucide-react';
import type {
  ActiveView,
  CompanyFolderSummary,
  CompanyRule,
  ExtractedAttachment,
  OrganizerSettings,
  ParsedEmail,
  RuleMatchType,
} from './types/organizer';
import {
  detectCompany,
  extractDomain,
  getRegistrableDomain,
  sanitizeCompanyName,
  UNCATEGORIZED_FOLDER,
} from './lib/companyDetector';
import { collectDroppedFiles, parseEmailFiles } from './lib/emailParser';
import {
  buildExportPlan,
  downloadOrganizedZip,
  downloadSingleAttachment,
  saveToLocalFolder,
  supportsLocalDirectoryPicker,
} from './lib/folderExporter';
import { generateSampleEmailBatch } from './lib/sampleBatch';
import {
  loadOrganizerSettings,
  loadRoutingRules,
  saveOrganizerSettings,
  saveRoutingRules,
} from './lib/storage';
import { Sidebar } from './components/Sidebar';
import { DropZoneEmpty } from './components/DropZoneEmpty';
import { GlobalDropOverlay } from './components/GlobalDropOverlay';
import { AttachmentTable } from './components/AttachmentTable';
import { AttachmentPreviewDrawer } from './components/AttachmentPreviewDrawer';
import { SourceEmailsView } from './components/SourceEmailsView';
import { RoutingRulesView } from './components/RoutingRulesView';

interface NoticeState {
  tone: 'info' | 'success' | 'error';
  message: string;
}

export default function App() {
  const [emails, setEmails] = useState<ParsedEmail[]>([]);
  const [attachments, setAttachments] = useState<ExtractedAttachment[]>([]);
  const [rules, setRules] = useState<CompanyRule[]>(() => loadRoutingRules());
  const [settings, setSettings] = useState<OrganizerSettings>(() => loadOrganizerSettings());

  const [activeView, setActiveView] = useState<ActiveView>('folders');
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [previewAttachmentId, setPreviewAttachmentId] = useState<string | null>(null);

  const [isProcessing, setIsProcessing] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [globalDragActive, setGlobalDragActive] = useState(false);
  const [notice, setNotice] = useState<NoticeState | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);

  const showNotice = useCallback((tone: NoticeState['tone'], message: string) => {
    setNotice({ tone, message });
  }, []);

  // Auto-dismiss non-error notices after 5s
  useEffect(() => {
    if (!notice || notice.tone === 'error') return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Persist rules & settings to localStorage
  useEffect(() => {
    saveRoutingRules(rules);
  }, [rules]);

  useEffect(() => {
    saveOrganizerSettings(settings);
  }, [settings]);

  // Re-evaluate automatic company detection whenever rules or internalDomains change
  const reevaluateWithRules = useCallback(
    (nextRules: CompanyRule[], nextInternalDomains: string[]) => {
      const emailById = new Map<string, ParsedEmail>();
      const updatedEmails = emails.map((em) => {
        const detection = detectCompany(
          {
            senderEmail: em.senderEmail,
            senderName: em.senderName,
            replyToEmail: em.replyToEmail,
            organizationHeader: em.organizationHeader,
            forwardedFromEmail: em.forwardedFromEmail,
            forwardedFromName: em.forwardedFromName,
            subject: em.subject,
            bodyText: em.bodySnippet,
          },
          nextRules,
          nextInternalDomains
        );
        const updated: ParsedEmail = {
          ...em,
          detectedCompany: detection.company,
          matchReason: detection.matchReason,
          confidence: detection.confidence,
        };
        emailById.set(em.id, updated);
        return updated;
      });

      setEmails(updatedEmails);
      setAttachments((prev) =>
        prev.map((att) => {
          if (att.manuallyAssigned) return att;
          const parent = emailById.get(att.emailId);
          if (!parent) return att;
          return {
            ...att,
            company: parent.detectedCompany,
            matchReason: parent.matchReason,
            confidence: parent.confidence,
          };
        })
      );
    },
    [emails]
  );

  const ingestFiles = useCallback(
    async (incomingFiles: File[]) => {
      if (incomingFiles.length === 0) return;
      setIsProcessing(true);
      setProgressText(`Reading ${incomingFiles.length} file${incomingFiles.length === 1 ? '' : 's'}...`);

      try {
        const result = await parseEmailFiles(
          incomingFiles,
          rules,
          settings.internalDomains,
          (processed, total) => {
            setProgressText(`Processing email ${processed} of ${total}...`);
          }
        );

        if (result.emails.length > 0) {
          setEmails((prev) => [...result.emails, ...prev]);
        }
        if (result.attachments.length > 0) {
          setAttachments((prev) => [...result.attachments, ...prev]);
        }

        const realExtracted = result.attachments.filter(
          (a) => !(settings.excludeInlineImages && a.isInlineSignature)
        );
        const failedEmails = result.emails.filter((em) => Boolean(em.error));
        const foldersCreated = new Set(realExtracted.map((a) => a.company)).size;

        if (result.emails.length === 0 && result.skippedFiles.length > 0) {
          showNotice(
            'error',
            `No Outlook .msg or .eml files found (${result.skippedFiles.length} unsupported file${result.skippedFiles.length === 1 ? '' : 's'} skipped).`
          );
        } else if (failedEmails.length > 0 && realExtracted.length === 0) {
          showNotice(
            'error',
            `Could not read ${failedEmails.length} email file${failedEmails.length === 1 ? '' : 's'}: ${failedEmails[0].error}. See Source Emails for details.`
          );
        } else if (realExtracted.length === 0) {
          showNotice(
            'info',
            `Imported ${result.emails.length} email${result.emails.length === 1 ? '' : 's'}, but no file attachments were found inside.`
          );
        } else {
          const skipSuffix =
            result.skippedFiles.length > 0
              ? ` (${result.skippedFiles.length} non-email file${result.skippedFiles.length === 1 ? '' : 's'} skipped)`
              : '';
          const errorSuffix =
            failedEmails.length > 0
              ? ` · ${failedEmails.length} file${failedEmails.length === 1 ? '' : 's'} had parse errors`
              : '';
          showNotice(
            'success',
            `Extracted ${realExtracted.length} attachment${realExtracted.length === 1 ? '' : 's'} from ${result.emails.length} email${result.emails.length === 1 ? '' : 's'} into ${foldersCreated} company folder${foldersCreated === 1 ? '' : 's'}${skipSuffix}${errorSuffix}.`
          );
        }

        if (activeView === 'rules' && result.attachments.length > 0) {
          setActiveView('folders');
        }
      } catch (err) {
        showNotice(
          'error',
          err instanceof Error ? err.message : 'Unable to parse the selected email files.'
        );
      } finally {
        setIsProcessing(false);
        setProgressText('');
      }
    },
    [rules, settings.internalDomains, settings.excludeInlineImages, activeView, showNotice]
  );

  // Global drag-and-drop listeners when workspace already has emails loaded
  useEffect(() => {
    if (emails.length === 0) return;

    const handleDragEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setGlobalDragActive(true);
    };

    const handleDragOver = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
    };

    const handleDragLeave = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setGlobalDragActive(false);
      }
    };

    const handleDrop = async (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setGlobalDragActive(false);
      const dropped = await collectDroppedFiles(e.dataTransfer);
      if (dropped.length > 0) {
        void ingestFiles(dropped);
      }
    };

    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('drop', handleDrop);

    return () => {
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('drop', handleDrop);
    };
  }, [emails.length, ingestFiles]);

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (list.length > 0) {
      void ingestFiles(list);
    }
  };

  const handleLoadSampleBatch = () => {
    const sampleFiles = generateSampleEmailBatch();
    void ingestFiles(sampleFiles);
  };

  const handleUpdateSettings = (patch: Partial<OrganizerSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    if (patch.internalDomains) {
      reevaluateWithRules(rules, next.internalDomains);
    }
  };

  const handleAddRule = (matchType: RuleMatchType, pattern: string, companyName: string) => {
    const cleanCompany = sanitizeCompanyName(companyName);
    const normalizedPattern =
      matchType === 'domain'
        ? pattern.trim().toLowerCase().replace(/^@/, '')
        : pattern.trim().toLowerCase();

    const newRule: CompanyRule = {
      id: `rule_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      matchType,
      pattern: normalizedPattern,
      companyName: cleanCompany,
      createdAt: new Date().toISOString(),
    };

    const nextRules = [
      newRule,
      ...rules.filter(
        (r) => !(r.matchType === matchType && r.pattern.toLowerCase() === normalizedPattern)
      ),
    ];
    setRules(nextRules);
    reevaluateWithRules(nextRules, settings.internalDomains);
    showNotice('success', `Saved routing rule for "${normalizedPattern}" → ${cleanCompany}.`);
  };

  const handleDeleteRule = (ruleId: string) => {
    const nextRules = rules.filter((r) => r.id !== ruleId);
    setRules(nextRules);
    reevaluateWithRules(nextRules, settings.internalDomains);
  };

  const handleReassignAttachments = (
    attachmentIds: string[],
    rawCompanyName: string,
    saveAsRule: boolean
  ) => {
    const cleanCompany = sanitizeCompanyName(rawCompanyName);
    const idSet = new Set(attachmentIds);
    const affected = attachments.filter((a) => idSet.has(a.id));

    setAttachments((prev) =>
      prev.map((att) =>
        idSet.has(att.id)
          ? {
              ...att,
              company: cleanCompany,
              manuallyAssigned: true,
              matchReason: saveAsRule
                ? `Manual assignment + saved rule`
                : `Manually moved to ${cleanCompany}`,
              confidence: 'rule',
            }
          : att
      )
    );

    if (saveAsRule && affected.length > 0) {
      const sample = affected[0];
      const emailAddr = sample.senderEmail.trim().toLowerCase();
      const domain = getRegistrableDomain(extractDomain(emailAddr));
      const freeDomains = new Set([
        'gmail.com',
        'outlook.com',
        'hotmail.com',
        'live.com',
        'yahoo.com',
        'icloud.com',
        'proton.me',
        'protonmail.com',
      ]);

      if (emailAddr && (!domain || freeDomains.has(domain))) {
        handleAddRule('sender', emailAddr, cleanCompany);
        return;
      }
      if (domain) {
        handleAddRule('domain', domain, cleanCompany);
        return;
      }
    }

    showNotice(
      'success',
      `Moved ${attachmentIds.length} file${attachmentIds.length === 1 ? '' : 's'} to ${cleanCompany}.`
    );
  };

  const handleReassignEmailCompany = (emailId: string, rawCompanyName: string) => {
    const cleanCompany = sanitizeCompanyName(rawCompanyName);
    setEmails((prev) =>
      prev.map((em) =>
        em.id === emailId
          ? {
              ...em,
              detectedCompany: cleanCompany,
              matchReason: `Assigned manually`,
              confidence: 'rule',
            }
          : em
      )
    );
    setAttachments((prev) =>
      prev.map((att) =>
        att.emailId === emailId
          ? {
              ...att,
              company: cleanCompany,
              manuallyAssigned: true,
              matchReason: `Assigned via source email`,
              confidence: 'rule',
            }
          : att
      )
    );
  };

  const handleRenameFolder = (oldName: string, newNameRaw: string) => {
    const cleanNew = sanitizeCompanyName(newNameRaw);
    if (!cleanNew || cleanNew === oldName) return;

    setAttachments((prev) =>
      prev.map((att) =>
        att.company === oldName
          ? { ...att, company: cleanNew, manuallyAssigned: true }
          : att
      )
    );
    setEmails((prev) =>
      prev.map((em) =>
        em.detectedCompany === oldName ? { ...em, detectedCompany: cleanNew } : em
      )
    );
    if (selectedFolder === oldName) {
      setSelectedFolder(cleanNew);
    }
    showNotice('success', `Folder "${oldName}" updated to "${cleanNew}".`);
  };

  const handleToggleExcluded = (attachmentIds: string[], excluded: boolean) => {
    const idSet = new Set(attachmentIds);
    setAttachments((prev) =>
      prev.map((att) => (idSet.has(att.id) ? { ...att, excluded } : att))
    );
  };

  const handleRemoveEmail = (emailId: string) => {
    setEmails((prev) => prev.filter((em) => em.id !== emailId));
    setAttachments((prev) => prev.filter((att) => att.emailId !== emailId));
    if (previewAttachmentId) {
      const target = attachments.find((a) => a.id === previewAttachmentId);
      if (target?.emailId === emailId) {
        setPreviewAttachmentId(null);
      }
    }
  };

  const handleClearWorkspace = () => {
    setEmails([]);
    setAttachments([]);
    setSelectedFolder(null);
    setPreviewAttachmentId(null);
    setActiveView('folders');
    showNotice('info', 'Workspace cleared. Saved routing rules remain intact.');
  };

  // Export plan for all active (non-excluded, non-hidden-inline) attachments
  const fullExportPlan = useMemo(
    () => buildExportPlan(attachments, settings),
    [attachments, settings]
  );

  const exportPlanMap = useMemo(() => {
    const map = new Map<string, (typeof fullExportPlan)[number]>();
    for (const item of fullExportPlan) {
      map.set(item.attachment.id, item);
    }
    return map;
  }, [fullExportPlan]);

  // Compute Company Folder sidebar list
  const companyFolders = useMemo<CompanyFolderSummary[]>(() => {
    const map = new Map<
      string,
      { fileCount: number; totalSize: number; emailIds: Set<string> }
    >();

    for (const att of attachments) {
      if (settings.excludeInlineImages && att.isInlineSignature) continue;
      if (att.excluded) continue;
      const existing = map.get(att.company) || {
        fileCount: 0,
        totalSize: 0,
        emailIds: new Set<string>(),
      };
      existing.fileCount += 1;
      existing.totalSize += att.size;
      existing.emailIds.add(att.emailId);
      map.set(att.company, existing);
    }

    return Array.from(map.entries())
      .map(([name, info]) => ({
        name,
        fileCount: info.fileCount,
        totalSize: info.totalSize,
        emailCount: info.emailIds.size,
        isUncategorized: name === UNCATEGORIZED_FOLDER,
      }))
      .sort((a, b) => {
        if (a.isUncategorized) return 1;
        if (b.isUncategorized) return -1;
        return a.name.localeCompare(b.name);
      });
  }, [attachments, settings.excludeInlineImages]);

  const companyNames = useMemo(() => {
    const names = new Set<string>(companyFolders.map((f) => f.name));
    for (const r of rules) names.add(r.companyName);
    names.add(UNCATEGORIZED_FOLDER);
    return Array.from(names).sort((a, b) => {
      if (a === UNCATEGORIZED_FOLDER) return 1;
      if (b === UNCATEGORIZED_FOLDER) return -1;
      return a.localeCompare(b);
    });
  }, [companyFolders, rules]);

  const inlineHiddenCount = useMemo(
    () => attachments.filter((a) => a.isInlineSignature).length,
    [attachments]
  );

  // If selectedFolder becomes empty after moves, return cleanly to All Folders
  useEffect(() => {
    if (
      selectedFolder !== null &&
      !attachments.some(
        (a) =>
          a.company === selectedFolder &&
          !(settings.excludeInlineImages && a.isInlineSignature)
      )
    ) {
      setSelectedFolder(null);
    }
  }, [selectedFolder, attachments, settings.excludeInlineImages]);

  const previewAttachment = useMemo(
    () => attachments.find((a) => a.id === previewAttachmentId) || null,
    [attachments, previewAttachmentId]
  );

  // Export handlers
  const handleDownloadAllZip = async () => {
    const plan =
      activeView === 'folders' && selectedFolder !== null
        ? fullExportPlan.filter((item) => item.attachment.company === selectedFolder)
        : fullExportPlan;

    if (plan.length === 0) {
      showNotice('info', 'No active attachments to export.');
      return;
    }

    setIsExporting(true);
    try {
      const label =
        activeView === 'folders' && selectedFolder !== null
          ? selectedFolder
          : 'Company_Attachments';
      const summary = await downloadOrganizedZip(plan, label);
      showNotice(
        'success',
        `Downloaded ZIP with ${summary.fileCount} file${summary.fileCount === 1 ? '' : 's'} organized across ${summary.folderCount} folder${summary.folderCount === 1 ? '' : 's'}.`
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'Failed to build ZIP archive.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportSingleFolder = async (companyName: string) => {
    const plan = fullExportPlan.filter((item) => item.attachment.company === companyName);
    if (plan.length === 0) return;
    setIsExporting(true);
    try {
      const summary = await downloadOrganizedZip(plan, companyName);
      showNotice(
        'success',
        `Downloaded ${companyName} ZIP (${summary.fileCount} file${summary.fileCount === 1 ? '' : 's'}).`
      );
    } catch {
      showNotice('error', `Failed to export ${companyName}.`);
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportSelected = async (attachmentIds: string[]) => {
    const idSet = new Set(attachmentIds);
    const plan = fullExportPlan.filter((item) => idSet.has(item.attachment.id));
    if (plan.length === 0) {
      showNotice('info', 'None of the selected files are active for export.');
      return;
    }
    setIsExporting(true);
    try {
      const summary = await downloadOrganizedZip(plan, 'Selected_Attachments');
      showNotice(
        'success',
        `Downloaded ZIP with ${summary.fileCount} selected file${summary.fileCount === 1 ? '' : 's'}.`
      );
    } catch {
      showNotice('error', 'Failed to export selected files.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSaveToLocalFolder = async () => {
    const plan =
      activeView === 'folders' && selectedFolder !== null
        ? fullExportPlan.filter((item) => item.attachment.company === selectedFolder)
        : fullExportPlan;

    if (plan.length === 0) return;
    setIsExporting(true);
    try {
      const summary = await saveToLocalFolder(plan);
      showNotice(
        'success',
        `Saved ${summary.fileCount} files into ${summary.folderCount} folders inside "${summary.rootName}".`
      );
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      showNotice(
        'error',
        'Direct disk access is restricted in this browser window — use Download Organized ZIP instead.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  const primaryExportCount =
    activeView === 'folders' && selectedFolder !== null
      ? fullExportPlan.filter((i) => i.attachment.company === selectedFolder).length
      : fullExportPlan.length;

  const canPickLocalFolder = supportsLocalDirectoryPicker();

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-slate-50 text-slate-900">
      {/* Hidden File & Directory Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".msg,.eml,.zip"
        onChange={handleFileInputChange}
        className="hidden"
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        webkitdirectory=""
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* Left Sidebar Rail */}
      <Sidebar
        activeView={activeView}
        selectedFolder={selectedFolder}
        folders={companyFolders}
        totalActiveAttachments={fullExportPlan.length}
        totalEmails={emails.length}
        rulesCount={rules.length}
        onSelectAllFolders={() => {
          setActiveView('folders');
          setSelectedFolder(null);
        }}
        onSelectFolder={(company) => {
          setActiveView('folders');
          setSelectedFolder(company);
        }}
        onSelectView={(view) => setActiveView(view)}
        onRenameFolder={handleRenameFolder}
        onExportSingleFolder={(company) => void handleExportSingleFolder(company)}
        onClearWorkspace={handleClearWorkspace}
      />

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col h-full">
        {/* Top Bar: Breadcrumb left, primary actions right */}
        <header className="h-14 px-6 bg-white border-b border-slate-200 flex items-center justify-between gap-6 shrink-0">
          <div className="flex items-center gap-1.5 text-sm min-w-0">
            <button
              type="button"
              onClick={() => {
                setActiveView('folders');
                setSelectedFolder(null);
              }}
              className="text-slate-500 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Workspace
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            {activeView === 'folders' ? (
              selectedFolder ? (
                <>
                  <button
                    type="button"
                    onClick={() => setSelectedFolder(null)}
                    className="text-slate-500 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
                  >
                    Company Folders
                  </button>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="font-medium text-slate-900 truncate">{selectedFolder}</span>
                </>
              ) : (
                <span className="font-medium text-slate-900 whitespace-nowrap">
                  Company Folders
                </span>
              )
            ) : activeView === 'emails' ? (
              <span className="font-medium text-slate-900 whitespace-nowrap">Source Emails</span>
            ) : (
              <span className="font-medium text-slate-900 whitespace-nowrap">Routing Rules</span>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Add Emails</span>
            </button>

            <button
              type="button"
              disabled={primaryExportCount === 0 || isExporting}
              onClick={() => void handleDownloadAllZip()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-500 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isExporting
                  ? 'Building ZIP...'
                  : selectedFolder && activeView === 'folders'
                    ? `Download Folder ZIP (${primaryExportCount})`
                    : `Download Organized ZIP${primaryExportCount > 0 ? ` (${primaryExportCount})` : ''}`}
              </span>
            </button>
          </div>
        </header>

        {/* Inline Status Notice Banner (appears only on real user events) */}
        {notice && (
          <div
            role="status"
            className={`px-6 py-2.5 border-b text-xs flex items-center justify-between gap-4 shrink-0 ${
              notice.tone === 'error'
                ? 'bg-red-50 border-red-200 text-red-800'
                : notice.tone === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-slate-100 border-slate-200 text-slate-800'
            }`}
          >
            <span>{notice.message}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss notification"
              className="p-0.5 opacity-70 hover:opacity-100 rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Active View Viewport */}
        <main className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {activeView === 'rules' ? (
            <RoutingRulesView
              rules={rules}
              settings={settings}
              onAddRule={handleAddRule}
              onDeleteRule={handleDeleteRule}
              onUpdateSettings={handleUpdateSettings}
            />
          ) : activeView === 'emails' ? (
            <SourceEmailsView
              emails={emails}
              companyNames={companyNames}
              onReassignEmailCompany={handleReassignEmailCompany}
              onRemoveEmail={handleRemoveEmail}
              onAddMoreEmails={() => fileInputRef.current?.click()}
            />
          ) : emails.length === 0 ? (
            <div className="flex-1 overflow-auto flex">
              <DropZoneEmpty
                isProcessing={isProcessing}
                progressText={progressText}
                onFilesSelected={(files) => void ingestFiles(files)}
                onTriggerFilePicker={() => fileInputRef.current?.click()}
                onTriggerFolderPicker={() => folderInputRef.current?.click()}
                onLoadSampleBatch={handleLoadSampleBatch}
              />
            </div>
          ) : (
            <AttachmentTable
              attachments={attachments}
              exportPlanMap={exportPlanMap}
              companyNames={companyNames}
              selectedFolder={selectedFolder}
              settings={settings}
              inlineHiddenCount={inlineHiddenCount}
              onUpdateSettings={handleUpdateSettings}
              onReassignCompany={handleReassignAttachments}
              onToggleExcluded={handleToggleExcluded}
              onPreviewAttachment={(att) => setPreviewAttachmentId(att.id)}
              onDownloadSingle={downloadSingleAttachment}
              onExportSelected={(ids) => void handleExportSelected(ids)}
              onSaveToLocalFolder={() => void handleSaveToLocalFolder()}
              showLocalFolderAction={canPickLocalFolder}
            />
          )}
        </main>
      </div>

      {/* Global Window Drag-and-Drop Overlay */}
      <GlobalDropOverlay visible={globalDragActive} />

      {/* Attachment Preview Slide-Over Drawer */}
      <AttachmentPreviewDrawer
        attachment={previewAttachment}
        plannedPath={
          previewAttachment
            ? exportPlanMap.get(previewAttachment.id)?.relativePath ||
              `${previewAttachment.company}/${previewAttachment.fileName}`
            : ''
        }
        companyNames={companyNames}
        onClose={() => setPreviewAttachmentId(null)}
        onDownload={downloadSingleAttachment}
        onReassignCompany={(attId, newCompany, saveAsRule) =>
          handleReassignAttachments([attId], newCompany, saveAsRule)
        }
      />
    </div>
  );
}
