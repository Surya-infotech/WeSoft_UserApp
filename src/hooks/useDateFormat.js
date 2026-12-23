import AsyncStorage from '@react-native-async-storage/async-storage';
import moment from 'moment-timezone';
import { useCallback, useEffect, useState } from 'react';
import { showToast } from '../Components/Custom/Toast';
import { useTranslation } from '../context/translation';

const normalizeDateFormatTokens = (fmt) => {
    if (!fmt || typeof fmt !== 'string') return 'DD/MM/YYYY';
    return fmt.trim().replace(/yyyy/g, 'YYYY').replace(/yy/g, 'YY').replace(/dd/g, 'DD') || 'DD/MM/YYYY';
};

export const useDateFormat = () => {
    const { getTranslation } = useTranslation();
    const [dateFormat, setDateFormat] = useState('DD/MM/YYYY');
    const [timeFormat, setTimeFormat] = useState('hh:mm A');
    const [timeZone, setTimeZone] = useState('Asia/Kolkata');

    const getFormatSettings = useCallback(async () => {
        try {
            const storedDateFormat = await AsyncStorage.getItem('DateFormat');
            const storedTimeFormat = await AsyncStorage.getItem('TimeFormat');
            const storedTimeZone = await AsyncStorage.getItem('TimeZone');

            setDateFormat(storedDateFormat || 'DD/MM/YYYY');
            setTimeFormat(storedTimeFormat || 'hh:mm A');
            setTimeZone(storedTimeZone || 'Asia/Kolkata');
        } catch (error) {
            console.log("Error fetching date/time format settings:", error);
            setDateFormat('DD/MM/YYYY');
            setTimeFormat('hh:mm A');
            setTimeZone('Asia/Kolkata');
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        }
    }, [getTranslation]);

    const formatOrderDate = useCallback((dateString, overrideSettings = null) => {
        if (!dateString) return '';
        const dFmt = normalizeDateFormatTokens(overrideSettings?.dateformat || overrideSettings?.dateFormat || dateFormat);
        const tFmt = overrideSettings?.timeformat || overrideSettings?.timeFormat || timeFormat;
        const tz = overrideSettings?.timezone || overrideSettings?.timeZone || timeZone;
        const combinedFormat = `${dFmt} ${tFmt}`;
        try {
            const parsed = moment(dateString);
            if (!parsed.isValid()) return String(dateString);
            return moment.tz.zone(tz) ? parsed.tz(tz).format(combinedFormat) : parsed.format(combinedFormat);
        } catch {
            return String(dateString);
        }
    }, [dateFormat, timeFormat, timeZone]);

    const formatDateOnly = useCallback((dateString, overrideSettings = null) => {
        if (!dateString) return '';
        const dFmt = normalizeDateFormatTokens(overrideSettings?.dateformat || overrideSettings?.dateFormat || dateFormat);
        const tz = overrideSettings?.timezone || overrideSettings?.timeZone || timeZone;
        try {
            const parsed = moment(dateString);
            if (!parsed.isValid()) return String(dateString);
            return moment.tz.zone(tz) ? parsed.tz(tz).format(dFmt) : parsed.format(dFmt);
        } catch {
            return String(dateString);
        }
    }, [dateFormat, timeZone]);

    useEffect(() => {
        getFormatSettings();
    }, [getFormatSettings]);

    return { dateFormat, timeFormat, timeZone, formatOrderDate, formatDateOnly, refreshFormatSettings: getFormatSettings };
};