export type FileCategory = 'pdf' | 'spreadsheet' | 'document' | 'image' | 'archive' | 'other';

export type FolderStructure = 'company' | 'company-month' | 'company-type';

export type RuleMatchType = 'domain' | 'sender' | 'keyword';

export type ConfidenceLevel = 'rule' | 'high' | 'medium' | 'unmatched';

export interface CompanyRule {
  id: string;
  matchType: RuleMatchType;
  pattern: string;
  companyName: string;
  createdAt: string;
}

export interface OrganizerSettings {
  folderStructure: FolderStructure;
  excludeInlineImages: boolean;
  prefixWithDate: boolean;
  internalDomains: string[];
}

export interface ParsedEmail {
  id: string;
  sourceFileName: string;
  sourceFormat: 'msg' | 'eml';
  subject: string;
  senderName: string;
  senderEmail: string;
  replyToEmail: string;
  organizationHeader: string;
  forwardedFromEmail: string;
  forwardedFromName: string;
  date: string | null;
  bodySnippet: string;
  detectedCompany: string;
  matchReason: string;
  confidence: ConfidenceLevel;
  attachmentCount: number;
  inlineCount: number;
  error?: string;
}

export interface ExtractedAttachment {
  id: string;
  emailId: string;
  fileName: string;
  mimeType: string;
  category: FileCategory;
  size: number;
  content: Uint8Array;
  isInlineSignature: boolean;
  excluded: boolean;
  company: string;
  matchReason: string;
  confidence: ConfidenceLevel;
  manuallyAssigned: boolean;
  sourceEmailSubject: string;
  sourceEmailFile: string;
  senderName: string;
  senderEmail: string;
  emailDate: string | null;
}

export interface CompanyFolderSummary {
  name: string;
  fileCount: number;
  totalSize: number;
  emailCount: number;
  isUncategorized: boolean;
}

export type ActiveView = 'folders' | 'emails' | 'rules';
