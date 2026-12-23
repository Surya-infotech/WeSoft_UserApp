import { EventEmitter } from 'expo-modules-core';

if (!global.eventEmitter) {
    global.eventEmitter = new EventEmitter();
}
