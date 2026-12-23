import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    getDefaultWeightForUnit,
    isWeightedItem,
    normalizeWeightUnit,
    roundWeightQuantity,
} from './weightUtils';

/**
 * Centralized Cart Service
 * Handles all cart operations with AsyncStorage
 */

const CART_STORAGE_KEY = 'cart';

/**
 * Generate unique cart item ID
 * Format: cartitem_{timestamp}_{random}
 */
const generateCartItemId = () => {
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 1000000);
    return `cartitem_${timestamp}_${random}`;
};

/**
 * Get the current cart from AsyncStorage
 */
export const getCart = async () => {
    try {
        const cartData = await AsyncStorage.getItem(CART_STORAGE_KEY);
        return cartData ? JSON.parse(cartData) : [];
    } catch (error) {
        console.log('Error getting cart:', error);
        return [];
    }
};

/**
 * Save cart to AsyncStorage
 */
export const saveCart = async (cart) => {
    try {
        await AsyncStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
        return true;
    } catch (error) {
        console.log('Error saving cart:', error);
        return false;
    }
};

/**
 * Helper to get a sorted comma-separated string of selected addon IDs
 */
const getSelectedAddonsKey = (addons = []) => {
    if (!Array.isArray(addons)) return '';
    return addons
        .filter(addon => addon && addon.selected !== false && (addon.addonid || addon.id || addon._id))
        .map(addon => String(addon.addonid || addon.id || addon._id))
        .sort()
        .join(',');
};

/**
 * Compare two cart items for equality based on:
 * - itemId (or dealsbundlesid for deals)
 * - isDeal status
 * - selected addons
 * - specialInstructions
 */
const areCartItemsEqual = (itemA, itemB) => {
    if (!itemA || !itemB) return false;

    const isDealA = Boolean(itemA.isDeal || itemA.dealsbundlesid);
    const isDealB = Boolean(itemB.isDeal || itemB.dealsbundlesid);

    if (isDealA || isDealB) {
        if (isDealA !== isDealB) return false;
        const dealIdA = String(itemA.dealsbundlesid || itemA.itemId || itemA.itemid || itemA.id || '');
        const dealIdB = String(itemB.dealsbundlesid || itemB.itemId || itemB.itemid || itemB.id || '');
        if (!dealIdA || !dealIdB || dealIdA !== dealIdB) return false;
    } else {
        const idA = String(itemA.itemId || itemA.itemid || itemA.id || '');
        const idB = String(itemB.itemId || itemB.itemid || itemB.id || '');
        if (!idA || !idB || idA !== idB) return false;
    }

    const addonsA = getSelectedAddonsKey(itemA.addons);
    const addonsB = getSelectedAddonsKey(itemB.addons);
    if (addonsA !== addonsB) return false;

    if (isWeightedItem(itemA) || isWeightedItem(itemB)) {
        if (isWeightedItem(itemA) !== isWeightedItem(itemB)) return false;
        if (normalizeWeightUnit(itemA.weightUnit) !== normalizeWeightUnit(itemB.weightUnit)) return false;
    }

    const instrA = String(itemA.specialInstructions || '').trim().toLowerCase();
    const instrB = String(itemB.specialInstructions || '').trim().toLowerCase();
    return instrA === instrB;
};

/**
 * Merges duplicate items in a cart array by combining their quantities
 */
export const mergeDuplicateCartItems = (cart = []) => {
    if (!Array.isArray(cart) || cart.length <= 1) return cart || [];

    const merged = [];
    for (const item of cart) {
        const existingIndex = merged.findIndex(existing => areCartItemsEqual(existing, item));
        if (existingIndex > -1) {
            const target = merged[existingIndex];
            const combinedQty = (Number(target.quantity) || 1) + (Number(item.quantity) || 1);
            merged[existingIndex] = {
                ...target,
                quantity: isWeightedItem(target)
                    ? roundWeightQuantity(combinedQty, target.weightUnit)
                    : combinedQty,
            };
        } else {
            merged.push({ ...item });
        }
    }
    return merged;
};

/**
 * Add item to cart
 * If item with identical itemId, addons, and special instructions exists, increments quantity.
 * Otherwise, creates a new cart entry with unique cartItemId.
 */
export const addItemToCart = async (item, options = {}) => {
    try {
        const {
            addons = [],
            image = null,
            description = null,
            specialInstructions = '',
            quantity = 1,
            showToast = null,
            getTranslation = null,
            eventEmitter = null,
        } = options;

        // Get existing cart
        const existingCart = await getCart();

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
            item.isunlimited ||
            (Array.isArray(item.bundleItems) && item.bundleItems.length > 0) ||
            (Array.isArray(item.bundleitems) && item.bundleitems.length > 0)
        );
        const dealIdNum = item.dealsbundlesid != null && !isNaN(Number(item.dealsbundlesid))
            ? Number(item.dealsbundlesid)
            : (item.dealsBundlesId != null && !isNaN(Number(item.dealsBundlesId)) ? Number(item.dealsBundlesId) : null);

        const itemToAdd = {
            itemId: item.id || item.itemId || item.itemid || item.dealsbundlesid,
            isDeal: isDealItem,
            dealsbundlesid: dealIdNum,
            pricingMode: !isDealItem && isWeightedItem(item) ? 'weight' : 'fixed',
            weightUnit: normalizeWeightUnit(item.weightUnit),
            addons: addons,
            specialInstructions: specialInstructions || item.specialInstructions || '',
        };

        const existingItemIndex = existingCart.findIndex(cartItem =>
            areCartItemsEqual(cartItem, itemToAdd)
        );

        let newCart;
        let resultingCartItem;
        const isWeighted = isWeightedItem(itemToAdd);
        const parsedQty = Number(quantity);
        const addQty = Number.isFinite(parsedQty) && parsedQty > 0
            ? (isWeighted ? roundWeightQuantity(parsedQty, itemToAdd.weightUnit) : parsedQty)
            : (isWeighted ? getDefaultWeightForUnit(itemToAdd.weightUnit) : 1);

        if (existingItemIndex > -1) {
            // Same item details already in cart -> increase quantity / weight
            newCart = existingCart.map((cartItem, index) => {
                if (index === existingItemIndex) {
                    const nextQty = (Number(cartItem.quantity) || 0) + addQty;
                    resultingCartItem = {
                        ...cartItem,
                        quantity: isWeighted
                            ? roundWeightQuantity(nextQty, cartItem.weightUnit || itemToAdd.weightUnit)
                            : nextQty,
                    };
                    return resultingCartItem;
                }
                return cartItem;
            });
        } else {
            // New unique item configuration -> create new entry
            const mappedBundleItems = rawBundleItems.map(bi => ({
                itemid: bi.itemid != null && !isNaN(Number(bi.itemid)) ? Number(bi.itemid) : undefined,
                itemname: bi.itemname || bi.name || '',
                quantity: bi.quantity ?? bi.qty ?? 1,
                qty: bi.quantity ?? bi.qty ?? 1,
                isunlimited: Boolean(bi.isunlimited ?? bi.isUnlimited),
            }));

            const resolvedBundleType = item.bundletype ||
                item.bundleType ||
                (isDealItem ? (item.isUnlimited || mappedBundleItems.some(bi => bi.isunlimited) ? 'Unlimited' : 'Combo') : null);

            resultingCartItem = {
                cartItemId: generateCartItemId(),
                itemId: item.id || item.itemId || item.itemid || item.dealsbundlesid,
                name: item.name || item.itemname || item.dealsbundlesname || '',
                price: item.price,
                rawPrice: item.rawPrice ?? item.price,
                taxes: item.taxes || [],
                pricingMode: isWeighted ? 'weight' : 'fixed',
                weightUnit: normalizeWeightUnit(item.weightUnit),
                quantity: addQty,
                image: image || item.image || item.imageUrl,
                description: description || item.description,
                itemtype: item.itemtype || item.itemType || (item.isVeg ? 'Veg' : 'Non-Veg'),
                isVeg: item.isVeg !== undefined ? item.isVeg : (item.itemtype || item.itemType || '').toLowerCase() === 'veg',
                addons: addons,
                availableAddons: options.availableAddons || item.availableAddons || item.addons || addons,
                specialInstructions: specialInstructions || item.specialInstructions || '',
                isDeal: isDealItem,
                dealsbundlesid: dealIdNum,
                bundletype: resolvedBundleType,
                bundleItems: mappedBundleItems,
            };
            newCart = [...existingCart, resultingCartItem];
        }

        // Save cart
        const saved = await saveCart(newCart);

        if (saved) {
            // Emit cart update event
            if (eventEmitter) {
                eventEmitter.emit('cartUpdated');
            } else if (global.eventEmitter) {
                global.eventEmitter.emit('cartUpdated');
            }

            // Show success toast
            if (showToast && getTranslation) {
                showToast('success', getTranslation('success'), getTranslation('itemaddedtocart'));
            }

            return { success: true, cart: newCart, cartItem: resultingCartItem };
        }

        return { success: false, cart: existingCart };
    } catch (error) {
        console.log('Error adding item to cart:', error);

        // Show error toast
        if (options.showToast && options.getTranslation) {
            options.showToast('error', options.getTranslation('error'), options.getTranslation('somethingWentWrong'));
        }

        return { success: false, error };
    }
};

/**
 * Clear entire cart
 */
export const clearCart = async (options = {}) => {
    try {
        await AsyncStorage.multiRemove([CART_STORAGE_KEY, 'appliedCoupon']);

        // Emit cart update event
        if (options.eventEmitter) {
            options.eventEmitter.emit('cartUpdated');
        } else if (global.eventEmitter) {
            global.eventEmitter.emit('cartUpdated');
        }

        return { success: true };
    } catch (error) {
        console.log('Error clearing cart:', error);
        return { success: false, error };
    }
};