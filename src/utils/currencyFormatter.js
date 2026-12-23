const normalizeCurrencyPosition = (pos) => {
    const raw = String(pos || 'left').trim().toLowerCase().replace(/_/g, '-');
    if (raw === 'before' || raw === 'left') return 'left';
    if (raw === 'after' || raw === 'right') return 'right';
    if (raw === 'left-space' || raw === 'left space' || raw === 'leftspace') return 'left-space';
    if (raw === 'right-space' || raw === 'right space' || raw === 'rightspace') return 'right-space';
    return 'left';
};

export const formatPrice = (price, currencySymbol, currencyPosition, thousandSeparator, decimalSeparator, currencyDecimal) => {
    if (price === null || price === undefined) {
        return '';
    }

    const symbol = currencySymbol ?? '';
    const position = normalizeCurrencyPosition(currencyPosition);
    const thousand = thousandSeparator ?? ',';
    const decimal = decimalSeparator ?? '.';
    const decimalPlaces = currencyDecimal !== undefined && currencyDecimal !== null ? parseInt(currencyDecimal, 10) : 2;

    let formattedPrice = parseFloat(price).toFixed(Number.isFinite(decimalPlaces) ? decimalPlaces : 2);
    const parts = formattedPrice.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, thousand);
    formattedPrice = parts.join(decimal);

    if (position === 'left') return `${symbol}${formattedPrice}`;
    else if (position === 'left-space') return `${symbol} ${formattedPrice}`;
    else if (position === 'right-space') return `${formattedPrice} ${symbol}`;
    else if (position === 'right') return `${formattedPrice}${symbol}`;

    return formattedPrice;
};

/**
 * Formats an amount using currency fields from primary config, falling back to secondary config.
 */
export const formatAmountWithCurrencyConfig = (amount, primary = null, fallback = null) => {
    const pick = (key, def) => {
        if (primary?.[key] !== undefined && primary?.[key] !== null && primary?.[key] !== '') return primary[key];
        if (fallback?.[key] !== undefined && fallback?.[key] !== null && fallback?.[key] !== '') return fallback[key];
        return def;
    };
    return formatPrice(
        Number(amount || 0),
        pick('currencysymbol', ''),
        pick('currencyposition', 'left'),
        pick('thousandseparator', ','),
        pick('decimalseparator', '.'),
        pick('decimal', 2)
    );
};