import AsyncStorage from '@react-native-async-storage/async-storage';
import { clearCart } from './cartService';
import { clearMembershipSessionApp } from './membershipService';
import { clearRewardSessionApp } from './rewardService';
import { clearGiftCardSessionApp } from './giftCardService';
import { clearWalletSessionApp } from './cashbackService';
import { getCustomerToken } from './secureTokenStorage';
import { isWeightedItem, normalizeWeightUnit } from './weightUtils';

const DINE_IN_ORDER_TYPE = 'Dine-in';

export const isDineInOrderType = (orderTypeName) => {
    const raw = typeof orderTypeName === 'string' ? orderTypeName : orderTypeName?.ordertypename;
    return String(raw || '').trim().toLowerCase() === 'dine-in';
};

export const isDeliveryOrderType = (orderTypeName) => orderTypeName === 'Delivery';

export const requiresCheckoutScreen = (orderTypeName) =>
    orderTypeName === 'Pickup' || isDeliveryOrderType(orderTypeName);

export const buildOrderData = async ({
    cartItems,
    overallTotal,
    taxes,
    grandTotal,
    currencySettings,
    orderTypeName,
    paymentMethod,
    locationid,
    billingSummary = null,
    posPayload = null,
    appliedCoupon = null,
    appliedMembership = null,
    removeMembership = false,
    appliedReward = null,
    giftCardWallet = null,
}) => {
    const currency = await AsyncStorage.getItem('selectedBranchcurrency');
    const storedTaxMode = await AsyncStorage.getItem('taxApplicationMode');
    const storedIncTax = await AsyncStorage.getItem('inclusiveTaxIncreasesPrice');
    const storedItemTaxBranch = await AsyncStorage.getItem('itemTaxOverridesBranch');
    const storedItemTaxOT = await AsyncStorage.getItem('itemTaxOverridesOrderType');
    const storedOTTaxBranch = await AsyncStorage.getItem('orderTypeTaxOverridesBranch');

    const decimalPlaces = currencySettings?.currencyDecimal || 2;

    const computedSubtotal = billingSummary?.subtotal !== undefined
        ? parseFloat(billingSummary.subtotal).toFixed(decimalPlaces)
        : parseFloat(overallTotal || 0).toFixed(decimalPlaces);

    const computedGrandTotal = billingSummary?.grandTotal !== undefined
        ? parseFloat(billingSummary.grandTotal).toFixed(decimalPlaces)
        : parseFloat(grandTotal || 0).toFixed(decimalPlaces);

    const computedTaxList = billingSummary?.taxRows?.length > 0
        ? billingSummary.taxRows
        : (taxes || []);

    const computedTotalTax = billingSummary?.totalExclusiveTax !== undefined
        ? parseFloat(billingSummary.totalExclusiveTax).toFixed(decimalPlaces)
        : 0;

    const beforeTaxCharges = billingSummary?.beforeTaxCharges || [];
    const afterTaxCharges = billingSummary?.afterTaxCharges || [];
    const additionalCharges = billingSummary?.additionalCharges || beforeTaxCharges;
    const specialDayCharges = billingSummary?.specialDayCharges || afterTaxCharges;
    const roundoff = billingSummary?.roundoff || { status: false };
    const roundoffAmount = billingSummary?.roundoff?.roundedAmount ?? 0;

    const processedItems = (cartItems || []).map((item) => {
        const itemQuantity = Number(item.quantity || item.qty || 1);
        const itemPrice = Number(item.price || 0);
        const itemRawPrice = Number(item.rawPrice !== undefined ? item.rawPrice : itemPrice);

        const selectedAddons = (item.addons || [])
            .filter((addon) => addon.selected === true || addon.selected === undefined)
            .map((addon) => {
                const addonPrice = Number(addon.price || addon.addonprice || 0);
                const rawAddonId = addon.addonid != null ? addon.addonid : (addon.id != null ? addon.id : undefined);
                return {
                    addonid: rawAddonId != null && !isNaN(Number(rawAddonId)) ? Number(rawAddonId) : rawAddonId,
                    id: rawAddonId,
                    addonname: addon.addonname || addon.name,
                    name: addon.addonname || addon.name,
                    addonprice: addonPrice,
                    price: addonPrice,
                    selected: true,
                };
            });

        const isWeighted = isWeightedItem(item);
        const addonMultiplier = isWeighted ? 1 : itemQuantity;
        const itemAddonsTotal = selectedAddons.reduce((sum, a) => sum + a.addonprice * addonMultiplier, 0);
        const itemAmount = Number((itemPrice * itemQuantity + itemAddonsTotal).toFixed(decimalPlaces));

        const itemTaxList = (item.taxes || [])
            .filter((t) => !t.taxLevel || String(t.taxLevel).toLowerCase() === 'item')
            .map((t) => ({
                taxid: t.taxid != null && !isNaN(Number(t.taxid)) ? Number(t.taxid) : undefined,
                taxname: String(t.taxname || ''),
                taxtype: String(t.taxtype || 'percentage').toLowerCase() === 'fixed' ? 'fixed' : 'percentage',
                taxcomputation: String(t.taxcomputation || 'exclusive').toLowerCase() === 'inclusive' ? 'inclusive' : 'exclusive',
                taxLevel: 'item',
                price: Number(t.price ?? t.rate ?? 0),
                calculatedAmount: Number(t.calculatedAmount ?? t.amount ?? 0),
            }));

        const appliedTaxList = (item.appliedTaxes && item.appliedTaxes.length > 0)
            ? item.appliedTaxes.map((t) => ({
                taxid: t.taxid != null && !isNaN(Number(t.taxid)) ? Number(t.taxid) : undefined,
                taxname: String(t.taxname || ''),
                taxtype: String(t.taxtype || 'percentage').toLowerCase() === 'fixed' ? 'fixed' : 'percentage',
                taxcomputation: String(t.taxcomputation || 'exclusive').toLowerCase() === 'inclusive' ? 'inclusive' : 'exclusive',
                taxLevel: ['branch', 'ordertype', 'item'].includes(String(t.taxLevel || '').toLowerCase()) ? String(t.taxLevel).toLowerCase() : 'item',
                price: Number(t.price ?? t.rate ?? 0),
                calculatedAmount: Number(t.calculatedAmount ?? t.amount ?? 0),
            }))
            : itemTaxList;

        const rawBundleItems = Array.isArray(item.bundleItems) && item.bundleItems.length > 0
            ? item.bundleItems
            : (Array.isArray(item.bundleitems) && item.bundleitems.length > 0
                ? item.bundleitems
                : (Array.isArray(item.items) && item.items.length > 0 ? item.items : []));

        const isDealItem = Boolean(
            item.isDeal ||
            item.isdeal ||
            item.dealsbundlesid ||
            item.dealsBundlesId ||
            item.bundletype ||
            item.bundleType ||
            item.isUnlimited ||
            rawBundleItems.length > 0
        );

        const dealIdNum = item.dealsbundlesid != null && !isNaN(Number(item.dealsbundlesid))
            ? Number(item.dealsbundlesid)
            : (item.dealsBundlesId != null && !isNaN(Number(item.dealsBundlesId)) ? Number(item.dealsBundlesId) : null);

        const resolvedItemId = item.itemid != null ? item.itemid : (item.itemId || item.id || item._id);
        const finalItemId = isDealItem
            ? (dealIdNum != null ? dealIdNum : (resolvedItemId != null && !isNaN(Number(resolvedItemId)) ? Number(resolvedItemId) : resolvedItemId))
            : (resolvedItemId != null && !isNaN(Number(resolvedItemId)) ? Number(resolvedItemId) : resolvedItemId);

        const mappedBundleItems = rawBundleItems.map((bi) => ({
            itemid: bi.itemid != null && !isNaN(Number(bi.itemid)) ? Number(bi.itemid) : bi.itemid,
            itemname: bi.itemname || bi.name || '',
            quantity: bi.quantity ?? bi.qty ?? 1,
            qty: bi.quantity ?? bi.qty ?? 1,
            isunlimited: Boolean(bi.isunlimited ?? bi.isUnlimited),
        }));

        const resolvedBundleType = item.bundletype ||
            item.bundleType ||
            (isDealItem ? (item.isUnlimited || mappedBundleItems.some(bi => bi.isunlimited) ? 'Unlimited' : 'Combo') : null);

        return {
            ...item,
            cartItemId: item.cartItemId,
            itemid: finalItemId,
            itemId: finalItemId,
            id: finalItemId,
            name: item.name || item.itemname,
            itemname: item.name || item.itemname,
            quantity: itemQuantity,
            qty: itemQuantity,
            pricingMode: isWeighted ? 'weight' : 'fixed',
            weightUnit: normalizeWeightUnit(item.weightUnit),
            price: itemPrice,
            rawPrice: itemRawPrice,
            amount: itemAmount,
            addons: selectedAddons,
            taxes: itemTaxList,
            appliedTaxes: appliedTaxList,
            itemtype: item.itemtype || (item.isVeg ? 'Veg' : 'Non-Veg'),
            specialInstructions: item.specialInstructions || '',
            isDeal: isDealItem,
            dealsbundlesid: dealIdNum,
            bundletype: resolvedBundleType,
            bundleItems: mappedBundleItems,
        };
    });

    const isDineIn = isDineInOrderType(orderTypeName);
    const resolvedCoupon = isDineIn ? null : (appliedCoupon || billingSummary?.coupon || null);
    const resolvedMembership = isDineIn
        ? null
        : (appliedMembership?.membership || (appliedMembership?.memberCode ? appliedMembership : null) || billingSummary?.membership || null);
    const orderData = {
        items: processedItems,
        subtotal: computedSubtotal,
        subtotalprice: computedSubtotal,
        discountAmount: isDineIn ? 0 : Number(billingSummary?.discountAmount ?? resolvedCoupon?.discountamount ?? 0),
        coupon: resolvedCoupon,
        ...(resolvedCoupon?.couponcode ? { couponcode: resolvedCoupon.couponcode, couponCode: resolvedCoupon.couponcode } : {}),
        membershipDiscountAmount: isDineIn
            ? 0
            : Number(billingSummary?.membershipDiscountAmount ?? appliedMembership?.membershipDiscountAmount ?? 0),
        ...(resolvedMembership?.memberCode ? { memberCode: resolvedMembership.memberCode, membershipId: resolvedMembership.membershipid } : {}),
        removeMembership: Boolean(removeMembership || isDineIn),
        loyaltyPointsDiscount: isDineIn ? 0 : Number(billingSummary?.loyaltyPointsDiscount ?? 0),
        pointsToRedeem:
            !isDineIn && !billingSummary?.loyaltyBlocked && appliedReward?.valid
                ? Number(appliedReward.pointsToRedeem || 0)
                : 0,
        giftCards: !isDineIn && Array.isArray(giftCardWallet?.appliedGiftCards)
            ? giftCardWallet.appliedGiftCards
                .filter((c) => Number(c.amount || 0) > 0)
                .map((c) => ({
                    giftCardId: c.giftCardId,
                    code: c.code,
                    qrToken: c.qrToken,
                    pin: c.pin,
                    amount: Number(c.amount || 0),
                }))
            : [],
        walletAmount: !isDineIn && Number(giftCardWallet?.walletAmountUsed || 0) > 0 ? Number(giftCardWallet.walletAmountUsed) : 0,
        channel: 'user_app',
        beforeTaxCharges,
        taxes: computedTaxList,
        branchTaxes: (computedTaxList || []).filter(t => t.taxLevel === 'branch' && t.taxname),
        orderTypeTaxes: (computedTaxList || []).filter(t => t.taxLevel === 'ordertype' && t.taxname),
        itemTaxes: (computedTaxList || []).filter(t => t.taxLevel === 'item' && t.taxname),
        totalExclusiveTax: computedTotalTax,
        totaltax: computedTotalTax,
        afterTaxCharges,
        additionalCharges,
        specialDayCharges,
        additional_charges: additionalCharges,
        special_charges: specialDayCharges,
        specialdaycharges: specialDayCharges,
        roundoff,
        roundoffAmount,
        grandTotal: computedGrandTotal,
        totalprice: computedGrandTotal,
        currencySymbol: currencySettings?.currencySymbol || '',
        currency,
        ordertype: orderTypeName || null,
        taxApplicationMode: posPayload?.taxApplicationMode || storedTaxMode || 'apply_all',
        inclusiveTaxIncreasesPrice: posPayload?.inclusiveTaxIncreasesPrice !== undefined ? Boolean(posPayload.inclusiveTaxIncreasesPrice) : storedIncTax === 'true',
        itemTaxOverridesBranch: posPayload?.itemTaxOverridesBranch !== undefined ? Boolean(posPayload.itemTaxOverridesBranch) : storedItemTaxBranch === 'true',
        itemTaxOverridesOrderType: posPayload?.itemTaxOverridesOrderType !== undefined ? Boolean(posPayload.itemTaxOverridesOrderType) : storedItemTaxOT === 'true',
        orderTypeTaxOverridesBranch: posPayload?.orderTypeTaxOverridesBranch !== undefined ? Boolean(posPayload.orderTypeTaxOverridesBranch) : storedOTTaxBranch === 'true',
    };

    if (isDineInOrderType(orderTypeName)) {
        orderData.tableid = await AsyncStorage.getItem('selectedTableId');
    }

    if (orderTypeName && orderTypeName !== DINE_IN_ORDER_TYPE && paymentMethod) {
        orderData.paymentmethod = paymentMethod;
    }

    if (isDeliveryOrderType(orderTypeName) && locationid != null && locationid !== '') {
        orderData.locationid = locationid;
    }

    return orderData;
};

const canUpdateExistingOrder = (orderNo, orderTypeName) =>
    Boolean(orderNo && orderTypeName === DINE_IN_ORDER_TYPE);

export const submitOrder = async ({
    orderData,
    orderNo,
    orderTypeName,
    backendUrl,
}) => {
    const [customerid, customerToken, selectedBranchid] = await Promise.all([
        AsyncStorage.getItem('customerid'),
        getCustomerToken(),
        AsyncStorage.getItem('selectedBranchid'),
    ]);

    const isUpdate = canUpdateExistingOrder(orderNo, orderTypeName);

    if (!customerToken || !customerid || customerid === 'null' || customerid === 'undefined') {
        return {
            response: { ok: false, status: 401 },
            data: { requiresAuth: true, messageKey: 'pleasesignin' },
            isUpdate,
        };
    }

    if (isDineInOrderType(orderTypeName) && !orderData?.tableid) {
        return {
            response: { ok: false, status: 400 },
            data: { messageKey: 'tablenotfoundpleasescanthetableqrcode' },
            isUpdate,
        };
    }

    const url = isUpdate
        ? `${backendUrl}/Customer/Order/UpdateOrder/${customerid}/${selectedBranchid}/${orderNo}`
        : `${backendUrl}/Customer/Order/AddOrder/${customerid}/${selectedBranchid}`;

    const method = isUpdate ? 'PUT' : 'POST';

    const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
        body: JSON.stringify(orderData),
    });

    const data = await response.json();
    return { response, data, isUpdate };
};

export const fetchActivePaymentGateways = async ({ backendUrl, branchId }) => {
    const selectedBranchid = branchId || (await AsyncStorage.getItem('selectedBranchid'));
    if (!selectedBranchid) {
        return { onlineEnabled: false, gateways: [] };
    }
    const response = await fetch(
        `${backendUrl}/Customer/Home/GetActivePaymentGateways/${selectedBranchid}`,
        {
            method: 'GET',
            headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
        }
    );
    const data = await response.json().catch(() => ({}));
    return { response, data };
};

const generatePaymentIdempotencyKey = () =>
    `app_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

export const createOrderPaymentSession = async ({ backendUrl, orderData, provider, idempotencyKey }) => {
    const [customerid, customerToken, bIdPrimary, bIdObj] = await Promise.all([
        AsyncStorage.getItem('customerid'),
        getCustomerToken(),
        AsyncStorage.getItem('selectedBranchid'),
        AsyncStorage.getItem('selectedBranchId'),
    ]);
    const selectedBranchid = bIdPrimary || bIdObj;
    if (!customerToken || !customerid || customerid === 'null' || customerid === 'undefined') {
        return {
            response: { ok: false, status: 401 },
            data: { requiresAuth: true, messageKey: 'pleasesignin' },
            branchId: selectedBranchid,
        };
    }
    const resolvedIdempotencyKey = String(idempotencyKey || generatePaymentIdempotencyKey()).trim();
    const response = await fetch(
        `${backendUrl}/Customer/Order/CreatePaymentSession/${customerid}/${selectedBranchid}`,
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
            body: JSON.stringify({
                ...(orderData || {}),
                provider,
                platform: 'app',
                idempotencyKey: resolvedIdempotencyKey,
            }),
        }
    );
    const data = await response.json().catch(() => ({}));
    return { response, data, branchId: selectedBranchid };
};

export const verifyOrderPaymentAndComplete = async ({
    backendUrl,
    branchId,
    transactionRef,
    verificationPayload,
}) => {
    const selectedBranchid = branchId || (await AsyncStorage.getItem('selectedBranchid'));
    const response = await fetch(`${backendUrl}/Customer/Order/VerifyPaymentAndComplete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
        body: JSON.stringify({
            branchid: selectedBranchid,
            transactionRef,
            verificationPayload: verificationPayload || {},
        }),
    });
    const data = await response.json().catch(() => ({}));
    return { response, data };
};

export const clearOrderSessionAfterSuccess = async () => {
    try {
        await AsyncStorage.multiRemove([
            'currentOrderNo',
            'currentOrderId',
            'orderType',
            'selectedTableId',
            'selectedTableNo',
            'appliedCoupon',
        ]);
    } catch {
        await Promise.all([
            AsyncStorage.removeItem('currentOrderNo').catch(() => { }),
            AsyncStorage.removeItem('currentOrderId').catch(() => { }),
            AsyncStorage.removeItem('orderType').catch(() => { }),
            AsyncStorage.removeItem('selectedTableId').catch(() => { }),
            AsyncStorage.removeItem('selectedTableNo').catch(() => { }),
            AsyncStorage.removeItem('appliedCoupon').catch(() => { }),
        ]);
    }
    await clearMembershipSessionApp();
    await clearRewardSessionApp();
    await clearGiftCardSessionApp();
    await clearWalletSessionApp();
    await clearCart({ eventEmitter: global.eventEmitter });
};