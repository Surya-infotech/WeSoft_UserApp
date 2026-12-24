import NetInfo from '@react-native-community/netinfo';
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useEffect, useState } from "react";
import { AppState, StatusBar, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AppToast from "./src/Components/Custom/AppToast";
import ErrorBoundary from "./src/Components/Custom/ErrorBoundary";
import * as SplashScreen from 'expo-splash-screen';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import CartPreviewScreen from "./src/Components/Cart/CartPreviewScreen";
import FloatingCartBar from "./src/Components/Cart/FloatingCartBar";
import NoInternetScreen from "./src/Components/General/NoInternetScreen";
import Notifications from "./src/Components/General/Notifications";
import CustomSplashScreen from "./src/Components/General/SplashScreen";
import BranchSelect from "./src/Components/Home/BranchSelection";
import BranchDetails from "./src/Components/Home/BranchDetails";
import BusinessDetails from "./src/Components/Home/BusinessDetails";
import ComboMealsDetails from "./src/Components/Home/ComboMealsDetails";
import ItemDetails from "./src/Components/Home/ItemDetails";
import UnlimitedMealsDetails from "./src/Components/Home/UnlimitedMealsDetails";
import MenuList from "./src/Components/Home/MenuItemList";
import ShowcaseDetails from "./src/Components/Home/ShowcaseDetails";
import QRScannerScreen from "./src/Components/Home/QRScannerScreen";
import Restaurant_Branch from "./src/Components/Home/RestaurantSelection";
import SearchScreen from "./src/Components/Home/Search";
import OrderDetail from "./src/Components/Order/OrderDetails";
import OrderReviewScreen from "./src/Components/Order/OrderReviewScreen";
import AddManageAddress from "./src/Components/Profile/ManageAddresses/AddManageAddress";
import EditManageAddress from "./src/Components/Profile/ManageAddresses/EditManageAddress";
import ManageAddresses from "./src/Components/Profile/ManageAddresses/ManageAddresses";
import MyReview from "./src/Components/Profile/My Review/MyReview";
import EditProfile from "./src/Components/Profile/Profile";
import AboutUsScreen from "./src/Components/Profile/Setting/AboutUs";
import DateTimeSettings from "./src/Components/Profile/Setting/DateTimeSetting";
import DeleteAccount from "./src/Components/Profile/Setting/DeleteAccount";
import LanguageSettingsScreen from "./src/Components/Profile/Setting/Language";
import PrivacyPolicyScreen from "./src/Components/Profile/Setting/PrivacyPolicy";
import SettingsScreen from "./src/Components/Profile/Setting/Setting";
import CartCheckoutScreen from "./src/Page/Cart/CartCheckoutScreen";
import CartScreen from "./src/Page/Cart/CartScreen";
import HomeScreen from "./src/Page/Home/HomeScreen";
import Order from "./src/Page/Order/OrdersScreen";
import SignIn from "./src/Page/Partials/SignIn";
import Profile from "./src/Page/Profile/ProfileScreen";
import { TranslationProvider, useTranslation } from "./src/context/translation";
import {
  flushPendingLogoutNavigation,
  installGlobalCustomerAuthInterceptor,
  validateCustomerSessionOrLogout,
} from "./src/utils/customerAuthSession";
import { CustomerPushInitializer, navigationRef } from "./src/utils/pushNotifications";
import TableReservation from "./src/Components/Profile/Table Reservation/TableReservation";
import AddTableReservation from "./src/Components/Profile/Table Reservation/AddTableReservation";
import TableReservationDetails from "./src/Components/Profile/Table Reservation/TableReservationDetails";
import MyMembershipsScreen from "./src/Components/Profile/Membership/MyMembershipsScreen";
import MyMembershipDetailsScreen from "./src/Components/Profile/Membership/MyMembershipDetailsScreen";
import MembershipCardScreen from "./src/Components/Profile/Membership/MembershipCardScreen";
import MembershipPlanDetailsScreen from "./src/Components/Profile/Membership/MembershipPlanDetailsScreen";
import RewardsWalletScreen from "./src/Components/Profile/Rewards/RewardsWalletScreen";
import BusinessRewardDetailsScreen from "./src/Components/Profile/Rewards/BusinessRewardDetailsScreen";
import GiftCardsScreen from "./src/Components/Profile/GiftCards/GiftCardsScreen";
import CashbackWalletScreen from "./src/Components/Profile/Cashback/CashbackWalletScreen";
import CashbackWalletDetailsScreen from "./src/Components/Profile/Cashback/CashbackWalletDetailsScreen";
import BuyGiftCardScreen from "./src/Components/Profile/GiftCards/BuyGiftCardScreen";
import GiftCardDetailQrScreen from "./src/Components/Profile/GiftCards/GiftCardDetailQrScreen";

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

installGlobalCustomerAuthInterceptor();

const ToastWrapper = () => <AppToast />;

const BottomTabNavigator = () => {
  const { getTranslation } = useTranslation();

  return (
    <Tab.Navigator screenOptions={{ tabBarActiveTintColor: "#6200EA" }}>
      <Tab.Screen
        name={getTranslation('home')}
        component={HomeScreen}
        options={{ headerShown: true, tabBarIcon: ({ color, size }) => <MaterialIcons name={"home-filled"} size={size} color={color} /> }} />
      <Tab.Screen
        name={getTranslation('order')}
        component={Order}
        options={{ headerShown: true, tabBarIcon: ({ color, size }) => <MaterialIcons name={"receipt-long"} size={size} color={color} /> }} />
      <Tab.Screen
        name={getTranslation('profile')}
        component={Profile}
        options={{ headerShown: true, tabBarIcon: ({ color, size }) => <MaterialIcons name={"person"} size={size} color={color} /> }} />
    </Tab.Navigator>
  );
};

const App = () => {
  const [initialRoute, setInitialRoute] = useState(null);
  const [isConnected, setIsConnected] = useState(true);
  const [isSplashReady, setIsSplashReady] = useState(false);
  const [currentRouteName, setCurrentRouteName] = useState(null);

  useEffect(() => {
    setInitialRoute("MainApp");
    SplashScreen.hideAsync().catch(() => { });
    validateCustomerSessionOrLogout().catch(() => { });
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        validateCustomerSessionOrLogout().catch(() => { });
      }
    });
    return () => subscription?.remove?.();
  }, []);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(state => {
      setIsConnected(state.isConnected);
    });

    return () => unsubscribe();
  }, []);

  const handleRetry = async () => {
    const netInfo = await NetInfo.fetch();
    setIsConnected(netInfo.isConnected);
  };

  const handleSplashFinish = async () => {
    setIsSplashReady(true);
    try {
      await SplashScreen.hideAsync();
    } catch {
      // Ignore errors
    }
  };

  if (initialRoute === null || !isSplashReady) {
    return (
      <GestureHandlerRootView style={styles.appRoot}>
        <CustomSplashScreen onFinish={handleSplashFinish} />
      </GestureHandlerRootView>
    );
  }

  if (!isConnected) {
    return (
      <GestureHandlerRootView style={styles.appRoot}>
        <TranslationProvider>
          <SafeAreaProvider>
            <NoInternetScreen onRetry={handleRetry} />
          </SafeAreaProvider>
        </TranslationProvider>
      </GestureHandlerRootView>
    );
  }

  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={styles.appRoot}>
        <TranslationProvider>
          <SafeAreaProvider>
            <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
            <CustomerPushInitializer />
            <NavigationContainer
              ref={navigationRef}
              onReady={() => {
                flushPendingLogoutNavigation();
                setCurrentRouteName(navigationRef.current?.getCurrentRoute()?.name || null);
              }}
              onStateChange={() => setCurrentRouteName(navigationRef.current?.getCurrentRoute()?.name || null)}
            >
              <Stack.Navigator initialRouteName={initialRoute} screenOptions={{ headerShown: false }}>
                <Stack.Screen name="MainApp" component={BottomTabNavigator} />
                <Stack.Screen name="Cart" component={CartScreen} options={{ headerShown: true }} />
                <Stack.Screen name="SignIn" component={SignIn} />
                <Stack.Screen name="Language" component={LanguageSettingsScreen} options={{ headerShown: true }} />
                <Stack.Screen name="Settings" component={SettingsScreen} options={{ headerShown: true }} />
                <Stack.Screen name="DeleteAccount" component={DeleteAccount} options={{ headerShown: true }} />
                <Stack.Screen name="PrivacyPolicy" component={PrivacyPolicyScreen} options={{ headerShown: true }} />
                <Stack.Screen name="AboutUs" component={AboutUsScreen} options={{ headerShown: true }} />
                <Stack.Screen name="DateTimeSettings" component={DateTimeSettings} options={{ headerShown: true }} />
                <Stack.Screen name="EditProfile" component={EditProfile} options={{ headerShown: true }} />
                <Stack.Screen name="Select Restaurant" component={Restaurant_Branch} options={{ headerShown: true }} />
                <Stack.Screen name="Select Branch" component={BranchSelect} options={{ headerShown: true }} />
                <Stack.Screen name="BusinessDetails" component={BusinessDetails} options={{ headerShown: true }} />
                <Stack.Screen name="BranchDetails" component={BranchDetails} options={{ headerShown: true }} />
                <Stack.Screen name="Search" component={SearchScreen} options={{ headerShown: true }} />
                <Stack.Screen name="QRScanner" component={QRScannerScreen} options={{ headerShown: true, freezeOnBlur: false }} />
                <Stack.Screen name="MenuList" component={MenuList} options={{ headerShown: true }} />
                <Stack.Screen name="ShowcaseDetails" component={ShowcaseDetails} options={{ headerShown: true }} />
                <Stack.Screen name="ComboMealsdetails" component={ComboMealsDetails} options={{ headerShown: true }} />
                <Stack.Screen name="UnlimitedMealsDetails" component={UnlimitedMealsDetails} options={{ headerShown: true }} />
                <Stack.Screen name="ItemDetails" component={ItemDetails} options={{ headerShown: true }} />
                <Stack.Screen name="CartPreview" component={CartPreviewScreen} options={{ headerShown: true }} />
                <Stack.Screen name="CartCheckout" component={CartCheckoutScreen} options={{ headerShown: true }} />
                <Stack.Screen name="OrderDetail" component={OrderDetail} options={{ headerShown: true }} />
                <Stack.Screen name="OrderReview" component={OrderReviewScreen} options={{ headerShown: true }} />
                <Stack.Screen name="MyReview" component={MyReview} options={{ headerShown: true }} />
                <Stack.Screen name="ManageAddresses" component={ManageAddresses} options={{ headerShown: true }} />
                <Stack.Screen name="AddManageAddress" component={AddManageAddress} options={{ headerShown: true }} />
                <Stack.Screen name="EditManageAddress" component={EditManageAddress} options={{ headerShown: true }} />
                <Stack.Screen name="TableReservation" component={TableReservation} options={{ headerShown: true }} />
                <Stack.Screen name="AddTableReservation" component={AddTableReservation} options={{ headerShown: true }} />
                <Stack.Screen name="TableReservationDetails" component={TableReservationDetails} options={{ headerShown: true }} />
                <Stack.Screen name="MyMemberships" component={MyMembershipsScreen} options={{ headerShown: true }} />
                <Stack.Screen name="MyMembershipDetails" component={MyMembershipDetailsScreen} options={{ headerShown: true }} />
                <Stack.Screen name="MembershipCard" component={MembershipCardScreen} options={{ headerShown: true }} />
                <Stack.Screen name="MembershipPlanDetails" component={MembershipPlanDetailsScreen} options={{ headerShown: true }} />
                <Stack.Screen name="RewardsWallet" component={RewardsWalletScreen} options={{ headerShown: true }} />
                <Stack.Screen name="BusinessRewardDetails" component={BusinessRewardDetailsScreen} options={{ headerShown: true }} />
                <Stack.Screen name="GiftCards" component={GiftCardsScreen} options={{ headerShown: true }} />
                <Stack.Screen name="CashbackWallet" component={CashbackWalletScreen} options={{ headerShown: true }} />
                <Stack.Screen name="CashbackWalletDetails" component={CashbackWalletDetailsScreen} options={{ headerShown: true }} />
                <Stack.Screen name="BuyGiftCard" component={BuyGiftCardScreen} options={{ headerShown: true }} />
                <Stack.Screen name="GiftCardDetailQr" component={GiftCardDetailQrScreen} options={{ headerShown: true }} />
                <Stack.Screen name="Notifications" component={Notifications} options={{ headerShown: true }} />
              </Stack.Navigator>
              <FloatingCartBar currentRouteName={currentRouteName} />
              <ToastWrapper />
            </NavigationContainer>
          </SafeAreaProvider>
        </TranslationProvider>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
};

const styles = StyleSheet.create({
  appRoot: {
    flex: 1,
  },
});

export default App;