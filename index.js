import 'react-native-gesture-handler';
import './src/utils/eventEmitter';
import { registerRootComponent } from 'expo';
import { LogBox } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';

import App from './App';

LogBox.ignoreLogs(["defaultProps will be removed from function components"]);

// Prevent the native splash screen from auto-hiding
// We'll hide it manually when our custom splash is ready
SplashScreen.preventAutoHideAsync();

registerRootComponent(App);