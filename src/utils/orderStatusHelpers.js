export const getOrderStatusColor = (status) => {
    switch (status) {
        case 'Completed': return 'green';
        case 'Pending': return 'red';
        case 'Confirmed': return '#009688';
        case 'Processing': return 'purple';
        case 'Cancelled': return 'grey';
        case 'Items Added': return '#009688';
        case 'Items Added by Waiter': return '#009688';
        case 'Preparing': return '#FF9800';
        case 'Driver Assigned': return '#9C27B0';
        case 'On the Way': return '#2196F3';
        case 'Delivered': return '#4CAF50';
        case 'Payment Confirmed': return '#4CAF50';
        case 'Split Tender Applied (Cash Due at Counter)':
        case 'Benefits Applied (Cash Due at Counter)':
            return '#FF9800';
        default: return 'orange';
    }
};

export const getOrderStatusIcon = (status) => {
    switch (status) {
        case 'Completed': return 'check-circle';
        case 'Pending': return 'access-time';
        case 'Confirmed': return 'check-circle';
        case 'Processing': return 'settings';
        case 'Cancelled': return 'cancel';
        case 'Items Added': return 'check-circle'
        case 'Items Added by Waiter': return 'playlist-add';
        case 'Preparing': return 'soup-kitchen';
        case 'Driver Assigned': return 'assignment-ind';
        case 'On the Way': return 'delivery-dining';
        case 'Delivered': return 'check-circle';
        default: return 'access-time';
    }
};

export const getPaymentStatusColor = (status) => {
    switch (status) {
        case 'Paid': return '#4CAF50';
        case 'UnPaid': return '#F44336';
        case 'Refunded': return '#8B5CF6';
        case 'Void': return '#64748B';
        default: return '#757575';
    }
};

export const getItemStatusColor = (status) => {
    switch (status) {
        case 'Completed': return 'green';
        case 'Pending': return '#F44336';
        case 'Cancelled': return '#E53935';
        case 'Assigned': return '#8A2BE2';
        case 'Preparing': return '#FFC107';
        case 'Ready to Serve': return '#4CAF50';
        default: return 'gray';
    }
};

export const getOrderTypeIcon = (orderType) => {
    if (!orderType) return 'restaurant';
    const normalized = String(orderType).toLowerCase().replace(/[-\s_]/g, '');
    switch (normalized) {
        case 'dinein': return 'restaurant';
        case 'pickup': return 'takeout-dining';
        case 'delivery': return 'delivery-dining';
        case 'takeaway': return 'shopping-bag';
        case 'quickorder': return 'bolt'
        case 'quick': return 'bolt';
        default: return 'restaurant';
    }
};

export const getOrderTypeBackgroundColor = (orderType) => {
    switch (orderType) {
        case 'Dine-in': return '#4A90E2';
        case 'Pickup': return '#FF9800';
        case 'Delivery': return '#4CAF50';
        case 'Takeaway': return '#9C27B0';
        case 'Quick Order': return '#8AB17D';
        default: return '#4A90E2';
    }
};

export const consolidateOrderItems = (items, dec = 2) => {
    if (!Array.isArray(items) || items.length <= 1) return items || [];

    const hasSplitDeals = items.some(
        (it, idx) =>
            (it.isDeal || it.isdeal || it.dealsbundlesid || (Array.isArray(it.bundleItems) && it.bundleItems.length > 0)) &&
            items.slice(idx + 1).some(
                (other) =>
                    (other.isDeal || other.isdeal || other.dealsbundlesid || (Array.isArray(other.bundleItems) && other.bundleItems.length > 0)) &&
                    ((it.dealsbundlesid != null && other.dealsbundlesid != null && String(it.dealsbundlesid) === String(other.dealsbundlesid)) ||
                        (String(it.itemname || it.name || it.productname || "").trim().toLowerCase() ===
                            String(other.itemname || other.name || other.productname || "").trim().toLowerCase()))
            )
    );

    if (!hasSplitDeals) return items;

    const result = [];
    const dealMap = new Map();

    items.forEach((item) => {
        const isDeal = Boolean(
            item.isDeal ||
            item.isdeal ||
            item.dealsbundlesid ||
            item.bundletype ||
            item.bundleType ||
            (Array.isArray(item.bundleItems) && item.bundleItems.length > 0) ||
            (Array.isArray(item.bundleitems) && item.bundleitems.length > 0)
        );

        if (!isDeal) {
            result.push(item);
            return;
        }

        const dId = item.dealsbundlesid != null ? String(item.dealsbundlesid) : null;
        const dName = String(item.itemname || item.name || item.productname || "").trim().toLowerCase();
        const groupKey = dId ? `deal_id_${dId}` : `deal_name_${dName}`;

        if (!dealMap.has(groupKey)) {
            const cloned = {
                ...item,
                bundleItems: Array.isArray(item.bundleItems)
                    ? [...item.bundleItems]
                    : (Array.isArray(item.bundleitems) ? [...item.bundleitems] : []),
                addons: Array.isArray(item.addons) ? [...item.addons] : [],
            };
            dealMap.set(groupKey, cloned);
            result.push(cloned);
        } else {
            const existing = dealMap.get(groupKey);

            // Merge bundleItems
            const incomingBundleItems = Array.isArray(item.bundleItems)
                ? item.bundleItems
                : (Array.isArray(item.bundleitems) ? item.bundleitems : []);
            incomingBundleItems.forEach((bi) => {
                const biName = String(bi.itemname || bi.name || "").trim().toLowerCase();
                const biId = bi.itemid != null ? String(bi.itemid) : null;
                const exists = existing.bundleItems.some((eBi) => {
                    const eBiName = String(eBi.itemname || eBi.name || "").trim().toLowerCase();
                    const eBiId = eBi.itemid != null ? String(eBi.itemid) : null;
                    return (biId && eBiId && biId === eBiId) || (biName && eBiName && biName === eBiName);
                });
                if (!exists) {
                    existing.bundleItems.push(bi);
                }
            });

            // Merge addons
            const incomingAddons = Array.isArray(item.addons) ? item.addons : [];
            incomingAddons.forEach((addon) => {
                const aName = String(addon.addonname || addon.name || "").trim().toLowerCase();
                const aId = addon.addonid != null ? String(addon.addonid) : (addon.id != null ? String(addon.id) : null);
                const exists = existing.addons.some((eAddon) => {
                    const eAName = String(eAddon.addonname || eAddon.name || "").trim().toLowerCase();
                    const eAId = eAddon.addonid != null ? String(eAddon.addonid) : (eAddon.id != null ? String(eAddon.id) : null);
                    return (aId && eAId && aId === eAId) || (aName && eAName && aName === eAName);
                });
                if (!exists) {
                    existing.addons.push(addon);
                }
            });

            // Price: use non-zero price if existing was 0
            if ((!existing.price || Number(existing.price) === 0) && Number(item.price) > 0) {
                existing.price = item.price;
            }

            if (String(item.itemStatus || item.itemstatus || item.status || "").toLowerCase() === "cancelled") {
                existing.itemStatus = "Cancelled";
                existing.itemstatus = "Cancelled";
                existing.cancelreason = existing.cancelreason || item.cancelreason || item.cancelReason || item.reason;
                existing.cancelledby = existing.cancelledby || item.cancelledby || item.cancelledBy;
                existing.cancelledat = existing.cancelledat || item.cancelledat || item.cancelledTime || item.cancelledAt;
            }
        }
    });

    // Re-calculate amounts for merged deals
    result.forEach((it) => {
        const isDeal = Boolean(it.isDeal || it.isdeal || it.dealsbundlesid || it.bundletype || it.bundleType);
        if (isDeal) {
            const qty = Number(it.qty ?? it.quantity) || 1;
            const price = parseFloat(it.price || 0);
            const addonsTotal = (it.addons || [])
                .filter((a) => a.selected === true || a.selected === undefined)
                .reduce((sum, a) => sum + (parseFloat(a.addonprice ?? a.price ?? 0) * qty), 0);
            it.amount = parseFloat((price * qty + addonsTotal).toFixed(dec));
        }
    });

    return result;
};

export const isWeightedOrderItem = (item) =>
    item?.pricingMode === "weight";

export const formatOrderItemWeightLabel = (item) => {
    const rawQty = Number(item?.quantity ?? item?.qty);
    const num = Number.isFinite(rawQty) && rawQty > 0 ? rawQty : 0;
    const unit = ["kg", "g", "lb"].includes(item?.weightUnit) ? item.weightUnit : "kg";
    if (unit === "g") {
        const str = Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/\.?0+$/, "");
        return `${str} g`;
    }
    return `${num.toFixed(3)} ${unit}`;
};

export const getOrderItemAddonMultiplier = (item) => {
    if (isWeightedOrderItem(item)) return 1;
    const q = Number(item?.quantity ?? item?.qty);
    return Number.isFinite(q) && q > 0 ? q : 1;
};

export const getOrderItemBaseAmount = (item) => {
    const rawQty = Number(item?.quantity ?? item?.qty);
    const qty = Number.isFinite(rawQty) && rawQty > 0 ? rawQty : 1;
    const price = parseFloat(item?.price) || 0;
    if (
        isWeightedOrderItem(item) &&
        item?.scaleEmbeddedPrice != null &&
        Number.isFinite(Number(item.scaleEmbeddedPrice))
    ) {
        return Number(item.scaleEmbeddedPrice);
    }
    return price * qty;
};

const TRANSLATED_PAYMENT_METHODS = new Set([
    "cash",
    "online",
    "razorpay",
    "stripe",
    "paypal",
    "poscard",
    "pos card",
    "pos_terminal",
    "desk",
    "giftcard",
    "gift card",
    "wallet",
    "split",
]);

export const formatRemainingPaymentMethodLabel = (method, getTranslation) => {
    const normalized = String(method || "").trim().toLowerCase();
    if (normalized && TRANSLATED_PAYMENT_METHODS.has(normalized)) {
        return getTranslation(normalized);
    }
    return method || getTranslation("remainingpaid");
};