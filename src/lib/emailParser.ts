import MsgReaderImport, { type FieldsData } from '@kenjiuno/msgreader';
import PostalMime from 'postal-mime';
import JSZip from 'jszip';
import type {
  CompanyRule,
  ExtractedAttachment,
  FileCategory,
  ParsedEmail,
} from '../types/organizer';
import { detectCompany, extractForwardedSender } from './companyDetector';

// Vite dev pre-bundling of CommonJS modules with __esModule=true can wrap the class under `.default`
type MsgReaderConstructor = typeof MsgReaderImport;
const MsgReader: MsgReaderConstructor = (
  typeof MsgReaderImport === 'function'
    ? MsgReaderImport
    : (MsgReaderImport as unknown as { default: MsgReaderConstructor }).default
) as MsgReaderConstructor;

// OLE2 Compound File Binary Format signature used by Microsoft Outlook .msg files
const OLE2_MAGIC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

function isOle2MsgBuffer(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 8) return false;
  const header = new Uint8Array(buffer, 0, 8);
  for (let i = 0; i < OLE2_MAGIC.length; i += 1) {
    if (header[i] !== OLE2_MAGIC[i]) return false;
  }
  return true;
}

let idCounter = 0;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${Date.now()}_${idCounter}_${Math.random().toString(36).slice(2, 6)}`;
}

const MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf',
  csv: 'text/csv',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  xlsm: 'application/vnd.ms-excel.sheet.macroEnabled.12',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  ppt: 'application/vnd.ms-powerpoint',
  txt: 'text/plain',
  md: 'text/markdown',
  json: 'application/json',
  xml: 'application/xml',
  html: 'text/html',
  htm: 'text/html',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  bmp: 'image/bmp',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  zip: 'application/zip',
  rar: 'application/vnd.rar',
  '7z': 'application/x-7z-compressed',
  gz: 'application/gzip',
  msg: 'application/vnd.ms-outlook',
  eml: 'message/rfc822',
};

export function getFileExtension(fileName: string): string {
  const parts = fileName.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

export function inferMimeType(fileName: string, providedMime?: string): string {
  if (providedMime && providedMime !== 'application/octet-stream') {
    return providedMime.split(';')[0].trim().toLowerCase();
  }
  const ext = getFileExtension(fileName);
  return MIME_BY_EXT[ext] || providedMime || 'application/octet-stream';
}

export function categorizeFile(fileName: string, mimeType: string): FileCategory {
  const ext = getFileExtension(fileName);
  const mime = mimeType.toLowerCase();

  if (ext === 'pdf' || mime === 'application/pdf') return 'pdf';
  if (['xlsx', 'xls', 'xlsm', 'csv', 'ods', 'tsv'].includes(ext) || mime.includes('spreadsheet') || mime.includes('excel') || mime === 'text/csv') {
    return 'spreadsheet';
  }
  if (['doc', 'docx', 'rtf', 'txt', 'md', 'odt', 'ppt', 'pptx'].includes(ext) || mime.includes('wordprocessing') || mime.includes('msword') || mime.startsWith('text/')) {
    return 'document';
  }
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'tif', 'tiff', 'heic'].includes(ext) || mime.startsWith('image/')) {
    return 'image';
  }
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext) || mime.includes('zip') || mime.includes('compressed')) {
    return 'archive';
  }
  return 'other';
}

export function sanitizeFileName(name: string, fallback = 'attachment'): string {
  const base = (name || fallback)
    .split(/[\\/]/)
    .pop()
    ?.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
    .trim();
  return base && base.length > 0 ? base : fallback;
}

function isLikelyInlineSignatureImage(params: {
  fileName: string;
  mimeType: string;
  size: number;
  hasContentId: boolean;
  isHiddenOrInline: boolean;
}): boolean {
  const category = categorizeFile(params.fileName, params.mimeType);
  if (category !== 'image') return false;

  const lower = params.fileName.toLowerCase();
  // Classic Outlook inline signature images: image001.png, image002.jpg, outlook-logo.png, etc.
  const outlookInlinePattern = /^image\d{1,4}\.(png|jpe?g|gif|bmp)$/i;
  if (params.isHiddenOrInline && (params.hasContentId || params.size < 65_000)) {
    return true;
  }
  if (outlookInlinePattern.test(lower) && (params.hasContentId || params.size < 45_000)) {
    return true;
  }
  if (params.hasContentId && params.size < 35_000) {
    return true;
  }
  return false;
}

function parseHeaderField(rawHeaders: string | undefined, headerName: string): string {
  if (!rawHeaders) return '';
  // Unfold RFC 5322 folded headers (CRLF + whitespace)
  const unfolded = rawHeaders.replace(/\r?\n[ \t]+/g, ' ');
  const regex = new RegExp(`^${headerName}\\s*:\\s*(.+)$`, 'im');
  const match = unfolded.match(regex);
  return match ? match[1].trim() : '';
}

function extractAddressFromHeader(headerValue: string): { email: string; name: string } {
  if (!headerValue) return { email: '', name: '' };
  const angleMatch = headerValue.match(/^(.*?)<([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})>/);
  if (angleMatch) {
    return {
      name: angleMatch[1].replace(/["']/g, '').trim(),
      email: angleMatch[2].trim().toLowerCase(),
    };
  }
  const bareMatch = headerValue.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
  if (bareMatch) {
    return {
      name: '',
      email: bareMatch[1].trim().toLowerCase(),
    };
  }
  return { email: '', name: headerValue.trim() };
}

function normalizeIsoDate(dateInput?: string | Date | null): string | null {
  if (!dateInput) return null;
  const parsed = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function resolveMsgSender(data: FieldsData): {
  senderEmail: string;
  senderName: string;
  replyToEmail: string;
  organizationHeader: string;
} {
  const fromHeader = extractAddressFromHeader(parseHeaderField(data.headers, 'From'));
  const replyToHeader = extractAddressFromHeader(parseHeaderField(data.headers, 'Reply-To'));
  const returnPathHeader = extractAddressFromHeader(parseHeaderField(data.headers, 'Return-Path'));
  const orgHeader =
    parseHeaderField(data.headers, 'Organization') ||
    parseHeaderField(data.headers, 'X-Organization') ||
    data.companyName ||
    '';

  const candidates = [
    data.senderSmtpAddress,
    data.sentRepresentingSmtpAddress,
    data.senderEmail && data.senderEmail.includes('@') ? data.senderEmail : '',
    fromHeader.email,
    data.creatorSMTPAddress,
    returnPathHeader.email,
  ];

  const senderEmail = (candidates.find((c) => typeof c === 'string' && c.includes('@')) || '').trim().toLowerCase();
  const senderName = (data.senderName || fromHeader.name || '').trim();

  return {
    senderEmail,
    senderName,
    replyToEmail: replyToHeader.email,
    organizationHeader: orgHeader.trim(),
  };
}

export interface BatchParseResult {
  emails: ParsedEmail[];
  attachments: ExtractedAttachment[];
  skippedFiles: string[];
}

function parseMsgBuffer(
  buffer: ArrayBuffer,
  sourceFileName: string,
  rules: CompanyRule[],
  internalDomains: string[]
): { emails: ParsedEmail[]; attachments: ExtractedAttachment[] } {
  const emailId = nextId('email');
  try {
    const reader = new MsgReader(buffer);
    const data = reader.getFileData();

    if (data.error) {
      throw new Error(data.error);
    }

    const { senderEmail, senderName, replyToEmail, organizationHeader } = resolveMsgSender(data);
    const subject = (data.subject || sourceFileName.replace(/\.msg$/i, '')).trim();
    const bodyText = data.body || '';
    const forwarded = extractForwardedSender(bodyText);
    const rawDate =
      data.messageDeliveryTime ||
      data.clientSubmitTime ||
      data.creationTime ||
      parseHeaderField(data.headers, 'Date') ||
      null;
    const emailDate = normalizeIsoDate(rawDate);

    const rawAttachments = data.attachments || [];
    const attachmentNames = rawAttachments
      .map((a) => a.fileName || a.fileNameShort || a.name || '')
      .filter(Boolean);

    const detection = detectCompany(
      {
        senderEmail,
        senderName,
        replyToEmail,
        organizationHeader,
        forwardedFromEmail: forwarded?.email,
        forwardedFromName: forwarded?.name,
        subject,
        bodyText,
        attachmentNames,
      },
      rules,
      internalDomains
    );

    const extractedAttachments: ExtractedAttachment[] = [];
    const extraEmails: ParsedEmail[] = [];

    for (const attMeta of rawAttachments) {
      try {
        if (attMeta.innerMsgContent !== true && typeof attMeta.dataId !== 'number') {
          continue;
        }
        const fetched = reader.getAttachment(attMeta);
        const rawBytes = fetched?.content;
        if (!rawBytes || rawBytes.byteLength === 0) continue;

        const fileName = sanitizeFileName(
          attMeta.fileName || fetched.fileName || attMeta.fileNameShort || attMeta.name || 'attachment',
          'attachment'
        );

        // If Outlook attached a nested .msg email, recursively parse it so its attachments are extracted too
        if (attMeta.innerMsgContent || fileName.toLowerCase().endsWith('.msg')) {
          const nestedCopy = rawBytes.slice().buffer;
          if (isOle2MsgBuffer(nestedCopy)) {
            const nested = parseMsgBuffer(
              nestedCopy,
              `${sourceFileName} / ${fileName}`,
              rules,
              internalDomains
            );
            if (nested.attachments.length > 0) {
              extraEmails.push(...nested.emails);
              extractedAttachments.push(...nested.attachments);
              continue;
            }
          }
        }

        const mimeType = inferMimeType(fileName, attMeta.attachMimeTag);
        const isInline = isLikelyInlineSignatureImage({
          fileName,
          mimeType,
          size: rawBytes.byteLength,
          hasContentId: Boolean(attMeta.pidContentId),
          isHiddenOrInline: Boolean(attMeta.attachmentHidden || attMeta.pidContentId),
        });

        extractedAttachments.push({
          id: nextId('att'),
          emailId,
          fileName,
          mimeType,
          category: categorizeFile(fileName, mimeType),
          size: rawBytes.byteLength,
          content: rawBytes,
          isInlineSignature: isInline,
          excluded: false,
          company: detection.company,
          matchReason: detection.matchReason,
          confidence: detection.confidence,
          manuallyAssigned: false,
          sourceEmailSubject: subject,
          sourceEmailFile: sourceFileName,
          senderName,
          senderEmail,
          emailDate,
        });
      } catch {
        // Skip corrupt individual attachment stream without failing whole email
      }
    }

    const ownAttachments = extractedAttachments.filter((a) => a.emailId === emailId);
    const inlineCount = ownAttachments.filter((a) => a.isInlineSignature).length;

    const parsedEmail: ParsedEmail = {
      id: emailId,
      sourceFileName,
      sourceFormat: 'msg',
      subject,
      senderName,
      senderEmail,
      replyToEmail,
      organizationHeader,
      forwardedFromEmail: forwarded?.email || '',
      forwardedFromName: forwarded?.name || '',
      date: emailDate,
      bodySnippet: bodyText.replace(/\s+/g, ' ').trim().slice(0, 220),
      detectedCompany: detection.company,
      matchReason: detection.matchReason,
      confidence: detection.confidence,
      attachmentCount: ownAttachments.length - inlineCount,
      inlineCount,
    };

    return {
      emails: [parsedEmail, ...extraEmails],
      attachments: extractedAttachments,
    };
  } catch (err) {
    return {
      emails: [
        {
          id: emailId,
          sourceFileName,
          sourceFormat: 'msg',
          subject: sourceFileName,
          senderName: '',
          senderEmail: '',
          replyToEmail: '',
          organizationHeader: '',
          forwardedFromEmail: '',
          forwardedFromName: '',
          date: null,
          bodySnippet: '',
          detectedCompany: 'Uncategorized',
          matchReason: 'Could not read .msg structure',
          confidence: 'unmatched',
          attachmentCount: 0,
          inlineCount: 0,
          error: err instanceof Error ? err.message : 'Failed to parse Outlook .msg file',
        },
      ],
      attachments: [],
    };
  }
}

async function parseEmlBuffer(
  buffer: ArrayBuffer,
  sourceFileName: string,
  rules: CompanyRule[],
  internalDomains: string[]
): Promise<{ emails: ParsedEmail[]; attachments: ExtractedAttachment[] }> {
  const emailId = nextId('email');
  try {
    const email = await PostalMime.parse(buffer);

    const senderEmail = (email.from?.address || '').trim().toLowerCase();
    const senderName = (email.from?.name || '').trim();
    const replyToEmail = (email.replyTo?.[0]?.address || '').trim().toLowerCase();
    const orgHeader =
      email.headers?.find((h) => h.key.toLowerCase() === 'organization')?.value ||
      email.headers?.find((h) => h.key.toLowerCase() === 'x-organization')?.value ||
      '';

    const subject = (email.subject || sourceFileName.replace(/\.eml$/i, '')).trim();
    const bodyText = email.text || (email.html ? email.html.replace(/<[^>]+>/g, ' ') : '');
    const forwarded = extractForwardedSender(bodyText);
    const emailDate = normalizeIsoDate(email.date || null);

    const rawAttachments = email.attachments || [];
    const attachmentNames = rawAttachments.map((a) => a.filename || '').filter(Boolean);

    const detection = detectCompany(
      {
        senderEmail,
        senderName,
        replyToEmail,
        organizationHeader: orgHeader,
        forwardedFromEmail: forwarded?.email,
        forwardedFromName: forwarded?.name,
        subject,
        bodyText,
        attachmentNames,
      },
      rules,
      internalDomains
    );

    const extractedAttachments: ExtractedAttachment[] = [];

    for (const att of rawAttachments) {
      let bytes: Uint8Array;
      if (att.content instanceof Uint8Array) {
        bytes = att.content;
      } else if (att.content instanceof ArrayBuffer) {
        bytes = new Uint8Array(att.content);
      } else if (typeof att.content === 'string') {
        bytes = new TextEncoder().encode(att.content);
      } else {
        continue;
      }
      if (bytes.byteLength === 0) continue;

      const fileName = sanitizeFileName(att.filename || 'attachment', 'attachment');
      const mimeType = inferMimeType(fileName, att.mimeType);
      const isInline = isLikelyInlineSignatureImage({
        fileName,
        mimeType,
        size: bytes.byteLength,
        hasContentId: Boolean(att.contentId),
        isHiddenOrInline: att.disposition === 'inline' || Boolean(att.related),
      });

      extractedAttachments.push({
        id: nextId('att'),
        emailId,
        fileName,
        mimeType,
        category: categorizeFile(fileName, mimeType),
        size: bytes.byteLength,
        content: bytes,
        isInlineSignature: isInline,
        excluded: false,
        company: detection.company,
        matchReason: detection.matchReason,
        confidence: detection.confidence,
        manuallyAssigned: false,
        sourceEmailSubject: subject,
        sourceEmailFile: sourceFileName,
        senderName,
        senderEmail,
        emailDate,
      });
    }

    const inlineCount = extractedAttachments.filter((a) => a.isInlineSignature).length;

    return {
      emails: [
        {
          id: emailId,
          sourceFileName,
          sourceFormat: 'eml',
          subject,
          senderName,
          senderEmail,
          replyToEmail,
          organizationHeader: orgHeader,
          forwardedFromEmail: forwarded?.email || '',
          forwardedFromName: forwarded?.name || '',
          date: emailDate,
          bodySnippet: bodyText.replace(/\s+/g, ' ').trim().slice(0, 220),
          detectedCompany: detection.company,
          matchReason: detection.matchReason,
          confidence: detection.confidence,
          attachmentCount: extractedAttachments.length - inlineCount,
          inlineCount,
        },
      ],
      attachments: extractedAttachments,
    };
  } catch (err) {
    return {
      emails: [
        {
          id: emailId,
          sourceFileName,
          sourceFormat: 'eml',
          subject: sourceFileName,
          senderName: '',
          senderEmail: '',
          replyToEmail: '',
          organizationHeader: '',
          forwardedFromEmail: '',
          forwardedFromName: '',
          date: null,
          bodySnippet: '',
          detectedCompany: 'Uncategorized',
          matchReason: 'Could not read .eml structure',
          confidence: 'unmatched',
          attachmentCount: 0,
          inlineCount: 0,
          error: err instanceof Error ? err.message : 'Failed to parse .eml file',
        },
      ],
      attachments: [],
    };
  }
}

export async function parseEmailFiles(
  files: File[],
  rules: CompanyRule[],
  internalDomains: string[],
  onProgress?: (processed: number, total: number) => void
): Promise<BatchParseResult> {
  const emails: ParsedEmail[] = [];
  const attachments: ExtractedAttachment[] = [];
  const skippedFiles: string[] = [];

  const total = files.length;
  let processed = 0;

  for (const file of files) {
    const lowerName = file.name.toLowerCase();

    if (lowerName.endsWith('.msg')) {
      const buffer = await file.arrayBuffer();
      const res = isOle2MsgBuffer(buffer)
        ? parseMsgBuffer(buffer, file.name, rules, internalDomains)
        : await parseEmlBuffer(buffer, file.name, rules, internalDomains);
      emails.push(...res.emails);
      attachments.push(...res.attachments);
    } else if (lowerName.endsWith('.eml')) {
      const buffer = await file.arrayBuffer();
      const res = isOle2MsgBuffer(buffer)
        ? parseMsgBuffer(buffer, file.name, rules, internalDomains)
        : await parseEmlBuffer(buffer, file.name, rules, internalDomains);
      emails.push(...res.emails);
      attachments.push(...res.attachments);
    } else if (lowerName.endsWith('.zip')) {
      try {
        const zip = await JSZip.loadAsync(await file.arrayBuffer());
        const entries = Object.values(zip.files).filter(
          (entry) =>
            !entry.dir &&
            !entry.name.startsWith('__MACOSX/') &&
            (entry.name.toLowerCase().endsWith('.msg') || entry.name.toLowerCase().endsWith('.eml'))
        );

        if (entries.length === 0) {
          skippedFiles.push(`${file.name} (no .msg or .eml files inside)`);
        }

        for (const entry of entries) {
          const entryBuffer = await entry.async('arraybuffer');
          const entryName = entry.name.split('/').pop() || entry.name;
          const res =
            entryName.toLowerCase().endsWith('.msg') || isOle2MsgBuffer(entryBuffer)
              ? parseMsgBuffer(entryBuffer, entryName, rules, internalDomains)
              : await parseEmlBuffer(entryBuffer, entryName, rules, internalDomains);
          emails.push(...res.emails);
          attachments.push(...res.attachments);
        }
      } catch {
        skippedFiles.push(`${file.name} (unreadable zip)`);
      }
    } else {
      // Sniff OLE2 magic bytes in case an Outlook .msg was dropped without a .msg filename extension
      const headerBuf = await file.slice(0, 8).arrayBuffer();
      if (isOle2MsgBuffer(headerBuf)) {
        const buffer = await file.arrayBuffer();
        const res = parseMsgBuffer(buffer, file.name || 'Outlook_Message.msg', rules, internalDomains);
        emails.push(...res.emails);
        attachments.push(...res.attachments);
      } else {
        skippedFiles.push(file.name);
      }
    }

    processed += 1;
    onProgress?.(processed, total);
  }

  return { emails, attachments, skippedFiles };
}

/**
 * Recursively collects File objects from a DataTransfer drop event,
 * supporting both multi-file drops and entire dropped OS folders.
 */
export async function collectDroppedFiles(dataTransfer: DataTransfer): Promise<File[]> {
  // Snapshot synchronous FileList before any async traversal clears DataTransfer
  const fallbackFiles = Array.from(dataTransfer.files || []);
  const items = Array.from(dataTransfer.items || []);
  const entries = items
    .map((item) => (typeof item.webkitGetAsEntry === 'function' ? item.webkitGetAsEntry() : null))
    .filter((entry): entry is FileSystemEntry => entry !== null);

  if (entries.length === 0) {
    return fallbackFiles;
  }

  const collected: File[] = [];

  async function traverse(entry: FileSystemEntry): Promise<void> {
    if (entry.isFile) {
      const fileEntry = entry as FileSystemFileEntry;
      await new Promise<void>((resolve) => {
        fileEntry.file(
          (file) => {
            collected.push(file);
            resolve();
          },
          () => resolve()
        );
      });
    } else if (entry.isDirectory) {
      const dirEntry = entry as FileSystemDirectoryEntry;
      const reader = dirEntry.createReader();
      await new Promise<void>((resolve) => {
        const readBatch = () => {
          reader.readEntries(
            async (childEntries) => {
              if (childEntries.length === 0) {
                resolve();
                return;
              }
              for (const child of childEntries) {
                await traverse(child);
              }
              readBatch();
            },
            () => resolve()
          );
        };
        readBatch();
      });
    }
  }

  for (const entry of entries) {
    await traverse(entry);
  }

  return collected.length > 0 ? collected : fallbackFiles;
}
