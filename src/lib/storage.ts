import type { CompanyRule, OrganizerSettings } from '../types/organizer';

const RULES_STORAGE_KEY = 'sortdesk.routingRules.v1';
const SETTINGS_STORAGE_KEY = 'sortdesk.settings.v1';

export const DEFAULT_SETTINGS: OrganizerSettings = {
  folderStructure: 'company',
  excludeInlineImages: true,
  prefixWithDate: false,
  internalDomains: [],
};

export function loadRoutingRules(): CompanyRule[] {
  try {
    const raw = window.localStorage.getItem(RULES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CompanyRule =>
        typeof item?.id === 'string' &&
        typeof item?.pattern === 'string' &&
        typeof item?.companyName === 'string' &&
        (item?.matchType === 'domain' || item?.matchType === 'sender' || item?.matchType === 'keyword')
    );
  } catch {
    return [];
  }
}

export function saveRoutingRules(rules: CompanyRule[]): void {
  try {
    window.localStorage.setItem(RULES_STORAGE_KEY, JSON.stringify(rules));
  } catch {
    // Ignore storage quota issues cleanly
  }
}

export function loadOrganizerSettings(): OrganizerSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      folderStructure:
        parsed?.folderStructure === 'company-month' || parsed?.folderStructure === 'company-type'
          ? parsed.folderStructure
          : 'company',
      excludeInlineImages:
        typeof parsed?.excludeInlineImages === 'boolean' ? parsed.excludeInlineImages : true,
      prefixWithDate: typeof parsed?.prefixWithDate === 'boolean' ? parsed.prefixWithDate : false,
      internalDomains: Array.isArray(parsed?.internalDomains)
        ? parsed.internalDomains.filter((d: unknown): d is string => typeof d === 'string' && d.trim().length > 0)
        : [],
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveOrganizerSettings(settings: OrganizerSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota issues cleanly
  }
}
