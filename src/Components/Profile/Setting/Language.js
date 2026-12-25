import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import {
    LANGUAGE_CODE_STORAGE_KEY,
    LANGUAGE_NAME_STORAGE_KEY,
    useTranslation,
} from '../../../context/translation';
import theme from '../../../styles/theme';
import { showToast } from '../../Custom/Toast';
import { LANGUAGES } from '../../../constants/languages';

const LanguageSettingsScreen = () => {
    const navigation = useNavigation();
    const { getTranslation, setAppLocale, currentLocale } = useTranslation();
    const [selectedLanguageCode, setSelectedLanguageCode] = useState('');
    const [pressedItem, setPressedItem] = useState(null);

    const sortedLanguages = useMemo(() => {
        return [...LANGUAGES].sort((a, b) => a.name.localeCompare(b.name));
    }, []);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation('language'),
            headerTitleStyle: { fontWeight: '700', fontSize: 20 },
            headerTitleAlign: "left",
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, getTranslation]);

    const loadSelectedLanguage = useCallback(async () => {
        try {
            const storedLanguageCode = await AsyncStorage.getItem(LANGUAGE_CODE_STORAGE_KEY);
            if (storedLanguageCode) {
                setSelectedLanguageCode(storedLanguageCode);
            } else {
                setSelectedLanguageCode(currentLocale);
            }
        } catch (error) {
            console.log('Error loading language:', error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        }
    }, [currentLocale, sortedLanguages, getTranslation]);

    useEffect(() => {
        loadSelectedLanguage();
    }, [loadSelectedLanguage]);

    const handleLanguageSelection = async (language) => {
        setSelectedLanguageCode(language.code);
        try {
            await setAppLocale(language.code);
            await AsyncStorage.setItem(LANGUAGE_NAME_STORAGE_KEY, language.name);
            showToast('success', getTranslation('success'), getTranslation('languageschangedsuccessfully'));
            navigation.goBack();
        } catch (error) {
            console.log('Error saving selected language:', error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        }
    };

    const renderLanguageItem = ({ item }) => {
        const isSelected = selectedLanguageCode === item.code;
        const isPressed = pressedItem === item.code;

        return (
            <TouchableOpacity
                style={[styles.languageItem, isSelected && styles.selectedLanguageItem, isPressed && !isSelected && styles.pressedLanguageItem]}
                onPress={() => handleLanguageSelection(item)}
                onPressIn={() => setPressedItem(item.code)}
                onPressOut={() => setPressedItem(null)}
                activeOpacity={0.7}
            >
                <View style={[styles.flagContainer, isSelected && styles.selectedFlagContainer]}>
                    <Text style={styles.flag}>{item.flag}</Text>
                </View>
                <View style={styles.languageTextContainer}>
                    <Text style={[styles.languageName, isSelected && styles.selectedLanguageName]}>
                        {item.name}
                    </Text>
                </View>
                {isSelected && (
                    <View style={styles.checkIconContainer}>
                        <MaterialIcons name="check-circle" size={26} color="#6200EA" />
                    </View>
                )}
            </TouchableOpacity>
        );
    };

    return (
        <SafeAreaView style={styles.safeArea} edges={['bottom']}>
            <FlatList
                data={sortedLanguages}
                keyExtractor={(item) => item.code}
                renderItem={renderLanguageItem}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.listContainer}
                removeClippedSubviews={false}
                initialNumToRender={10}
                maxToRenderPerBatch={10}
                windowSize={10}
            />
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    backButton: { marginRight: 8,
    },
    safeArea: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    listContainer: {
        paddingHorizontal: 16,
        paddingTop: 16,
        paddingBottom: 20,
    },
    languageItem: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'white',
        paddingVertical: 10,
        paddingHorizontal: 10,
        borderRadius: 16,
        marginBottom: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.08,
        shadowRadius: 10,
        elevation: 3,
        borderWidth: 2,
        borderColor: 'transparent',
        overflow: 'visible',
    },
    selectedLanguageItem: {
        backgroundColor: '#EDE5FF',
        borderWidth: 2,
        borderColor: '#6200EA',
        shadowColor: '#6200EA',
        shadowOffset: { width: 0, height: 5 },
        shadowOpacity: 0.2,
        shadowRadius: 15,
        elevation: 6,
    },
    pressedLanguageItem: {
        transform: [{ scale: 0.98 }],
        backgroundColor: '#F9FAFB',
    },
    flagContainer: {
        width: 50,
        height: 50,
        borderRadius: 25,
        backgroundColor: '#F3F4F6',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 14,
    },
    selectedFlagContainer: {
        backgroundColor: '#EDE5FF',
        borderWidth: 2,
        borderColor: '#C8B6FF',
    },
    flag: {
        fontSize: 28,
    },
    languageTextContainer: {
        flex: 1,
        justifyContent: 'center',
    },
    languageName: {
        fontSize: 17,
        fontWeight: '600',
        color: '#1F2937',
    },
    selectedLanguageName: {
        color: '#6200EA',
        fontWeight: '700',
        fontSize: 18,
    },
    checkIconContainer: {
        marginLeft: 8,
    },
});

export default LanguageSettingsScreen;