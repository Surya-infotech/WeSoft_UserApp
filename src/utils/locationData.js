import { City, Country, State } from 'country-state-city';

const sortByLabel = (a, b) => a.label.localeCompare(b.label);

const normalizeLocationText = (value) =>
    (value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();

/** Unwrap common API response shapes for a single address record. */
export const parseAddressResponse = (raw) => {
    if (!raw || typeof raw !== 'object') return null;
    if (raw.address && typeof raw.address === 'object' && !Array.isArray(raw.address)) {
        return raw.address;
    }
    if (raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data)) {
        return raw.data;
    }
    return raw;
};

/** Ensure dropdown data includes a saved value from the API when missing in the package list. */
export const withSavedLocationOption = (options, savedValue, savedLabel) => {
    if (!savedValue && !savedLabel) return options;
    const value = savedValue || savedLabel;
    const label = savedLabel || savedValue;
    if (options.some((o) => o.value === value || o.label === label)) return options;
    return [{ label, value }, ...options];
};

export const getCountryOptions = () =>
    Country.getAllCountries()
        .map((country) => ({
            label: country.name,
            value: country.isoCode,
            isoCode: country.isoCode,
        }))
        .sort(sortByLabel);

export const getStateOptions = (countryCode) => {
    if (!countryCode) return [];
    return State.getStatesOfCountry(countryCode)
        .map((state) => ({
            label: state.name,
            value: state.isoCode,
            isoCode: state.isoCode,
            countryCode: state.countryCode,
        }))
        .sort(sortByLabel);
};

export const getCityOptions = (countryCode, stateCode) => {
    if (!countryCode || !stateCode) return [];
    return City.getCitiesOfState(countryCode, stateCode)
        .map((city) => ({
            label: city.name,
            value: city.name,
        }))
        .sort(sortByLabel);
};

/** Resolve stored country id (ISO or legacy name) to ISO code for dropdowns. */
export const resolveCountryCode = (countryid, countryname) => {
    const countries = Country.getAllCountries();
    const byCode = countries.find((c) => c.isoCode === countryid);
    if (byCode) return byCode.isoCode;
    const byName = countries.find(
        (c) =>
            c.name === countryname ||
            c.name === countryid ||
            normalizeLocationText(c.name) === normalizeLocationText(countryname)
    );
    return byName?.isoCode || null;
};

/** Resolve stored state id (ISO or legacy name) to ISO code for dropdowns. */
export const resolveStateCode = (countryCode, stateid, statename) => {
    if (!countryCode) return null;
    const states = State.getStatesOfCountry(countryCode);
    const byCode = states.find((s) => s.isoCode === stateid);
    if (byCode) return byCode.isoCode;
    const byName = states.find(
        (s) =>
            s.name === statename ||
            s.name === stateid ||
            normalizeLocationText(s.name) === normalizeLocationText(statename)
    );
    return byName?.isoCode || null;
};

/** Resolve stored city name to a dropdown value (exact, normalized, or API fallback). */
export const resolveCityValue = (countryCode, stateCode, cityName) => {
    if (!cityName) return null;
    if (!countryCode || !stateCode) return cityName;

    const options = getCityOptions(countryCode, stateCode);
    const exact = options.find(
        (c) => c.value === cityName || c.label === cityName
    );
    if (exact) return exact.value;

    const normalized = normalizeLocationText(cityName);
    const fuzzy = options.find(
        (c) => normalizeLocationText(c.value) === normalized
    );
    return fuzzy?.value ?? cityName;
};

export const buildAddressLocationPayload = ({
    countryCode,
    stateCode,
    cityName,
    countryName,
    stateName,
}) => ({
    country: countryName || (countryCode ? Country.getCountryByCode(countryCode)?.name || '' : ''),
    state: stateName || (countryCode && stateCode ? State.getStateByCodeAndCountry(stateCode, countryCode)?.name || '' : ''),
    city: cityName,
});