import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { useCallback, useLayoutEffect } from "react";
import { StyleSheet, View } from "react-native";
import OrderList from "../../Components/Order/OrderList";
import { useTranslation } from "../../context/translation";
import theme from "../../styles/theme";
import { getCustomerToken } from "../../utils/secureTokenStorage";

const OrderScreen = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();

    useFocusEffect(
        useCallback(() => {
            const checkAuth = async () => {
                const customerToken = await getCustomerToken();
                if (!customerToken) {
                    navigation.replace('SignIn');
                }
            };

            checkAuth();
        }, [navigation])
    );

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation("order"),
            headerTitleStyle: { fontWeight: '700', fontSize: 20, },
        });
    }, [navigation]);

    return (
        <View style={styles.screenContainer}>
            <OrderList />
        </View>
    );
};

const styles = StyleSheet.create({
    screenContainer: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
});

export default OrderScreen;