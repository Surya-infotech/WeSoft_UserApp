import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import nl from '../Translations/Dutch';
import en from '../Translations/English';
import fr from '../Translations/French';
import de from '../Translations/German';
import el from '../Translations/Greek';
import it from '../Translations/Italian';
import ru from '../Translations/Russian';
import es from '../Translations/Spanish';
import pt from '../Translations/Portuguese';
import ptBR from '../Translations/PortugueseBrazil';
import pl from '../Translations/Polish';
import ar from '../Translations/Arabic';
import az from '../Translations/Azerbaijani';
import zhCN from '../Translations/ChineseSimplified';
import zhTW from '../Translations/ChineseTraditional';
import fa from '../Translations/Farsi';
import et from '../Translations/Estonian';
import tr from '../Translations/Turkish';
import ro from '../Translations/Romanian';

const translations = {
    en,
    es,
    fr,
    el,
    de,
    nl,
    it,
    ru,
    pt,
    'pt-BR': ptBR,
    pl,
    ar,
    az,
    'zh-CN': zhCN,
    'zh-TW': zhTW,
    fa,
    et,
    tr,
    ro,
};

const applyParams = (text, params = {}) => {
    let translatedText = text;
    for (const paramKey in params) {
        const placeholder = new RegExp(`\\$\\{${paramKey}\\}`, 'g');
        translatedText = translatedText.replace(placeholder, params[paramKey]);
    }
    return translatedText;
};

export const translateByLocale = (locale, key, params = {}) => {
    if (!key) return '';
    const lang = translations[locale] ? locale : 'en';
    const translation = translations[lang]?.[key] ??
        (typeof key === 'string' ? translations[lang]?.[key.toLowerCase()] : undefined) ??
        (lang !== 'en' ? (translations['en']?.[key] ?? (typeof key === 'string' ? translations['en']?.[key.toLowerCase()] : undefined)) : undefined);
    if (!translation) {
        console.log(`Translation key "${key}" not found in locale "${lang}"`);
        return key;
    }
    return applyParams(translation, params);
};

export const LANGUAGE_CODE_STORAGE_KEY = 'wesoftuserlanguagecode';
export const LANGUAGE_NAME_STORAGE_KEY = 'wesoftuserlanguage';

// Create Translation Context
const TranslationContext = createContext();

export const TranslationProvider = ({ children }) => {
    const [currentLocale, setCurrentLocale] = useState('en');

    useEffect(() => {
        loadStoredLocale();
    }, []);

    const loadStoredLocale = async () => {
        try {
            const storedLanguageCode = await AsyncStorage.getItem(LANGUAGE_CODE_STORAGE_KEY);
            if (storedLanguageCode && translations[storedLanguageCode]) {
                setCurrentLocale(storedLanguageCode);
            }
        } catch (error) {
            console.log('Error loading stored language:', error);
        }
    };

    const setAppLocale = useCallback(async (locale) => {
        if (translations[locale]) {
            setCurrentLocale(locale);
            await AsyncStorage.setItem(LANGUAGE_CODE_STORAGE_KEY, locale);
        } else console.log(`Locale "${locale}" not supported.`);
    }, []);

    const getTranslation = useCallback(
        (key, params = {}) => translateByLocale(currentLocale, key, params),
        [currentLocale]
    );

    const contextValue = useMemo(() => ({
        currentLocale,
        setAppLocale,
        getTranslation
    }), [currentLocale, setAppLocale, getTranslation]);

    return (
        <TranslationContext.Provider value={contextValue}>
            {children}
        </TranslationContext.Provider>
    );
};

export const useTranslation = () => {
    const context = useContext(TranslationContext);
    if (!context) {
        console.log(`useTranslation must be used within a TranslationProvider"`);
    }
    return context;
};