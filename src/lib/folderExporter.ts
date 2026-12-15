import JSZip from 'jszip';
import type { ExtractedAttachment, FileCategory, OrganizerSettings } from '../types/organizer';
import { sanitizeCompanyName } from './companyDetector';
import { sanitizeFileName } from './emailParser';

const CATEGORY_FOLDER_LABELS: Record<FileCategory, string> = {
  pdf: 'PDFs',
  spreadsheet: 'Spreadsheets',
  document: 'Documents',
  image: 'Images',
  archive: 'Archives',
  other: 'Other',
};

export interface PlannedExportFile {
  attachment: ExtractedAttachment;
  folderSegments: string[];
  finalFileName: string;
  relativePath: string;
}

function splitFileName(fileName: string): { base: string; ext: string } {
  const lastDot = fileName.lastIndexOf('.');
  if (lastDot <= 0) {
    return { base: fileName, ext: '' };
  }
  return {
    base: fileName.slice(0, lastDot),
    ext: fileName.slice(lastDot),
  };
}

function formatDatePrefix(isoDate: string | null): string {
  if (!isoDate) return '';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatYearMonth(isoDate: string | null): string {
  if (!isoDate) return 'Undated';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return 'Undated';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${yyyy}-${mm}`;
}

/**
 * Computes deterministic folder paths and collision-free filenames for all active attachments.
 */
export function buildExportPlan(
  attachments: ExtractedAttachment[],
  settings: OrganizerSettings
): PlannedExportFile[] {
  const usedPaths = new Set<string>();
  const plan: PlannedExportFile[] = [];

  for (const att of attachments) {
    if (att.excluded) continue;
    if (settings.excludeInlineImages && att.isInlineSignature) continue;

    const companyFolder = sanitizeCompanyName(att.company);
    const folderSegments = [companyFolder];

    if (settings.folderStructure === 'company-month') {
      folderSegments.push(formatYearMonth(att.emailDate));
    } else if (settings.folderStructure === 'company-type') {
      folderSegments.push(CATEGORY_FOLDER_LABELS[att.category]);
    }

    let candidateName = sanitizeFileName(att.fileName);
    if (settings.prefixWithDate) {
      const prefix = formatDatePrefix(att.emailDate);
      if (prefix && !candidateName.startsWith(prefix)) {
        candidateName = `${prefix}_${candidateName}`;
      }
    }

    const { base, ext } = splitFileName(candidateName);
    let finalFileName = candidateName;
    let relativePath = `${folderSegments.join('/')}/${finalFileName}`;
    let dedupeIndex = 2;

    while (usedPaths.has(relativePath.toLowerCase())) {
      finalFileName = `${base} (${dedupeIndex})${ext}`;
      relativePath = `${folderSegments.join('/')}/${finalFileName}`;
      dedupeIndex += 1;
    }

    usedPaths.add(relativePath.toLowerCase());
    plan.push({
      attachment: att,
      folderSegments,
      finalFileName,
      relativePath,
    });
  }

  return plan;
}

export async function downloadOrganizedZip(
  plan: PlannedExportFile[],
  archiveLabel = 'Organized_Attachments'
): Promise<{ fileCount: number; folderCount: number }> {
  const zip = new JSZip();
  const uniqueFolders = new Set<string>();

  for (const item of plan) {
    uniqueFolders.add(item.folderSegments.join('/'));
    zip.file(item.relativePath, item.attachment.content);
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  const safeLabel = sanitizeFileName(archiveLabel, 'Organized_Attachments').replace(/\s+/g, '_');
  triggerBlobDownload(blob, `${safeLabel}_${dateStamp}.zip`);

  return {
    fileCount: plan.length,
    folderCount: uniqueFolders.size,
  };
}

export function downloadSingleAttachment(attachment: ExtractedAttachment): void {
  const bytes = new Uint8Array(attachment.content);
  const blob = new Blob([bytes], { type: attachment.mimeType || 'application/octet-stream' });
  triggerBlobDownload(blob, sanitizeFileName(attachment.fileName));
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

interface FileSystemWritableFileStreamLike {
  write: (data: BufferSource | Blob | string) => Promise<void>;
  close: () => Promise<void>;
}

interface FileSystemFileHandleLike {
  createWritable: () => Promise<FileSystemWritableFileStreamLike>;
}

interface FileSystemDirectoryHandleLike {
  name: string;
  getDirectoryHandle: (
    name: string,
    options?: { create?: boolean }
  ) => Promise<FileSystemDirectoryHandleLike>;
  getFileHandle: (
    name: string,
    options?: { create?: boolean }
  ) => Promise<FileSystemFileHandleLike>;
}

export function supportsLocalDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

/**
 * Writes the organized folder hierarchy directly to a user-selected folder on disk
 * using the File System Access API (Chrome / Edge desktop).
 */
export async function saveToLocalFolder(
  plan: PlannedExportFile[]
): Promise<{ rootName: string; fileCount: number; folderCount: number }> {
  const picker = (
    window as unknown as {
      showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandleLike>;
    }
  ).showDirectoryPicker;

  if (!picker) {
    throw new Error('Direct folder export is not supported in this browser. Use Download ZIP instead.');
  }

  const rootHandle = await picker({ mode: 'readwrite' });
  const uniqueFolders = new Set<string>();

  for (const item of plan) {
    let currentDir = rootHandle;
    for (const segment of item.folderSegments) {
      currentDir = await currentDir.getDirectoryHandle(segment, { create: true });
    }
    uniqueFolders.add(item.folderSegments.join('/'));

    const fileHandle = await currentDir.getFileHandle(item.finalFileName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(new Uint8Array(item.attachment.content));
    await writable.close();
  }

  return {
    rootName: rootHandle.name,
    fileCount: plan.length,
    folderCount: uniqueFolders.size,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function formatShortDate(isoDate: string | null): string {
  if (!isoDate) return '—';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}
