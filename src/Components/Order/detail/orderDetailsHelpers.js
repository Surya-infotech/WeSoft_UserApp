import {
    consolidateOrderItems,
    isWeightedOrderItem,
    getOrderItemAddonMultiplier,
    getOrderItemBaseAmount,
} from "../../../utils/orderStatusHelpers";

export const getLocationAddressTypeIcon = (type) => {
    const normalized = type?.toLowerCase() || "";
    if (normalized === "work") return "work";
    if (normalized === "other") return "place";
    return "home";
};

export const normalizeLocationDetails = (order) => {
    const loc = order?.locationdetails ?? order?.locationDetails ?? order?.location ?? null;
    if (!loc || typeof loc !== "object" || Array.isArray(loc)) return null;

    const address = loc.address || "";
    const city = loc.city || "";
    const state = loc.state || "";
    const country = loc.country || "";
    const postalcode = loc.postalcode || "";

    if (!address && !city && !state && !country) return null;

    return {
        address,
        city,
        state,
        country,
        postalcode,
        addresstype: loc.addresstype,
    };
};

export const formatLocationDetailsLine = (location) => {
    const parts = [location.address, location.city, location.state, location.country].filter(Boolean);
    const line = parts.join(", ");
    return location.postalcode ? `${line} - ${location.postalcode}` : line;
};

export const formatLocationAddressType = (type, getTranslation) => {
    const normalized = type?.toLowerCase() || "";
    if (normalized === "work") return getTranslation("work");
    if (normalized === "other") return getTranslation("other");
    return getTranslation("home");
};

const isItemCancelledStatus = (it) =>
    String(it?.itemStatus || it?.itemstatus || it?.status || "").toLowerCase() === "cancelled";

/** Formats raw Customer GetOrderByOrderNo API payload into normalized UI state. */
export const formatCustomerOrderDetail = (data) => {
    const isOrderCancelled = String(data.orderstatus || data.orderStatus || "").toLowerCase() === "cancelled";
    const isOrderPaid =
        String(data.paymentstatus || data.paymentStatus || "").toLowerCase() === "paid" ||
        String(data.paymentstatus || data.paymentStatus || "").toLowerCase() === "refunded";

    const rawItemsList = consolidateOrderItems(
        Array.isArray(data.items) && data.items.length > 0
            ? data.items
            : (Array.isArray(data.kotDetails) && data.kotDetails.length > 0
                ? data.kotDetails.flatMap((k) => k.kotItems || [])
                : []),
        data.decimal || 2,
    );
    const hasItems = rawItemsList.length > 0;
    const hasNonCancelledItems = hasItems && rawItemsList.some((it) => !isItemCancelledStatus(it));

    let calculatedSubtotal = 0;
    if (hasItems) {
        rawItemsList.forEach((item) => {
            if (!isOrderCancelled && !isOrderPaid && isItemCancelledStatus(item)) return;
            const addonMult = getOrderItemAddonMultiplier(item);
            calculatedSubtotal += getOrderItemBaseAmount(item);
            if (item.addons && item.addons.length > 0) {
                item.addons.forEach((addon) => {
                    calculatedSubtotal += (parseFloat(addon.addonprice || addon.price) || 0) * addonMult;
                });
            }
        });
    }

    const serverSubtotal =
        data.subtotalprice !== undefined && data.subtotalprice !== null && !isNaN(parseFloat(data.subtotalprice))
            ? parseFloat(data.subtotalprice)
            : null;

    let effectiveSubtotal;
    if (!isOrderCancelled && !isOrderPaid && !hasNonCancelledItems && hasItems) {
        effectiveSubtotal = 0;
    } else if (serverSubtotal !== null && (serverSubtotal > 0 || !hasItems)) {
        effectiveSubtotal = serverSubtotal;
    } else {
        effectiveSubtotal = calculatedSubtotal > 0 ? calculatedSubtotal : (serverSubtotal !== null ? serverSubtotal : 0);
    }

    const serverDiscountAmt = Number(data.discountAmount ?? data.coupon?.discountamount ?? 0);
    const subtotalMatchesServer = serverSubtotal === null || Math.abs(serverSubtotal - effectiveSubtotal) < 0.01;
    const dec = Number(data.decimal) || 2;

    const formattedProducts = rawItemsList.map((item) => {
        const hasAddons = Array.isArray(item.addons) && item.addons.length > 0;
        const addonsForProduct = hasAddons ? item.addons : [];
        const itemQty = item.qty || item.quantity || 1;
        const isWeighted = isWeightedOrderItem(item);
        const addonMult = getOrderItemAddonMultiplier(item);
        const isCancelled = isItemCancelledStatus(item);
        const baseAmount = getOrderItemBaseAmount(item);
        const addonsAmount = addonsForProduct.reduce((sum, addon) => {
            const addonPrice = parseFloat(addon.addonprice || addon.price) || 0;
            return sum + addonPrice * addonMult;
        }, 0);
        const regularItemTotal = baseAmount + addonsAmount;
        const itemAmount =
            isOrderCancelled || isOrderPaid
                ? (item.amount !== undefined && Number(item.amount) > 0 ? Number(item.amount) : regularItemTotal)
                : (isCancelled ? 0 : (item.amount !== undefined && item.amount !== null ? Number(item.amount) : regularItemTotal));

        const cancelReason = item.cancelreason || item.reason || (isCancelled ? (data.cancelreason || "") : "") || "";
        const cancelledBy = item.cancelledby || (isCancelled ? (data.cancelledby || "") : "") || "";
        const cancelledAt =
            item.cancelledat ||
            item.cancelledtime ||
            item.cancelledTime ||
            item.cancelledAt ||
            (isCancelled ? (data.cancelledat || data.cancelledtime || data.cancelledTime || data.cancelledAt) : null);

        let rawBundleItems =
            Array.isArray(item.bundleItems) && item.bundleItems.length > 0
                ? item.bundleItems
                : (Array.isArray(item.bundleitems) && item.bundleitems.length > 0
                    ? item.bundleitems
                    : (Array.isArray(item.items) && item.items.length > 0 ? item.items : []));

        if (rawBundleItems.length === 0 && Array.isArray(data.kotDetails)) {
            for (const kot of data.kotDetails) {
                const foundKotItem = (kot.kotItems || []).find(
                    (ki) =>
                        (ki._id && item._id && String(ki._id) === String(item._id)) ||
                        (ki.itemid && item.itemid && String(ki.itemid) === String(item.itemid) && (ki.itemname || ki.name) === (item.itemname || item.name)) ||
                        (ki.itemname && item.itemname && String(ki.itemname).trim().toLowerCase() === String(item.itemname).trim().toLowerCase()),
                );
                const kotBundleItems =
                    Array.isArray(foundKotItem?.bundleItems) && foundKotItem.bundleItems.length > 0
                        ? foundKotItem.bundleItems
                        : (Array.isArray(foundKotItem?.bundleitems) && foundKotItem.bundleitems.length > 0 ? foundKotItem.bundleitems : []);
                if (kotBundleItems.length > 0) {
                    rawBundleItems = kotBundleItems;
                    break;
                }
            }
        }

        const isUnlimitedMeal = Boolean(
            String(item.bundletype || item.bundleType || "").trim().toLowerCase() === "unlimited" ||
            item.isUnlimited ||
            item.isunlimited ||
            rawBundleItems.some((bi) => Boolean(bi.isunlimited ?? bi.isUnlimited)),
        );

        const isDeal = Boolean(
            item.isDeal ||
            item.isdeal ||
            item.bundletype ||
            item.bundleType ||
            isUnlimitedMeal ||
            rawBundleItems.length > 0,
        );

        const bundletype =
            item.bundletype ||
            item.bundleType ||
            (isDeal ? (isUnlimitedMeal ? "Unlimited" : (rawBundleItems.length > 0 ? "Combo" : "Deal")) : null);

        const bundleItems = rawBundleItems.map((bi) => {
            const isItemUnlimited = Boolean(
                bi.isunlimited ??
                bi.isUnlimited ??
                (isUnlimitedMeal && bi.isunlimited !== false && bi.isUnlimited !== false),
            );
            return {
                itemid: bi.itemid,
                itemname: bi.itemname || bi.name || "",
                qty: bi.qty || bi.quantity || 1,
                isunlimited: isItemUnlimited,
            };
        });

        return {
            productname: item.itemname || item.name,
            quantity: itemQty,
            price: item.price,
            amount: itemAmount,
            pricingMode: isWeighted ? "weight" : "fixed",
            weightUnit: item.weightUnit || "kg",
            scaleEmbeddedPrice: item.scaleEmbeddedPrice ?? null,
            itemtype: item.itemtype || "Veg",
            isDeal,
            isUnlimited: isUnlimitedMeal,
            bundletype,
            bundleItems,
            addons: addonsForProduct.map((addon) => ({
                addonname: addon.addonname || addon.name,
                addonprice: addon.addonprice || addon.price || 0,
                amount: (parseFloat(addon.addonprice || addon.price) || 0) * addonMult,
            })),
            specialInstructions: item.specialInstructions || "",
            itemstatus: item.itemStatus,
            cancelreason: cancelReason,
            cancelledby: cancelledBy,
            cancelledat: cancelledAt,
            cancelledAtDateTimeFormatted: item.cancelledAtDateTimeFormatted || (isCancelled ? (data.cancelledAtDateTimeFormatted || "") : ""),
            appliedTaxes: (!isOrderCancelled && !isOrderPaid && isCancelled) ? [] : (item.appliedTaxes || item.taxes || []),
        };
    });

    const serverMembershipObj = data.membership || null;
    const serverMembershipDiscountAmt =
        Number(
            data.membershipDiscountAmount ??
            ((Number(serverMembershipObj?.discountamount || 0) + Number(serverMembershipObj?.allowanceSavings || 0)) || 0),
        ) || 0;
    const serverLoyaltyDiscountAmt = Number(data.loyaltyPointsDiscount ?? data.loyalty?.discountAmount ?? 0) || 0;
    const netSubtotalForInit = Math.max(
        0,
        effectiveSubtotal - serverDiscountAmt - serverMembershipDiscountAmt - serverLoyaltyDiscountAmt,
    );
    const rawAdditionalCharges = (data.additionalCharges || []).map((c) => {
        const chg = c.toObject ? c.toObject() : { ...c };
        if (chg.amount != null && !isNaN(parseFloat(chg.amount)) && subtotalMatchesServer) {
            chg.amount = parseFloat(Number(chg.amount).toFixed(dec));
        } else if (chg.chargetype === "percentage" && chg.chargevalue) {
            chg.amount = parseFloat(((netSubtotalForInit * parseFloat(chg.chargevalue)) / 100).toFixed(dec));
        } else {
            chg.amount = parseFloat(Number(chg.amount || 0).toFixed(dec));
        }
        return chg;
    });

    const allChargesForInit = rawAdditionalCharges.concat(data.specialDayCharges || []);
    const beforeTaxAmt = allChargesForInit
        .filter((c) => c.applicationtiming === "before_tax")
        .reduce((s, c) => s + (parseFloat(c.amount) || 0), 0);
    const afterTaxAmt = allChargesForInit
        .filter((c) => c.applicationtiming === "after_tax")
        .reduce((s, c) => s + (parseFloat(c.amount) || 0), 0);
    const roundAmt = Number(data.roundoff?.roundedAmount ?? data.roundoffAmount ?? 0);

    const taxBaseForInit = netSubtotalForInit + beforeTaxAmt;
    const allTaxesList =
        Array.isArray(data.taxes) && data.taxes.length > 0
            ? data.taxes
            : [...(data.branchTaxes || []), ...(data.orderTypeTaxes || []), ...(data.itemTaxes || [])];
    const validTaxesMap = new Map();
    allTaxesList.forEach((t) => {
        if (!t || !t.taxname || String(t.taxcomputation ?? "exclusive").toLowerCase() === "inclusive") return;
        const key = t.taxid ?? t.taxname;
        if (!validTaxesMap.has(key)) {
            validTaxesMap.set(key, t);
        }
    });

    const allItemsCancelledUnpaid = !isOrderCancelled && !isOrderPaid && !hasNonCancelledItems && hasItems;
    let computedTotalTax = 0;
    const formattedTaxes = Array.from(validTaxesMap.values()).map((t) => {
        const taxObj = { ...t };
        const serverTaxAmt = taxObj.calculatedAmount ?? taxObj.amount;
        let amt;

        if (allItemsCancelledUnpaid) {
            amt = 0;
        } else if (serverTaxAmt != null && !isNaN(Number(serverTaxAmt)) && subtotalMatchesServer) {
            amt = Number(serverTaxAmt);
        } else {
            const r = Number(taxObj.price ?? taxObj.rate ?? 0);
            const isP = String(taxObj.taxtype ?? "percentage").toLowerCase() === "percentage";
            if (isP) {
                amt = parseFloat(((taxBaseForInit * r) / 100).toFixed(dec));
            } else {
                const tKey = taxObj.taxid != null ? String(taxObj.taxid) : String(taxObj.taxname);
                const isBranchTax =
                    taxObj.taxLevel === "branch" ||
                    (data.branchTaxes || []).some((x) => (x.taxid != null ? String(x.taxid) : String(x.taxname)) === tKey);
                const isApplyAll = String(data.taxApplicationMode || "apply_all").toLowerCase() === "apply_all";
                let units = 0;
                rawItemsList.forEach((it) => {
                    if (!isOrderCancelled && !isOrderPaid && isItemCancelledStatus(it)) return;
                    const itTaxes = it.appliedTaxes?.length ? it.appliedTaxes : (it.taxes || []);
                    const hasDirect = itTaxes.some((x) => (x.taxid != null ? String(x.taxid) : String(x.taxname)) === tKey);
                    if (hasDirect || (isBranchTax && isApplyAll)) {
                        units += Number(it.qty ?? it.quantity) || 1;
                    }
                });
                if (units > 0) {
                    amt = parseFloat((r * units).toFixed(dec));
                } else if (serverTaxAmt != null && Number(serverTaxAmt) > 0 && (isOrderCancelled || isOrderPaid || hasNonCancelledItems)) {
                    amt = Number(serverTaxAmt);
                } else {
                    amt = 0;
                }
            }
        }
        taxObj.calculatedAmount = amt;
        computedTotalTax += amt;
        return taxObj;
    });

    const serverTax =
        data.totaltax !== undefined && data.totaltax !== null && !isNaN(parseFloat(data.totaltax))
            ? parseFloat(data.totaltax)
            : null;

    let finalTax;
    if (allItemsCancelledUnpaid) {
        finalTax = 0;
    } else if (serverTax !== null && subtotalMatchesServer) {
        finalTax = serverTax;
    } else {
        finalTax = parseFloat(computedTotalTax.toFixed(dec));
    }

    const serverTotalPrice =
        data.totalprice !== undefined && data.totalprice !== null && !isNaN(parseFloat(data.totalprice))
            ? parseFloat(data.totalprice)
            : null;

    const computedGrandTotal = parseFloat((netSubtotalForInit + beforeTaxAmt + finalTax + afterTaxAmt + roundAmt).toFixed(dec));

    let finalTotalPrice;
    if (allItemsCancelledUnpaid) {
        finalTotalPrice = serverTotalPrice !== null ? serverTotalPrice : 0;
    } else if (serverTotalPrice !== null && subtotalMatchesServer) {
        finalTotalPrice = serverTotalPrice;
    } else {
        finalTotalPrice = computedGrandTotal;
    }

    const customerFirstName = data.customer?.firstName || "";
    const customerLastName = data.customer?.lastName || "";
    const customerName = `${customerFirstName} ${customerLastName}`.trim();
    const customerPhone = data.customer?.phone || "";
    const customerEmail = data.customer?.email || "";

    let tableno = data.tableno;
    let areaname = data.areaname;
    if (!tableno || !areaname) {
        const areaDetails = data.areatabledetails;
        if (Array.isArray(areaDetails) && areaDetails.length > 0) {
            const firstArea = areaDetails[0];
            const tables = firstArea?.tables || [];
            if (tables.length > 0) {
                tableno = tableno || tables[0].tableno;
                areaname = areaname || firstArea.areaname;
            }
        }
    }

    return {
        ...data,
        tableno: tableno || null,
        areaname: areaname || null,
        products: formattedProducts,
        additionalCharges: rawAdditionalCharges,
        subtotalprice: effectiveSubtotal,
        taxes: formattedTaxes,
        totaltax: finalTax,
        totalprice: finalTotalPrice,
        refundAmount: Number(data.refundAmount) || 0,
        refundDetails: Array.isArray(data.refundDetails) ? data.refundDetails : [],
        customerPhone: customerPhone || null,
        customerEmail: customerEmail || null,
        customerName: customerName || null,
        branchdetails: data.branchdetails || null,
    };
};

/** Derives UI-ready bill summary fields (charges, taxes, roundoff, split tenders, loyalty). */
export const computeOrderBillDisplaySummary = (order) => {
    const beforeTaxCharges = (order?.additionalCharges || [])
        .concat(order?.specialDayCharges || [])
        .filter((c) => c.applicationtiming === "before_tax");

    const afterTaxCharges = (order?.additionalCharges || [])
        .concat(order?.specialDayCharges || [])
        .filter((c) => c.applicationtiming === "after_tax");

    const totalBeforeTaxChargeAmount = beforeTaxCharges.reduce(
        (sum, c) => sum + (Number(c.amount) || 0),
        0,
    );

    const orderMembershipObj = order?.membership || null;
    const memberAllowSave = Number(orderMembershipObj?.allowanceSavings || 0);
    const memberPlanSave = Number(orderMembershipObj?.discountamount || 0);
    const membershipDiscountForDisplay =
        Number(order?.membershipDiscountAmount ?? ((memberPlanSave + memberAllowSave) || 0)) || 0;
    const discountAmountForDisplay = Number(order?.discountAmount ?? order?.coupon?.discountamount ?? 0) || 0;
    const loyaltyDiscountForDisplay = Number(order?.loyaltyPointsDiscount ?? order?.loyalty?.discountAmount ?? 0) || 0;
    const subtotalForDisplay = Number(order?.subtotalprice ?? order?.subtotalPrice ?? 0);
    const afterMembershipForDisplay = Math.max(0, subtotalForDisplay - membershipDiscountForDisplay);
    const netSubtotalForDisplay = Math.max(
        0,
        afterMembershipForDisplay - discountAmountForDisplay - loyaltyDiscountForDisplay,
    );
    const showMembershipBillRow = membershipDiscountForDisplay > 0;
    const taxableBase = netSubtotalForDisplay + totalBeforeTaxChargeAmount;

    const displayTaxes = (() => {
        if (!order) return [];
        let list;
        if (Array.isArray(order.taxes) && order.taxes.length > 0) {
            list = [...order.taxes];
        } else {
            const branch = Array.isArray(order.branchTaxes) ? order.branchTaxes : [];
            const orderType = Array.isArray(order.orderTypeTaxes) ? order.orderTypeTaxes : [];
            const itemLvl = Array.isArray(order.itemTaxes) ? order.itemTaxes : [];
            list = [...branch, ...orderType, ...itemLvl];
        }

        if (list.length === 0 && Array.isArray(order.items)) {
            const itemTaxMap = new Map();
            for (const item of order.items || []) {
                if (String(item.itemStatus || item.itemstatus || item.status || "").toLowerCase() === "cancelled") continue;
                const itemTaxesList =
                    item.appliedTaxes && item.appliedTaxes.length > 0 ? item.appliedTaxes : (item.taxes || []);
                for (const t of itemTaxesList) {
                    if (!t || !t.taxname) continue;
                    const key = t.taxid ?? t.taxname;
                    if (itemTaxMap.has(key)) {
                        const existing = itemTaxMap.get(key);
                        existing.calculatedAmount = (existing.calculatedAmount || 0) + (t.calculatedAmount || t.amount || 0);
                    } else {
                        itemTaxMap.set(key, { ...t });
                    }
                }
            }
            list = Array.from(itemTaxMap.values());
        }

        const validTaxes = list.filter(
            (t) =>
                t &&
                t.taxname &&
                String(t.taxname).trim() !== "" &&
                String(t.taxcomputation ?? "exclusive").toLowerCase() !== "inclusive",
        );
        return Array.from(new Map(validTaxes.map((t) => [t.taxid ?? t.taxname, t])).values());
    })();

    const getTaxAmount = (tax) => {
        if (tax?.calculatedAmount != null && !isNaN(Number(tax.calculatedAmount))) {
            return Number(tax.calculatedAmount);
        }
        if (tax?.amount != null && !isNaN(Number(tax.amount))) {
            return Number(tax.amount);
        }

        const rate = Number(tax.price ?? tax.rate) || 0;
        const isPct = String(tax.taxtype ?? "percentage").toLowerCase() === "percentage";
        if (isPct) {
            return (taxableBase * rate) / 100;
        }

        const key = tax.taxid != null ? String(tax.taxid) : String(tax.taxname);
        const orderItems = order?.items || order?.products || [];
        const isBranchTax =
            tax.taxLevel === "branch" ||
            (order?.branchTaxes || []).some((t) => (t.taxid != null ? String(t.taxid) : String(t.taxname)) === key);
        const isApplyAll = String(order?.taxApplicationMode || "apply_all").toLowerCase() === "apply_all";

        let totalUnitsWithTax = 0;
        const isOrderCancelled = String(order?.orderstatus || order?.orderStatus || "").toLowerCase() === "cancelled";
        const isOrderPaid =
            String(order?.paymentstatus || order?.paymentStatus || "").toLowerCase() === "paid" ||
            String(order?.paymentstatus || order?.paymentStatus || "").toLowerCase() === "refunded";
        orderItems.forEach((item) => {
            if (!isOrderCancelled && !isOrderPaid && isItemCancelledStatus(item)) return;
            const itemTaxes = item.appliedTaxes?.length ? item.appliedTaxes : (item.taxes || []);
            const matches = itemTaxes.some((t) => (t.taxid != null ? String(t.taxid) : String(t.taxname)) === key);
            if (matches || (isBranchTax && isApplyAll)) {
                totalUnitsWithTax += Number(item.qty ?? item.quantity) || 1;
            }
        });

        if (totalUnitsWithTax > 0) {
            return rate * totalUnitsWithTax;
        }
        return 0;
    };

    const calculatedTotalTax = displayTaxes.reduce((sum, t) => sum + getTaxAmount(t), 0);
    const effectiveTotalTax =
        order?.totaltax !== undefined && order?.totaltax !== null && !isNaN(Number(order.totaltax))
            ? Number(order.totaltax)
            : calculatedTotalTax;

    const totalAfterTaxChargeAmount = afterTaxCharges.reduce(
        (sum, c) => sum + (Number(c.amount) || 0),
        0,
    );

    const roundoffAmount = Number(order?.roundoff?.roundedAmount ?? order?.roundoffAmount ?? 0);
    const showRoundoff = order?.roundoff?.status || roundoffAmount !== 0;

    const displayedGrandTotal =
        order?.totalprice !== undefined && order?.totalprice !== null && !isNaN(Number(order.totalprice))
            ? Number(order.totalprice)
            : taxableBase + effectiveTotalTax + totalAfterTaxChargeAmount + (showRoundoff ? roundoffAmount : 0);

    const currentPayStatus = String(order?.paymentstatus || order?.paymentStatus || "").toLowerCase();
    const isPaidOrRefunded = currentPayStatus === "paid" || currentPayStatus === "refunded";
    const refundAmt = isPaidOrRefunded
        ? (Number(order?.refundAmount || 0) > 0
            ? Number(order?.refundAmount)
            : (currentPayStatus === "refunded" ? Number(order?.totalprice || 0) : 0))
        : 0;
    const hasRefund = isPaidOrRefunded && refundAmt > 0;
    const refundList = Array.isArray(order?.refundDetails) ? order.refundDetails : [];
    const refundItemNames = refundList.filter((r) => r?.itemname).map((r) => `${r.itemname} (x${r.qty || 1})`);

    const gcPaid = Number(order?.giftCardPaidAmount ?? order?.splitPaymentSummary?.giftCardPaidAmount ?? 0);
    const walPaid = Number(order?.walletPaidAmount ?? order?.splitPaymentSummary?.walletPaidAmount ?? 0);
    const remPaid = Number(order?.remainingPaidAmount ?? order?.splitPaymentSummary?.remainingPaidAmount ?? 0);
    const remMethod = order?.remainingPaymentMethod ?? order?.splitPaymentSummary?.remainingPaymentMethod ?? "";
    const cbEarned = Number(order?.cashback?.cashbackAmount ?? order?.cashbackEarnedAmount ?? 0);
    const hasTenderRows = gcPaid > 0 || walPaid > 0;
    const hasRemainingSplit = hasTenderRows && remPaid > 0;
    const hasPaymentSummary = hasTenderRows || cbEarned > 0;

    const loyaltyPointsEarned = Number(order?.loyalty?.pointsEarned || 0);
    const loyaltyPointsRedeemed = Number(order?.loyalty?.pointsRedeemed || 0);
    const loyaltyAvailablePointsAfter = order?.loyalty?.availablePointsAfter;
    const hasLoyaltyDetails = Boolean(
        order?.loyalty && (loyaltyPointsEarned > 0 || loyaltyPointsRedeemed > 0 || loyaltyAvailablePointsAfter != null),
    );

    return {
        beforeTaxCharges,
        afterTaxCharges,
        orderMembershipObj,
        memberAllowSave,
        memberPlanSave,
        membershipDiscountForDisplay,
        discountAmountForDisplay,
        loyaltyDiscountForDisplay,
        afterMembershipForDisplay,
        netSubtotalForDisplay,
        showMembershipBillRow,
        displayTaxes,
        getTaxAmount,
        effectiveTotalTax,
        roundoffAmount,
        showRoundoff,
        displayedGrandTotal,
        refundAmt,
        hasRefund,
        refundItemNames,
        gcPaid,
        walPaid,
        remPaid,
        remMethod,
        cbEarned,
        hasTenderRows,
        hasRemainingSplit,
        hasPaymentSummary,
        loyaltyPointsEarned,
        loyaltyPointsRedeemed,
        loyaltyAvailablePointsAfter,
        hasLoyaltyDetails,
    };
};
