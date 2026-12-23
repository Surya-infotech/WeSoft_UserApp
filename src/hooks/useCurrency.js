import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { showToast } from '../Components/Custom/Toast';
import { useTranslation } from '../context/translation';

const CURRENCY_STORAGE_KEYS = [
    'selectedBranchcurrencysymbol',
    'currencyposition',
    'thousandseparator',
    'decimalseparator',
    'currencydecimal',
];

const DEFAULT_CURRENCY_SETTINGS = {
    currencySymbol: '',
    currencyPosition: 'left',
    thousandSeparator: ',',
    decimalSeparator: '.',
    currencyDecimal: 2,
};

let cachedCurrencySettings = null;
let inflightLoadPromise = null;
const listeners = new Set();

const areSettingsEqual = (a, b) =>
    Boolean(a && b) &&
    a.currencySymbol === b.currencySymbol &&
    a.currencyPosition === b.currencyPosition &&
    a.thousandSeparator === b.thousandSeparator &&
    a.decimalSeparator === b.decimalSeparator &&
    a.currencyDecimal === b.currencyDecimal;

const loadSharedCurrencySettings = () => {
    if (inflightLoadPromise) return inflightLoadPromise;

    inflightLoadPromise = AsyncStorage.multiGet(CURRENCY_STORAGE_KEYS)
        .then((entries) => {
            const map = Object.fromEntries(entries);
            const decimalPlaces = map.currencydecimal;
            const next = {
                currencySymbol: map.selectedBranchcurrencysymbol || '',
                currencyPosition: map.currencyposition || 'left',
                thousandSeparator: map.thousandseparator || ',',
                decimalSeparator: map.decimalseparator || '.',
                currencyDecimal: decimalPlaces ? parseInt(decimalPlaces, 10) : 2,
            };
            if (!areSettingsEqual(cachedCurrencySettings, next)) {
                cachedCurrencySettings = next;
                listeners.forEach((listener) => listener(next));
            }
            return next;
        })
        .finally(() => {
            inflightLoadPromise = null;
        });

    return inflightLoadPromise;
};

export const useCurrency = () => {
    const { getTranslation } = useTranslation();
    const [currencySettings, setCurrencySettings] = useState(
        () => cachedCurrencySettings || DEFAULT_CURRENCY_SETTINGS
    );

    useEffect(() => {
        let isMounted = true;
        const onUpdate = (next) => {
            if (isMounted) {
                setCurrencySettings((prev) => (areSettingsEqual(prev, next) ? prev : next));
            }
        };
        listeners.add(onUpdate);

        if (cachedCurrencySettings) {
            onUpdate(cachedCurrencySettings);
        }

        loadSharedCurrencySettings().catch((error) => {
            console.log("Error loading currency settings:", error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        });

        return () => {
            isMounted = false;
            listeners.delete(onUpdate);
        };
    }, [getTranslation]);

    const formatPrice = useCallback((price) => {
        if (price === null || price === undefined) {
            return '';
        }

        const { currencySymbol, currencyPosition, thousandSeparator, decimalSeparator, currencyDecimal } = currencySettings;

        let formattedPrice = parseFloat(price).toFixed(currencyDecimal);
        const parts = formattedPrice.split('.');
        parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, thousandSeparator);
        formattedPrice = parts.join(decimalSeparator);

        if (currencyPosition === 'left') return `${currencySymbol}${formattedPrice}`;
        else if (currencyPosition === 'left-space') return `${currencySymbol} ${formattedPrice}`;
        else if (currencyPosition === 'right-space') return `${formattedPrice} ${currencySymbol}`;
        else if (currencyPosition === 'right') return `${formattedPrice}${currencySymbol}`;

        return formattedPrice;
    }, [currencySettings]);

    return {
        currencySettings,
        formatPrice,
    };
};