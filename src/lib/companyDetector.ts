import type { CompanyRule, ConfidenceLevel } from '../types/organizer';

export const UNCATEGORIZED_FOLDER = 'Uncategorized';

const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'msn.com',
  'yahoo.com',
  'yahoo.co.uk',
  'ymail.com',
  'icloud.com',
  'me.com',
  'mac.com',
  'aol.com',
  'proton.me',
  'protonmail.com',
  'zoho.com',
  'fastmail.com',
  'gmx.com',
  'gmx.net',
  'mail.com',
  'comcast.net',
  'verizon.net',
  'att.net',
  'sbcglobal.net',
  'btinternet.com',
]);

const COMPOUND_TLDS = new Set([
  'co.uk',
  'org.uk',
  'ac.uk',
  'gov.uk',
  'com.au',
  'net.au',
  'org.au',
  'co.nz',
  'co.jp',
  'ne.jp',
  'or.jp',
  'com.sg',
  'com.hk',
  'com.br',
  'com.mx',
  'co.za',
  'co.in',
  'com.cn',
  'com.tw',
  'co.kr',
  'com.my',
  'com.ph',
  'com.ar',
  'com.co',
  'com.tr',
  'com.pl',
]);

const STRIP_SUBDOMAINS = new Set([
  'mail',
  'email',
  'em',
  'mg',
  'm',
  'mx',
  'smtp',
  'relay',
  'send',
  'notify',
  'notifications',
  'noreply',
  'no-reply',
  'billing',
  'invoices',
  'invoice',
  'accounts',
  'ap',
  'ar',
  'finance',
  'support',
  'help',
  'info',
  'news',
  'updates',
  'alerts',
  'app',
  'portal',
  'cloud',
  'corp',
  'hq',
  'us',
  'eu',
  'uk',
  'au',
  'ca',
  'na',
  'emea',
  'apac',
  'e',
  'bounces',
  'bounce',
]);

const KNOWN_BRAND_CASING: Record<string, string> = {
  ibm: 'IBM',
  ups: 'UPS',
  dhl: 'DHL',
  fedex: 'FedEx',
  kpmg: 'KPMG',
  pwc: 'PwC',
  ey: 'EY',
  bdo: 'BDO',
  aws: 'AWS',
  sap: 'SAP',
  hp: 'HP',
  hpe: 'HPE',
  ge: 'GE',
  abb: 'ABB',
  bmw: 'BMW',
  jpmorgan: 'JPMorgan',
  mckinsey: 'McKinsey',
  docusign: 'DocuSign',
  hubspot: 'HubSpot',
  salesforce: 'Salesforce',
  microsoft: 'Microsoft',
  adobe: 'Adobe',
  stripe: 'Stripe',
  shopify: 'Shopify',
  atlassian: 'Atlassian',
  zendesk: 'Zendesk',
  maersk: 'Maersk',
  caterpillar: 'Caterpillar',
  siemens: 'Siemens',
  honeywell: 'Honeywell',
  deloitte: 'Deloitte',
  accenture: 'Accenture',
  cbres: 'CBRE',
  cbre: 'CBRE',
  jll: 'JLL',
};

const KNOWN_SUFFIX_WORDS = [
  'logistics',
  'freight',
  'marine',
  'industrial',
  'industries',
  'energy',
  'legal',
  'partners',
  'group',
  'capital',
  'holdings',
  'ventures',
  'systems',
  'solutions',
  'services',
  'technologies',
  'tech',
  'consulting',
  'advisors',
  'financial',
  'finance',
  'insurance',
  'health',
  'healthcare',
  'medical',
  'pharma',
  'builders',
  'construction',
  'engineering',
  'architects',
  'design',
  'studio',
  'media',
  'digital',
  'communications',
  'supply',
  'global',
  'international',
  'corp',
  'corporation',
  'company',
  'motors',
  'aviation',
  'shipping',
  'transport',
  'properties',
  'realty',
  'labs',
  'works',
  'bank',
  'law',
];

export interface DetectionInput {
  senderEmail: string;
  senderName: string;
  replyToEmail?: string;
  organizationHeader?: string;
  forwardedFromEmail?: string;
  forwardedFromName?: string;
  subject: string;
  bodyText: string;
  attachmentNames?: string[];
}

export interface DetectionResult {
  company: string;
  matchReason: string;
  confidence: ConfidenceLevel;
  resolvedDomain: string;
}

export function extractDomain(email: string): string {
  const cleaned = email.trim().toLowerCase();
  const match = cleaned.match(/@([a-z0-9.-]+\.[a-z]{2,})/i);
  return match ? match[1].replace(/\.+$/, '') : '';
}

export function getRegistrableDomain(fullDomain: string): string {
  if (!fullDomain) return '';
  const parts = fullDomain.toLowerCase().split('.').filter(Boolean);
  if (parts.length <= 2) return parts.join('.');

  const lastTwo = parts.slice(-2).join('.');
  const tldParts = COMPOUND_TLDS.has(lastTwo) ? 2 : 1;

  // Strip known transactional/mail subdomains from the left while preserving registrable domain
  const hostParts = parts.slice(0, parts.length - tldParts);
  while (hostParts.length > 1 && STRIP_SUBDOMAINS.has(hostParts[0])) {
    hostParts.shift();
  }

  return [...hostParts, ...parts.slice(parts.length - tldParts)].join('.');
}

function getDomainStem(registrableDomain: string): string {
  const parts = registrableDomain.toLowerCase().split('.').filter(Boolean);
  if (parts.length === 0) return '';
  const lastTwo = parts.slice(-2).join('.');
  if (COMPOUND_TLDS.has(lastTwo) && parts.length >= 3) {
    return parts[parts.length - 3];
  }
  if (parts.length >= 2) {
    return parts[parts.length - 2];
  }
  return parts[0];
}

function titleCaseToken(token: string): string {
  const lower = token.toLowerCase();
  if (KNOWN_BRAND_CASING[lower]) {
    return KNOWN_BRAND_CASING[lower];
  }
  if (lower.length <= 3 && /^[a-z]+$/.test(lower) && !['the', 'and', 'for', 'inc', 'llc', 'ltd', 'pro', 'air', 'sea', 'oil', 'gas', 'bio', 'law', 'med', 'red', 'oak', 'bay', 'sun', 'sky', 'box', 'pay', 'one', 'two', 'six', 'ten'].includes(lower)) {
    return lower.toUpperCase();
  }
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/**
 * Splits a concatenated domain stem like "meridianfreight" or "kestrel-legal" into
 * a clean display name like "Meridian Freight" or "Kestrel Legal", cross-checking
 * against the sender's display name if available for exact casing/spacing.
 */
export function humanizeDomainToCompany(registrableDomain: string, displayNameHint?: string): string {
  const stem = getDomainStem(registrableDomain);
  if (!stem) return UNCATEGORIZED_FOLDER;

  const lowerStem = stem.toLowerCase();
  if (KNOWN_BRAND_CASING[lowerStem]) {
    return KNOWN_BRAND_CASING[lowerStem];
  }

  // If displayNameHint contains tokens that match the stem, prefer the display name's exact spacing!
  if (displayNameHint) {
    const cleanHint = displayNameHint
      .replace(/["'<>]/g, '')
      .replace(/\b(billing|invoices|accounts payable|accounts receivable|support|team|noreply|no-reply|info|admin|operations|dispatch)\b/gi, '')
      .trim();

    // Check parenthetical or dash-delimited company in display name e.g. "Sarah Lin (Kestrel Legal)" or "Sarah Lin - Kestrel Legal"
    const parenMatch = cleanHint.match(/\(([^)]{2,50})\)/);
    if (parenMatch) {
      const candidate = parenMatch[1].trim();
      const collapsed = candidate.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (collapsed === lowerStem || collapsed.includes(lowerStem) || lowerStem.includes(collapsed)) {
        return sanitizeCompanyName(candidate);
      }
    }

    const segments = cleanHint.split(/\s+[-|–—@]\s+/);
    for (const seg of segments) {
      const candidate = seg.trim();
      const collapsed = candidate.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (collapsed.length >= 3 && (collapsed === lowerStem || collapsed.startsWith(lowerStem) || lowerStem.startsWith(collapsed))) {
        return sanitizeCompanyName(candidate);
      }
    }

    const wholeCollapsed = cleanHint.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (wholeCollapsed === lowerStem && cleanHint.length >= 2) {
      return sanitizeCompanyName(cleanHint);
    }
  }

  // Split by hyphens / underscores first
  if (/[-_]/.test(stem)) {
    return sanitizeCompanyName(
      stem
        .split(/[-_]+/)
        .filter(Boolean)
        .map(titleCaseToken)
        .join(' ')
    );
  }

  // Try matching a known business suffix at the end of a single-word domain (e.g., meridianfreight -> Meridian Freight)
  for (const suffix of KNOWN_SUFFIX_WORDS) {
    if (lowerStem.endsWith(suffix) && lowerStem.length > suffix.length + 2) {
      const prefix = lowerStem.slice(0, lowerStem.length - suffix.length);
      return sanitizeCompanyName(`${titleCaseToken(prefix)} ${titleCaseToken(suffix)}`);
    }
  }

  return sanitizeCompanyName(titleCaseToken(lowerStem));
}

function extractCompanyFromDisplayName(displayName: string): string | null {
  if (!displayName) return null;
  const cleaned = displayName.replace(/["'<>]/g, '').trim();

  // "Jane Doe (Acme Industrial)"
  const paren = cleaned.match(/\(([^)]{2,50})\)/);
  if (paren && paren[1].trim().length >= 2) {
    return sanitizeCompanyName(paren[1].trim());
  }

  // "Jane Doe - Acme Industrial" or "Jane Doe | Acme Industrial"
  const split = cleaned.split(/\s+[-|–—]\s+/);
  if (split.length >= 2) {
    const second = split[split.length - 1].trim();
    if (second.length >= 2 && second.length <= 50) {
      return sanitizeCompanyName(second);
    }
  }

  // Display name contains explicit legal entity suffix
  const entityMatch = cleaned.match(
    /\b([A-Z][A-Za-z0-9&'. -]{1,40}\s+(?:LLC|Inc\.?|Ltd\.?|Corp\.?|Corporation|Group|Partners|Logistics|Freight|Industrial|Marine|Energy|Legal|Holdings|Solutions|Consulting|Builders|Construction|Studio))\b/
  );
  if (entityMatch) {
    return sanitizeCompanyName(entityMatch[1]);
  }

  return null;
}

function extractCompanyFromBodySignature(bodyText: string): string | null {
  if (!bodyText) return null;
  const lines = bodyText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && l.length < 80);

  // Inspect signature area (last 20 non-empty lines) and explicit "Company:" lines
  for (const line of lines.slice(0, 40)) {
    const explicit = line.match(/^(?:company|organization|organisation|firm|vendor)\s*:\s*(.{2,55})$/i);
    if (explicit) {
      return sanitizeCompanyName(explicit[1]);
    }
  }

  const tail = lines.slice(-18);
  for (const line of tail) {
    const entity = line.match(
      /^([A-Z][A-Za-z0-9&'. -]{1,45}\s+(?:LLC|Inc\.?|Ltd\.?|Limited|Corp\.?|Corporation|LLP|PLLC|GmbH|Pty Ltd|Holdings|Group|Partners))$/
    );
    if (entity) {
      return sanitizeCompanyName(entity[1]);
    }
  }

  return null;
}

/**
 * Parses forwarded message blocks commonly generated by Outlook:
 * "From: Alex Mercer <amercer@harborlinemarine.com>" or "From: Alex Mercer [mailto:amercer@harborlinemarine.com]"
 */
export function extractForwardedSender(bodyText: string): { email: string; name: string } | null {
  if (!bodyText) return null;
  const forwardPatterns = [
    /^\s*From:\s*([^<\r\n[]+?)\s*<([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})>/im,
    /^\s*From:\s*([^[\r\n<]+?)\s*\[mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\]/im,
    /^\s*From:\s*([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/im,
  ];

  for (const pattern of forwardPatterns) {
    const match = bodyText.match(pattern);
    if (match) {
      if (match.length >= 3) {
        return {
          name: match[1].replace(/["']/g, '').trim(),
          email: match[2].trim().toLowerCase(),
        };
      }
      if (match[1]) {
        return {
          name: '',
          email: match[1].trim().toLowerCase(),
        };
      }
    }
  }
  return null;
}

export function sanitizeCompanyName(name: string): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s-]+|[.\s-]+$/g, '')
    .trim();
  return cleaned || UNCATEGORIZED_FOLDER;
}

function isInternalDomain(domain: string, internalDomains: string[]): boolean {
  if (!domain || internalDomains.length === 0) return false;
  const reg = getRegistrableDomain(domain);
  return internalDomains.some((raw) => {
    const clean = raw.trim().toLowerCase().replace(/^@/, '');
    if (!clean) return false;
    return domain === clean || reg === clean || domain.endsWith(`.${clean}`);
  });
}

export function detectCompany(
  input: DetectionInput,
  rules: CompanyRule[],
  internalDomains: string[]
): DetectionResult {
  const senderEmail = (input.senderEmail || '').trim().toLowerCase();
  const replyToEmail = (input.replyToEmail || '').trim().toLowerCase();
  const forwardedEmail = (input.forwardedFromEmail || '').trim().toLowerCase();

  const senderDomain = getRegistrableDomain(extractDomain(senderEmail));
  const replyToDomain = getRegistrableDomain(extractDomain(replyToEmail));
  const forwardedDomain = getRegistrableDomain(extractDomain(forwardedEmail));

  const candidateEmails = [senderEmail, forwardedEmail, replyToEmail].filter(Boolean);
  const candidateDomains = [senderDomain, forwardedDomain, replyToDomain].filter(Boolean);

  const searchableText = [
    input.subject,
    input.senderName,
    input.forwardedFromName || '',
    senderEmail,
    forwardedEmail,
    ...(input.attachmentNames || []),
  ]
    .join(' ')
    .toLowerCase();

  // 1. Evaluate explicit user routing rules first (highest priority)
  for (const rule of rules) {
    const pattern = rule.pattern.trim().toLowerCase();
    if (!pattern) continue;

    if (rule.matchType === 'sender') {
      if (candidateEmails.some((e) => e === pattern || e.includes(pattern))) {
        return {
          company: sanitizeCompanyName(rule.companyName),
          matchReason: `Custom rule: sender ${rule.pattern}`,
          confidence: 'rule',
          resolvedDomain: senderDomain || forwardedDomain || replyToDomain,
        };
      }
    } else if (rule.matchType === 'domain') {
      const normalizedPattern = pattern.replace(/^@/, '');
      if (
        candidateDomains.some(
          (d) => d === normalizedPattern || d.endsWith(`.${normalizedPattern}`)
        )
      ) {
        return {
          company: sanitizeCompanyName(rule.companyName),
          matchReason: `Custom rule: @${normalizedPattern}`,
          confidence: 'rule',
          resolvedDomain: normalizedPattern,
        };
      }
    } else if (rule.matchType === 'keyword') {
      if (searchableText.includes(pattern)) {
        return {
          company: sanitizeCompanyName(rule.companyName),
          matchReason: `Custom rule: keyword "${rule.pattern}"`,
          confidence: 'rule',
          resolvedDomain: senderDomain || forwardedDomain || replyToDomain,
        };
      }
    }
  }

  // 2. If sender is an internal colleague or email is clearly a forward, prioritize forwarded external sender
  const senderIsInternal = isInternalDomain(senderDomain, internalDomains);
  const subjectIsForward = /^\s*(fw|fwd)\s*:/i.test(input.subject || '');

  if ((senderIsInternal || subjectIsForward) && forwardedDomain && !FREE_EMAIL_DOMAINS.has(forwardedDomain) && !isInternalDomain(forwardedDomain, internalDomains)) {
    const company = humanizeDomainToCompany(forwardedDomain, input.forwardedFromName);
    return {
      company,
      matchReason: `Forwarded sender domain: ${forwardedDomain}`,
      confidence: 'high',
      resolvedDomain: forwardedDomain,
    };
  }

  // 3. Explicit Organization email header (if not internal)
  if (input.organizationHeader && input.organizationHeader.trim().length >= 2 && !senderIsInternal) {
    return {
      company: sanitizeCompanyName(input.organizationHeader),
      matchReason: `Organization header: ${input.organizationHeader.trim()}`,
      confidence: 'high',
      resolvedDomain: senderDomain,
    };
  }

  // 4. Primary corporate sender domain (not free webmail, not internal)
  if (senderDomain && !FREE_EMAIL_DOMAINS.has(senderDomain) && !senderIsInternal) {
    const company = humanizeDomainToCompany(senderDomain, input.senderName);
    return {
      company,
      matchReason: `Sender domain: ${senderDomain}`,
      confidence: 'high',
      resolvedDomain: senderDomain,
    };
  }

  // 5. Reply-To corporate domain (common for invoice portals / forwarding bridges)
  if (replyToDomain && !FREE_EMAIL_DOMAINS.has(replyToDomain) && !isInternalDomain(replyToDomain, internalDomains)) {
    const company = humanizeDomainToCompany(replyToDomain, input.senderName);
    return {
      company,
      matchReason: `Reply-To domain: ${replyToDomain}`,
      confidence: 'high',
      resolvedDomain: replyToDomain,
    };
  }

  // 6. Forwarded external domain even if subject didn't start with FW:
  if (forwardedDomain && !FREE_EMAIL_DOMAINS.has(forwardedDomain) && !isInternalDomain(forwardedDomain, internalDomains)) {
    const company = humanizeDomainToCompany(forwardedDomain, input.forwardedFromName);
    return {
      company,
      matchReason: `Forwarded email domain: ${forwardedDomain}`,
      confidence: 'medium',
      resolvedDomain: forwardedDomain,
    };
  }

  // 7. Webmail fallback: extract company from display name ("Alex Rivera - Vertex Builders") or signature
  const fromDisplay = extractCompanyFromDisplayName(
    senderIsInternal ? input.forwardedFromName || '' : input.senderName
  );
  if (fromDisplay) {
    return {
      company: fromDisplay,
      matchReason: `Sender display name`,
      confidence: 'medium',
      resolvedDomain: senderDomain,
    };
  }

  const fromSignature = extractCompanyFromBodySignature(input.bodyText);
  if (fromSignature) {
    return {
      company: fromSignature,
      matchReason: `Email signature entity`,
      confidence: 'medium',
      resolvedDomain: senderDomain,
    };
  }

  return {
    company: UNCATEGORIZED_FOLDER,
    matchReason: senderDomain
      ? `Personal domain (${senderDomain}) — assign company`
      : 'No corporate domain found — assign company',
    confidence: 'unmatched',
    resolvedDomain: senderDomain,
  };
}
