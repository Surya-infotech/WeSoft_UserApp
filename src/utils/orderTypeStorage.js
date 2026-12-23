import {
    BACKEND_ORDER_TYPE_NAMES,
    evaluateBranchOperatingHours,
    getAvailableOrderTypes,
} from './operatingHoursHelper';

export { evaluateBranchOperatingHours, getAvailableOrderTypes };

/** Returns enabled order types whose ordertypename matches the supported list exactly. */
export const getAllowedOrderTypes = (orderTypes) => {
    if (!Array.isArray(orderTypes)) return [];
    return orderTypes.filter(
        (orderType) =>
            orderType &&
            (orderType.isEnabled === true || orderType.isEnabled === 'true') &&
            BACKEND_ORDER_TYPE_NAMES.includes(orderType.ordertypename),
    );
};