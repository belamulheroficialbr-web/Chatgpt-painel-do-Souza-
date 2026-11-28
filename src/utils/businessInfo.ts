import type { BusinessInfo, BusinessLinkItem } from '../types/panel';

export type BusinessInfoScalarField =
  | 'establishmentName'
  | 'fullAddress'
  | 'phone'
  | 'whatsapp'
  | 'cnpj'
  | 'openingHours'
  | 'instagram'
  | 'mapUrl';

export type BusinessInfoListField = 'otherSocials' | 'links';

export type BusinessInfoField = BusinessInfoScalarField | BusinessInfoListField;

export const EMPTY_BUSINESS_INFO: BusinessInfo = {
  establishmentName: '',
  fullAddress: '',
  phone: '',
  whatsapp: '',
  cnpj: '',
  openingHours: '',
  instagram: '',
  otherSocials: [],
  links: [],
  mapUrl: '',
  updatedAt: '',
};

export function sanitizeHttpUrl(raw: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (!parsed.hostname || (!parsed.hostname.includes('.') && parsed.hostname !== 'localhost')) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function extractDigits(raw: string): string {
  return String(raw || '').replace(/\D/g, '');
}

export function getValidPhoneHref(raw: string): string | null {
  const digits = extractDigits(raw);
  if (digits.length < 10 || digits.length > 15) return null;
  const international =
    digits.length <= 11 && !digits.startsWith('55') ? `55${digits}` : digits;
  return `tel:+${international}`;
}

export function getValidWhatsappHref(raw: string): string | null {
  const digits = extractDigits(raw);
  if (digits.length < 10 || digits.length > 15) return null;
  const international =
    digits.length <= 11 && !digits.startsWith('55') ? `55${digits}` : digits;
  return `https://wa.me/${international}`;
}

export function getValidInstagram(
  raw: string
): { display: string; href: string } | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;

  if (/^https?:\/\//i.test(trimmed)) {
    const validUrl = sanitizeHttpUrl(trimmed);
    if (!validUrl) return null;
    try {
      const parsed = new URL(validUrl);
      const host = parsed.hostname.toLowerCase();
      if (host !== 'instagram.com' && host !== 'www.instagram.com') {
        return null;
      }
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (segments.length === 0) return null;
      const handle = segments[0].replace(/^@/, '');
      if (!/^[a-zA-Z0-9._]{1,30}$/.test(handle)) return null;
      return {
        display: `@${handle}`,
        href: validUrl,
      };
    } catch {
      return null;
    }
  }

  const handle = trimmed.replace(/^@/, '');
  if (!/^[a-zA-Z0-9._]{1,30}$/.test(handle)) return null;
  return {
    display: `@${handle}`,
    href: `https://www.instagram.com/${handle}`,
  };
}

export function isValidCnpj(raw: string): boolean {
  const digits = extractDigits(raw);
  if (digits.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(digits)) return false;

  const calcDigit = (base: string, weights: number[]) => {
    let sum = 0;
    for (let i = 0; i < weights.length; i += 1) {
      sum += Number(base[i]) * weights[i];
    }
    const rem = sum % 11;
    return rem < 2 ? 0 : 11 - rem;
  };

  const d1 = calcDigit(digits.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  if (d1 !== Number(digits[12])) return false;
  const d2 = calcDigit(digits.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return d2 === Number(digits[13]);
}

function sanitizeLinkArray(raw: unknown): BusinessLinkItem[] {
  if (!Array.isArray(raw)) return [];
  const items: BusinessLinkItem[] = [];
  for (const entry of raw.slice(0, 15)) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Partial<BusinessLinkItem>;
    const id = String(obj.id || '').trim();
    const label = String(obj.label || '').trim().slice(0, 80);
    const handleOrSubtitle = String(obj.handleOrSubtitle || '').trim().slice(0, 100);
    const url = sanitizeHttpUrl(String(obj.url || ''));
    if (!id || !label || !url) continue;
    items.push({
      id,
      label,
      ...(handleOrSubtitle ? { handleOrSubtitle } : {}),
      url,
    });
  }
  return items;
}

export function normalizeBusinessInfo(
  raw?: Partial<BusinessInfo> | null
): BusinessInfo {
  if (!raw || typeof raw !== 'object') {
    return { ...EMPTY_BUSINESS_INFO, otherSocials: [], links: [] };
  }
  const mapUrl = sanitizeHttpUrl(String(raw.mapUrl || '')) || '';
  return {
    establishmentName: String(raw.establishmentName || '').trim().slice(0, 140),
    fullAddress: String(raw.fullAddress || '').trim().slice(0, 400),
    phone: String(raw.phone || '').trim().slice(0, 40),
    whatsapp: String(raw.whatsapp || '').trim().slice(0, 40),
    cnpj: String(raw.cnpj || '').trim().slice(0, 32),
    openingHours: String(raw.openingHours || '').trim().slice(0, 500),
    instagram: String(raw.instagram || '').trim().slice(0, 160),
    otherSocials: sanitizeLinkArray(raw.otherSocials),
    links: sanitizeLinkArray(raw.links),
    mapUrl,
    updatedAt: String(raw.updatedAt || ''),
  };
}

export function validateBusinessFieldInput(
  field: BusinessInfoField,
  value: unknown
): { ok: true; cleaned: string | BusinessLinkItem[] } | { ok: false; error: string } {
  if (field === 'otherSocials' || field === 'links') {
    if (!Array.isArray(value)) {
      return { ok: false, error: 'Lista de links inválida.' };
    }
    if (value.length > 15) {
      return { ok: false, error: 'Limite máximo de 15 itens atingido.' };
    }
    const cleanedList: BusinessLinkItem[] = [];
    for (const rawItem of value) {
      if (!rawItem || typeof rawItem !== 'object') {
        return { ok: false, error: 'Item de link inválido.' };
      }
      const item = rawItem as Partial<BusinessLinkItem>;
      const label = String(item.label || '').trim();
      const handleOrSubtitle = String(item.handleOrSubtitle || '').trim();
      const rawUrl = String(item.url || '').trim();
      if (!label) {
        return {
          ok: false,
          error:
            field === 'otherSocials'
              ? 'Informe o nome da rede social.'
              : 'Informe o título do link.',
        };
      }
      const safeUrl = sanitizeHttpUrl(rawUrl);
      if (!safeUrl) {
        return {
          ok: false,
          error: `A URL "${rawUrl || '(vazia)'}" deve começar com https:// ou http:// e ser válida.`,
        };
      }
      const id =
        String(item.id || '').trim() ||
        `link_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      cleanedList.push({
        id,
        label: label.slice(0, 80),
        ...(handleOrSubtitle ? { handleOrSubtitle: handleOrSubtitle.slice(0, 100) } : {}),
        url: safeUrl,
      });
    }
    return { ok: true, cleaned: cleanedList };
  }

  const trimmed = String(value ?? '').trim();

  if (field === 'establishmentName') {
    if (!trimmed) {
      return { ok: false, error: 'Informe o nome do estabelecimento ou use Excluir para removê-lo.' };
    }
    return { ok: true, cleaned: trimmed.slice(0, 140) };
  }

  if (field === 'fullAddress') {
    if (!trimmed) {
      return { ok: false, error: 'Informe o endereço completo ou use Excluir para removê-lo.' };
    }
    return { ok: true, cleaned: trimmed.slice(0, 400) };
  }

  if (field === 'openingHours') {
    if (!trimmed) {
      return { ok: false, error: 'Informe os horários de funcionamento ou use Excluir para removê-los.' };
    }
    return { ok: true, cleaned: trimmed.slice(0, 500) };
  }

  if (field === 'phone') {
    if (!trimmed) {
      return { ok: false, error: 'Informe o telefone ou use Excluir para removê-lo.' };
    }
    if (!getValidPhoneHref(trimmed)) {
      return {
        ok: false,
        error: 'Telefone inválido. Informe DDD + número (entre 10 e 15 dígitos).',
      };
    }
    return { ok: true, cleaned: trimmed.slice(0, 40) };
  }

  if (field === 'whatsapp') {
    if (!trimmed) {
      return { ok: false, error: 'Informe o WhatsApp ou use Excluir para removê-lo.' };
    }
    if (!getValidWhatsappHref(trimmed)) {
      return {
        ok: false,
        error: 'WhatsApp inválido. Informe DDD + número (entre 10 e 15 dígitos).',
      };
    }
    return { ok: true, cleaned: trimmed.slice(0, 40) };
  }

  if (field === 'cnpj') {
    if (!trimmed) {
      return { ok: false, error: 'Informe o CNPJ ou use Excluir para removê-lo.' };
    }
    if (!isValidCnpj(trimmed)) {
      return {
        ok: false,
        error: 'CNPJ inválido. Verifique os 14 dígitos informados.',
      };
    }
    return { ok: true, cleaned: trimmed.slice(0, 32) };
  }

  if (field === 'instagram') {
    if (!trimmed) {
      return { ok: false, error: 'Informe o @usuario ou link do Instagram ou use Excluir.' };
    }
    if (!getValidInstagram(trimmed)) {
      return {
        ok: false,
        error: 'Instagram inválido. Use @usuario ou URL completa https://instagram.com/usuario.',
      };
    }
    return { ok: true, cleaned: trimmed.slice(0, 160) };
  }

  if (field === 'mapUrl') {
    if (!trimmed) {
      return { ok: false, error: 'Informe o link da localização no mapa ou use Excluir.' };
    }
    const safeUrl = sanitizeHttpUrl(trimmed);
    if (!safeUrl) {
      return {
        ok: false,
        error: 'Link de mapa inválido. Informe uma URL completa iniciada por https:// ou http://.',
      };
    }
    return { ok: true, cleaned: safeUrl };
  }

  return { ok: false, error: 'Campo não suportado.' };
}
