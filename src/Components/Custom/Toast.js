import { DeviceEventEmitter } from 'react-native';
import AppToast, { SHOW_TOAST_EVENT } from './AppToast';

export const showToast = (type, title, message, duration = 4500) => {
    DeviceEventEmitter.emit(SHOW_TOAST_EVENT, {
        type: type || 'info',
        title: title || '',
        message: message || '',
        duration,
        timestamp: Date.now(),
    });
};

export default AppToast;