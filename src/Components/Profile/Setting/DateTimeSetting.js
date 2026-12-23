import { MaterialIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import Constants from "expo-constants";
import moment from 'moment-timezone';
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Dropdown } from 'react-native-element-dropdown';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '../../../context/translation';
import theme from '../../../styles/theme';
import LoadingModal from "../../Custom/LoadingModal";
import { showToast } from "../../Custom/Toast";
import CustomInput from '../../Custom/CustomInput';
import CustomButton from '../../Custom/CustomButton';

const renderDropdownArrow = (visible) => (
    <MaterialIcons
        name={visible ? 'keyboard-arrow-up' : 'keyboard-arrow-down'}
        size={24}
        color={theme.colors.textTertiary}
    />
);

const DateTimeSettings = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const [dateFormat, setDateFormat] = useState('DD/MM/YYYY');
    const [timeFormat, setTimeFormat] = useState('hh:mm A');
    const [timeZone, setTimeZone] = useState('Asia/Kolkata');
    const [timeZones, setTimeZones] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const insets = useSafeAreaInsets();

    const dropdownProps = useMemo(
        () => ({
            placeholderStyle: styles.placeholderStyle,
            selectedTextStyle: styles.selectedTextStyle,
            renderRightIcon: renderDropdownArrow,
            maxHeight: 300,
            labelField: 'label',
            valueField: 'value',
            autoScroll: false,
        }),
        []
    );

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation("datetime"),
            headerTitleAlign: "left",
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation]);

    useEffect(() => {
        const initializeSettings = async () => {
            setIsLoading(true);

            const allTimeZones = moment.tz.names();
            const timeZoneOptions = allTimeZones.map(tz => ({ label: tz, value: tz, }));
            setTimeZones(timeZoneOptions);

            const customerid = await AsyncStorage.getItem("customerid");
            if (!customerid) {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                setIsLoading(false);
                return;
            }

            try {
                const response = await fetch(`${BACKEND_URL}/Customer/Setting/GetDateTime/${customerid}`, {
                    method: 'GET',
                    headers: { 'Content-Type': 'application/json', "x-user": "customer" },
                });
                const settings = await response.json();
                if (response.ok) {
                    setDateFormat(settings.dateformat);
                    setTimeFormat(settings.timeformat);
                    setTimeZone(settings.timezone);
                } else {
                    showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                }
            } catch {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            } finally {
                setIsLoading(false);
            }
        };

        initializeSettings();
    }, []);

    const dateFormats = [
        { label: 'MM/DD/YYYY', value: 'MM/DD/YYYY' },
        { label: 'DD/MM/YYYY', value: 'DD/MM/YYYY' },
        { label: 'YYYY-MM-DD', value: 'YYYY-MM-DD' },
        { label: 'MMM DD, YYYY', value: 'MMM DD, YYYY' },
    ];

    const timeFormats = [
        { label: 'hh:mm:ss A', value: 'hh:mm:ss A' },
        { label: 'HH:mm:ss', value: 'HH:mm:ss' },
        { label: 'hh:mm A', value: 'hh:mm A' },
        { label: 'HH:mm', value: 'HH:mm' },
    ];

    const handleSave = async () => {
        setIsSaving(true);
        try {
            const customerid = await AsyncStorage.getItem("customerid");
            if (!customerid) {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                setIsSaving(false);
                return;
            }

            const dateTimeData = { dateformat: dateFormat, timeformat: timeFormat, timezone: timeZone };

            const response = await fetch(`${BACKEND_URL}/Customer/Setting/EditDateTime/${customerid}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', "x-user": "customer" },
                body: JSON.stringify(dateTimeData),
            });
            const data = await response.json();

            if (!response.ok) {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            } else {
                showToast('success', getTranslation('success'), getTranslation('datetimesettingsavedsuccesfully'));
                await AsyncStorage.setItem('DateFormat', data.updatedDateTime.dateformat);
                await AsyncStorage.setItem('TimeFormat', data.updatedDateTime.timeformat);
                await AsyncStorage.setItem('TimeZone', data.updatedDateTime.timezone);
                navigation.goBack();
            }

        } catch (error) {
            console.log('Error saving date & time settings:', error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <View style={styles.pageContainer}>
            <ScrollView style={styles.scrollContainer} contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}>
                <View style={styles.content}>
                    <CustomInput
                        label={getTranslation("dateformat")}
                        renderCustomInput={() => (
                            <Dropdown
                                {...dropdownProps}
                                style={styles.dropdownElement}
                                data={dateFormats}
                                value={dateFormat}
                                onChange={(item) => setDateFormat(item.value)}
                            />
                        )}
                    />

                    <CustomInput
                        label={getTranslation("timeformat")}
                        renderCustomInput={() => (
                            <Dropdown
                                {...dropdownProps}
                                style={styles.dropdownElement}
                                data={timeFormats}
                                value={timeFormat}
                                onChange={(item) => setTimeFormat(item.value)}
                            />
                        )}
                    />

                    <CustomInput
                        label={getTranslation("timezone")}
                        renderCustomInput={() => (
                            <Dropdown
                                {...dropdownProps}
                                style={styles.dropdownElement}
                                data={timeZones}
                                search
                                searchPlaceholder={getTranslation("searchtimezone")}
                                value={timeZone}
                                placeholder={getTranslation("selecttimezone")}
                                onChange={(item) => setTimeZone(item.value)}
                            />
                        )}
                    />

                    <CustomButton
                        title={getTranslation("update")}
                        onPress={handleSave}
                    />
                </View>
            </ScrollView>

            <LoadingModal visible={isLoading} loadingText={getTranslation("loading")} />
            <LoadingModal visible={isSaving} loadingText={getTranslation("updatingdatetime")} />
        </View>
    );
};

const styles = StyleSheet.create({
    pageContainer: {
        flex: 1,
        backgroundColor: '#fff',
    },
    scrollContainer: {
        flex: 1,
    },
    backButton: { marginRight: 8,
    },
    content: {
        flex: 1,
        padding: 20,
    },
    dropdownElement: {
        flex: 1,
        height: '100%',
    },
    placeholderStyle: {
        fontSize: 16,
        color: '#888',
    },
    selectedTextStyle: {
        fontSize: 16,
        color: '#333',
    },
});

export default DateTimeSettings;