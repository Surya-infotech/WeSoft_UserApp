const STATUS_PALETTES = {
    pending: { bg: '#FEF3C7', text: '#D97706', icon: 'schedule' },
    pendingpayment: { bg: '#FFEDD5', text: '#C2410C', icon: 'payments' },
    expired: { bg: '#F3F4F6', text: '#6B7280', icon: 'timer-off' },
    confirmed: { bg: '#D1FAE5', text: '#059669', icon: 'check-circle' },
    rejected: { bg: '#FEE2E2', text: '#DC2626', icon: 'cancel' },
    cancelled: { bg: '#FEE2E2', text: '#DC2626', icon: 'cancel' },
    canceled: { bg: '#FEE2E2', text: '#DC2626', icon: 'cancel' },
    noshow: { bg: '#F3F4F6', text: '#6B7280', icon: 'person-off' },
    seated: { bg: '#DBEAFE', text: '#2563EB', icon: 'event-seat' },
    completed: { bg: '#D1FAE5', text: '#059669', icon: 'check-circle' },
};

const DEFAULT_STATUS_PALETTE = { bg: '#F3F4F6', text: '#6B7280', icon: 'info' };

const RESERVATION_STATUS_KEY_MAP = {
    pending: 'pending',
    pendingpayment: 'pending payment',
    expired: 'expired',
    confirmed: 'confirmed',
    rejected: 'rejected',
    cancelled: 'cancelled',
    canceled: 'cancelled',
    noshow: 'noshow',
    seated: 'seated',
    completed: 'completed',
};

const splitStatusAndSuffix = (rawStatus) => {
    const raw = String(rawStatus || '').trim();
    const match = raw.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
    if (match) {
        return { base: match[1].trim(), suffix: match[2].trim() };
    }
    return { base: raw, suffix: '' };
};

/**
 * Resolves badge/timeline colors and icon for reservation statuses, including log suffixes.
 */
export const getReservationStatusColor = (status) => {
    const { base } = splitStatusAndSuffix(status);
    const normalized = base.toLowerCase().replace(/\s+/g, '');
    return STATUS_PALETTES[normalized] || DEFAULT_STATUS_PALETTE;
};

/**
 * Translates reservation statuses and optional server-appended deposit log suffixes.
 */
export const formatReservationStatusLabel = (rawStatus, getTranslation) => {
    const raw = String(rawStatus || '').trim();
    if (!raw) return '';

    const { base, suffix } = splitStatusAndSuffix(raw);
    const normalizedBase = base.toLowerCase().replace(/\s+/g, '');
    const baseKey = RESERVATION_STATUS_KEY_MAP[normalizedBase];
    const translatedBase = baseKey ? getTranslation(baseKey) : base;

    if (!suffix) return translatedBase;

    const lowerSuffix = suffix.toLowerCase();
    let translatedSuffix = suffix;
    if (lowerSuffix === 'deposit refund failed') {
        translatedSuffix = getTranslation('depositrefundfailed');
    } else if (lowerSuffix === 'deposit forfeited') {
        translatedSuffix = getTranslation('depositforfeited');
    } else {
        const refundMatch = suffix.match(/^Deposit Refunded\s+(.+)$/i);
        if (refundMatch) {
            translatedSuffix = getTranslation('depositrefundedamount', { amount: refundMatch[1].trim() });
        }
    }

    return `${translatedBase} (${translatedSuffix})`;
};
