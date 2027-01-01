const LANGUAGES = [
    { code: 'en', name: 'English', flag: '🇺🇸' },
    { code: 'ar', name: 'Arabic', flag: '🇸🇦' },
    { code: 'az', name: 'Azerbaijani', flag: '🇦🇿' },
    { code: 'zh-CN', name: 'Chinese (S)', flag: '🇨🇳' },
    { code: 'zh-TW', name: 'Chinese (T)', flag: '🇹🇼' },
    { code: 'es', name: 'Spanish', flag: '🇪🇸' },
    { code: 'et', name: 'Estonian', flag: '🇪🇪' },
    { code: 'fa', name: 'Farsi', flag: '🇮🇷' },
    { code: 'fr', name: 'French', flag: '🇫🇷' },
    { code: 'el', name: 'Greek', flag: '🇬🇷' },
    { code: 'de', name: 'German', flag: '🇩🇪' },
    { code: 'nl', name: 'Dutch', flag: '🇳🇱' },
    { code: 'it', name: 'Italian', flag: '🇮🇹' },
    { code: 'ru', name: 'Russian', flag: '🇷🇺' },
    { code: 'pt', name: 'Portuguese', flag: '🇵🇹' },
    { code: 'pt-BR', name: 'Portuguese (Brazil)', flag: '🇧🇷' },
    { code: 'pl', name: 'Polish', flag: '🇵🇱' },
    { code: 'ro', name: 'Romanian', flag: '🇷🇴' },
    { code: 'tr', name: 'Turkish', flag: '🇹🇷' },
];

const getLanguageByCode = (code) => LANGUAGES.find((language) => language.code === code);

const getLanguageFlag = (code) => getLanguageByCode(code)?.flag;

export { LANGUAGES, getLanguageFlag };