/**
 * Shared Cart Billing & Tax Breakdown Core Engine for SavoryOps
 * Single canonical source of truth across:
 *   - SavoryOps_UserWebsite
 *   - SavoryOps_UserApp
 *   - SavoryOpsEmployeeApp
 *
 * Handles:
 * - Subtotal calculation (item price + weighted scale items + selected addons)
 * - Membership, coupon & loyalty stacking discount resolution
 * - Priority Charges resolution (Special Day Charges > regular Additional Charges)
 * - Before-Tax Charges (percentage & fixed)
 * - Exclusive Tax Calculation per item/branch/order type with proportionate before-tax base
 * - After-Tax Charges (percentage & fixed on netSubtotal + before-tax charges + exclusive tax)
 * - Round-Off calculation (round_up, round_down, nearest_05, nearest_10, nearest_integer)
 * - Grand Total
 */

const isWeightedOrderItem = (item) => item?.pricingMode === "weight";

const getOrderItemBaseLineAmount = (item, useExactEmbeddedPrice = true) => {
  const rawQty = Number(item?.quantity ?? item?.qty);
  const qty = Number.isFinite(rawQty) && rawQty > 0 ? rawQty : 1;
  const price = Number(item?.price || 0);
  if (
    isWeightedOrderItem(item) &&
    useExactEmbeddedPrice &&
    item?.scaleEmbeddedPrice != null &&
    Number.isFinite(Number(item.scaleEmbeddedPrice))
  ) {
    return Number(item.scaleEmbeddedPrice);
  }
  return price * qty;
};

const resolveActiveCharges = (payload) => {
  if (!payload) return { activeCharges: [], isSpecialDay: false };
  const now = new Date();
  const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const todayDayName = dayNames[now.getUTCDay()];

  const getYmd = (d) => {
    if (!d) return "";
    if (typeof d === "string") {
      const s = d.trim().slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    }
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return "";
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const day = String(dt.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };

  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const todayYmd = `${y}-${m}-${d}`;

  const dedupeCharges = (list) => {
    const map = new Map();
    for (const c of list) {
      if (!c) continue;
      const name = String(c.name || c.chargename || c.eventname || "").trim();
      const key = (c.chargeid || c.specialdayid || c.id || c._id || name).toString().toLowerCase();
      if (key && !map.has(key)) {
        map.set(key, c);
      }
    }
    return Array.from(map.values());
  };

  const activeSpecialDay = (payload?.specialDayCharges || []).filter((c) => {
    if (!c.status) return false;
    const startYmd = getYmd(c.startDate ?? c.startdate);
    const endYmd = getYmd(c.endDate ?? c.enddate) || startYmd;
    if (!startYmd) return false;
    return todayYmd >= startYmd && todayYmd <= endYmd;
  });

  if (activeSpecialDay.length > 0) {
    return { activeCharges: dedupeCharges(activeSpecialDay), isSpecialDay: true };
  }

  const activeAdditional = (payload?.additionalCharges || []).filter(
    (c) => c.status && Array.isArray(c.applicableDays) && c.applicableDays.includes(todayDayName)
  );

  return { activeCharges: dedupeCharges(activeAdditional), isSpecialDay: false };
};

const computeCouponDiscount = (coupon, subtotal, decimalPlaces = 2) => {
  const sub = Math.max(0, Number(subtotal) || 0);
  if (!coupon || sub <= 0) return 0;

  let raw;
  const type = String(coupon.discounttype || "").toLowerCase();
  const val = Number(coupon.discountvalue) || 0;

  if (type === "percentage") {
    raw = sub * (val / 100);
    const cap = Number(coupon.maxdiscountamount) || 0;
    if (cap > 0) {
      raw = Math.min(raw, cap);
    }
  } else if (type === "fixed") {
    raw = val;
  } else {
    raw = Number(coupon.discountamount ?? coupon.discountAmount ?? 0) || 0;
  }

  const clamped = Math.min(sub, Math.max(0, raw));
  const places = Number.isFinite(Number(decimalPlaces)) ? Number(decimalPlaces) : 2;
  return parseFloat(clamped.toFixed(places));
};

const mapMappedCharge = (c, amount, timing, isSpecialDay) => {
  const val = Number(c.chargevalue ?? c.chargeValue ?? c.val ?? c.value ?? c.price ?? c.amount) || 0;
  const isPct =
    String(c.chargetype || c.chargeType || c.type || c.charge_type || "percentage").toLowerCase().trim() ===
    "percentage";
  const id = isSpecialDay
    ? c.specialdayid || c._id || c.id || c.eventname || c.chargename
    : c.chargeid || c._id || c.id || c.chargename || c.name;
  const name = isSpecialDay
    ? c.eventname || c.chargename || c.name || ""
    : c.chargename || c.name || "";

  return {
    ...c,
    id,
    ...(isSpecialDay ? { specialdayid: id, eventname: name } : { chargeid: id, chargename: name }),
    name,
    chargename: name,
    eventname: name,
    chargetype: isPct ? "percentage" : "fixed",
    applicationtiming: timing,
    chargevalue: val,
    val,
    value: val,
    amount,
  };
};

const resolveOrderTypeTaxes = (payload, selectedOrderType) => {
  const orderTypeDetails = Array.isArray(payload?.orderTypeDetails)
    ? payload.orderTypeDetails
    : Array.isArray(payload?.ordertypes)
      ? payload.ordertypes
      : [];

  if (selectedOrderType) {
    const orderTypeStr =
      typeof selectedOrderType === "object"
        ? String(selectedOrderType?.ordertypename || selectedOrderType?.ordertypeid || "").trim()
        : String(selectedOrderType).trim();
    const normalized = orderTypeStr.toLowerCase().replace(/[\s_-]+/g, "");

    if (normalized !== "quickorder" && normalized !== "quick") {
      const matchedOrderType = orderTypeDetails.find((ot) => {
        const idMatch =
          String(ot?.ordertypeid) === orderTypeStr ||
          (typeof selectedOrderType === "object" &&
            String(ot?.ordertypeid) === String(selectedOrderType?.ordertypeid));
        const nameMatch =
          String(ot?.ordertypename ?? "").trim().toLowerCase().replace(/[\s_-]+/g, "") === normalized;
        return idMatch || nameMatch;
      });
      if (matchedOrderType && Array.isArray(matchedOrderType.taxes)) {
        return matchedOrderType.taxes;
      }
    }
    return [];
  }

  const dineInOrderType =
    orderTypeDetails.find((ot) => {
      const name = String(ot?.ordertypename ?? "").toLowerCase().replace(/[\s_-]+/g, "");
      return name === "dinein";
    }) ||
    orderTypeDetails.find((ot) => Array.isArray(ot?.taxes) && ot.taxes.length > 0) ||
    orderTypeDetails[0];

  if (dineInOrderType && Array.isArray(dineInOrderType.taxes)) {
    return dineInOrderType.taxes;
  }
  return [];
};

const resolveApplicableItemTaxes = (itemTaxes, branchTaxes, orderTypeTaxes, payload) => {
  const mode = payload?.taxApplicationMode || "apply_all";
  const orderTypeTaxOverridesBranch = Boolean(payload?.orderTypeTaxOverridesBranch);
  const itemTaxOverridesBranch = Boolean(payload?.itemTaxOverridesBranch);
  const itemTaxOverridesOrderType = Boolean(payload?.itemTaxOverridesOrderType);

  let applicableTaxes;
  if (mode === "branch_level") {
    applicableTaxes = branchTaxes.map((t) => ({ ...t, taxLevel: "branch" }));
  } else if (mode === "ordertype_level") {
    const src = orderTypeTaxes.length > 0 ? orderTypeTaxes : branchTaxes;
    const lvl = orderTypeTaxes.length > 0 ? "ordertype" : "branch";
    applicableTaxes = src.map((t) => ({ ...t, taxLevel: lvl }));
  } else if (mode === "item_level") {
    applicableTaxes = itemTaxes.map((t) => ({ ...t, taxLevel: "item" }));
  } else {
    let finalBranch = branchTaxes.map((t) => ({ ...t, taxLevel: "branch" }));
    let finalOrderType = orderTypeTaxes.map((t) => ({ ...t, taxLevel: "ordertype" }));
    let finalItem = itemTaxes.map((t) => ({ ...t, taxLevel: "item" }));

    if (itemTaxOverridesBranch && finalItem.length > 0) finalBranch = [];
    if (itemTaxOverridesOrderType && finalItem.length > 0) finalOrderType = [];
    if (orderTypeTaxOverridesBranch && finalOrderType.length > 0) finalBranch = [];

    applicableTaxes = [...finalBranch, ...finalOrderType, ...finalItem];
  }

  return Array.from(new Map(applicableTaxes.map((t) => [t.taxid ?? t.taxname, t])).values());
};

const resolvePreTaxDiscounts = ({
  subtotal,
  appliedMembership,
  appliedCoupon,
  appliedReward,
  resolvedDecimals,
  roundToDec,
  couponCalculator,
  membershipMode,
  couponSnapshotMode,
}) => {
  if (membershipMode === "employee") {
    const useMembership = Boolean(appliedMembership?.membership && subtotal > 0);
    const rawMemberDiscount = useMembership
      ? roundToDec(Math.min(subtotal, Math.max(0, Number(appliedMembership.membershipDiscountAmount || 0))))
      : 0;
    const allowStacking = Boolean(
      appliedMembership?.allowCouponStacking ?? appliedMembership?.benefits?.allowCouponStacking
    );
    const membershipDiscountAmount = useMembership ? rawMemberDiscount : 0;
    const remainingAfterMembership = roundToDec(Math.max(0, subtotal - membershipDiscountAmount));
    const couponBlockedByMembership = Boolean(membershipDiscountAmount > 0 && !allowStacking);
    const useCoupon = Boolean(
      appliedCoupon && subtotal > 0 && !couponBlockedByMembership && remainingAfterMembership > 0
    );
    const membershipSnapshot = useMembership ? appliedMembership.membership : null;
    const rawCouponDiscount = useCoupon
      ? couponCalculator(appliedCoupon, remainingAfterMembership, resolvedDecimals)
      : 0;
    const discountAmount = roundToDec(Math.min(remainingAfterMembership, rawCouponDiscount));
    const couponSnapshot =
      couponSnapshotMode === "employee"
        ? useCoupon && discountAmount > 0
          ? appliedCoupon
          : null
        : appliedCoupon &&
            appliedCoupon.couponcode &&
            !couponBlockedByMembership &&
            remainingAfterMembership > 0 &&
            discountAmount > 0
          ? { ...appliedCoupon, discountamount: discountAmount }
          : null;
    const remainingAfterCouponAndMember = roundToDec(Math.max(0, remainingAfterMembership - discountAmount));
    return {
      membershipDiscountAmount,
      remainingAfterMembership,
      couponBlockedByMembership,
      discountAmount,
      remainingAfterCouponAndMember,
      netSubtotal: remainingAfterCouponAndMember,
      couponSnapshot,
      membershipSnapshot,
      loyaltyPointsDiscount: 0,
      loyaltyBlockedByMembership: false,
      loyaltyBlockedByCoupon: false,
      loyaltyBlocked: false,
    };
  }

  const activeMemberObj =
    appliedMembership && (appliedMembership.valid || appliedMembership.membership || appliedMembership.memberCode)
      ? appliedMembership
      : null;
  const rawMemberDiscount = activeMemberObj
    ? Number(activeMemberObj.membershipDiscountAmount ?? activeMemberObj.membership?.discountamount ?? 0)
    : 0;
  const membershipDiscountAmount = roundToDec(Math.min(subtotal, Math.max(0, rawMemberDiscount)));
  const remainingAfterMembership = roundToDec(Math.max(0, subtotal - membershipDiscountAmount));
  const allowCouponStacking = Boolean(
    activeMemberObj?.allowCouponStacking ?? activeMemberObj?.benefits?.allowCouponStacking
  );
  const couponBlockedByMembership = Boolean(membershipDiscountAmount > 0 && !allowCouponStacking);

  const rawCouponDiscount =
    appliedCoupon && !couponBlockedByMembership && remainingAfterMembership > 0
      ? couponCalculator(appliedCoupon, remainingAfterMembership, resolvedDecimals)
      : 0;
  const discountAmount = roundToDec(Math.min(remainingAfterMembership, rawCouponDiscount));
  const remainingAfterCouponAndMember = roundToDec(Math.max(0, remainingAfterMembership - discountAmount));

  const loyaltyBlockedByMembership = Boolean(
    activeMemberObj && appliedReward && appliedReward.allowStackWithMembership === false
  );
  const loyaltyBlockedByCoupon = Boolean(
    discountAmount > 0 && appliedReward && appliedReward.allowStackWithCoupon === false
  );
  const loyaltyBlocked = loyaltyBlockedByMembership || loyaltyBlockedByCoupon;

  const rawLoyaltyDiscount =
    appliedReward && appliedReward.valid && !loyaltyBlocked && remainingAfterCouponAndMember > 0
      ? Number(appliedReward.discountAmount ?? appliedReward.loyaltySnapshot?.discountAmount ?? 0)
      : 0;
  const loyaltyPointsDiscount = roundToDec(Math.min(remainingAfterCouponAndMember, Math.max(0, rawLoyaltyDiscount)));
  const totalDiscountAmount = roundToDec(
    Math.min(subtotal, membershipDiscountAmount + discountAmount + loyaltyPointsDiscount)
  );
  const netSubtotal = roundToDec(Math.max(0, subtotal - totalDiscountAmount));

  const couponSnapshot =
    appliedCoupon &&
    appliedCoupon.couponcode &&
    !couponBlockedByMembership &&
    remainingAfterMembership > 0 &&
    discountAmount > 0
      ? {
          ...appliedCoupon,
          discountamount: discountAmount,
        }
      : null;
  const baseMembership = activeMemberObj?.membership || (activeMemberObj?.memberCode ? activeMemberObj : null);
  const membershipSnapshot = baseMembership
    ? {
        ...baseMembership,
        allowanceSavings: Number(activeMemberObj?.allowanceSavings ?? baseMembership.allowanceSavings ?? 0),
        orderDiscount: Number(activeMemberObj?.orderDiscount ?? baseMembership.discountamount ?? 0),
      }
    : null;

  return {
    membershipDiscountAmount,
    remainingAfterMembership,
    couponBlockedByMembership,
    discountAmount,
    remainingAfterCouponAndMember,
    netSubtotal,
    couponSnapshot,
    membershipSnapshot,
    loyaltyPointsDiscount,
    loyaltyBlockedByMembership,
    loyaltyBlockedByCoupon,
    loyaltyBlocked,
  };
};

/**
 * Shared parameterized cart billing calculation core.
 */
export const computeCoreCartBilling = (
  items,
  payload,
  selectedOrderType = null,
  appliedCoupon = null,
  options = {}
) => {
  const {
    decimalPlaces: decimalPlacesOverride = undefined,
    appliedMembership = null,
    appliedReward = null,
    couponCalculator = computeCouponDiscount,
    isWeightedFn = isWeightedOrderItem,
    getItemBaseAmountFn = getOrderItemBaseLineAmount,
    strictQuantityField = false,
    strictAddonPriceField = false,
    membershipMode = "customer",
    couponSnapshotMode = "customer",
    includeLoyaltyFields = true,
    emptyCartIncludeEmployeeLoyaltyZero = false,
  } = options;

  const resolvedDecimals = Number.isFinite(Number(decimalPlacesOverride))
    ? Math.max(0, Number(decimalPlacesOverride))
    : Number.isFinite(Number(payload?.decimal))
      ? Math.max(0, Number(payload.decimal))
      : 2;
  const roundToDec = (val) => parseFloat((Number(val) || 0).toFixed(resolvedDecimals));

  if (!items || items.length === 0) {
    const emptyBase = {
      subtotal: 0,
      discountAmount: 0,
      membershipDiscountAmount: 0,
      ...(includeLoyaltyFields || emptyCartIncludeEmployeeLoyaltyZero ? { loyaltyPointsDiscount: 0 } : {}),
      remainingAfterMembership: 0,
      remainingAfterCouponAndMember: 0,
      couponBlockedByMembership: false,
      ...(includeLoyaltyFields
        ? {
            loyaltyBlockedByMembership: false,
            loyaltyBlockedByCoupon: false,
            loyaltyBlocked: false,
          }
        : {}),
      netSubtotal: 0,
      coupon: null,
      membership: null,
      ...(includeLoyaltyFields ? { loyalty: null } : {}),
      beforeTaxCharges: [],
      taxRows: [],
      totalExclusiveTax: 0,
      afterTaxCharges: [],
      additionalCharges: [],
      specialDayCharges: [],
      roundoff: { status: false, roundedAmount: 0, roundtype: null, roundoffType: null },
      grandTotal: 0,
    };
    return emptyBase;
  }

  // STAGE 1: Cart Subtotal
  const useExactEmbeddedPrice = payload?.scaleBarcodeConfig?.useExactEmbeddedPrice !== false;
  const getItemQty = (item) => {
    const rawQty = Number(strictQuantityField ? item.quantity : item.quantity ?? item.qty);
    return Number.isFinite(rawQty) && rawQty > 0 ? rawQty : 1;
  };
  const getAddonPrice = (a) => Number(strictAddonPriceField ? a.price : a.price ?? a.addonprice) || 0;

  const subtotal = roundToDec(
    items.reduce((sum, item) => {
      const itemQty = getItemQty(item);
      const baseAmount = getItemBaseAmountFn(item, useExactEmbeddedPrice);
      const addonMultiplier = isWeightedFn(item) ? 1 : itemQty;
      const addonsTotal = (item.addons || []).reduce((aSum, a) => {
        if (a && a.selected !== false) return aSum + getAddonPrice(a) * addonMultiplier;
        return aSum;
      }, 0);
      return sum + baseAmount + addonsTotal;
    }, 0)
  );

  // STAGE 1B: Pre-Tax Membership, Coupon & Loyalty Discount Resolution
  const {
    membershipDiscountAmount,
    remainingAfterMembership,
    couponBlockedByMembership,
    discountAmount,
    remainingAfterCouponAndMember,
    netSubtotal,
    couponSnapshot,
    membershipSnapshot,
    loyaltyPointsDiscount,
    loyaltyBlockedByMembership,
    loyaltyBlockedByCoupon,
    loyaltyBlocked,
  } = resolvePreTaxDiscounts({
    subtotal,
    appliedMembership,
    appliedCoupon,
    appliedReward,
    resolvedDecimals,
    roundToDec,
    couponCalculator,
    membershipMode,
    couponSnapshotMode,
  });

  const discountFactor = subtotal > 0 ? netSubtotal / subtotal : 1;

  // STAGE 2: Priority Charges & BEFORE TAX Charges (percentage computed against netSubtotal)
  const { activeCharges, isSpecialDay } = resolveActiveCharges(payload);
  let totalBeforeTaxChargeAmount = 0;
  const beforeTaxCharges = activeCharges
    .filter((c) => (c.applicationtiming || "before_tax") === "before_tax")
    .map((c) => {
      const val = Number(c.chargevalue ?? c.chargeValue ?? c.val ?? c.value ?? c.price ?? c.amount) || 0;
      const isPct =
        String(c.chargetype || c.chargeType || c.type || c.charge_type || "percentage").toLowerCase().trim() ===
        "percentage";
      const amount = roundToDec(isPct ? (netSubtotal * val) / 100 : val);
      totalBeforeTaxChargeAmount = roundToDec(totalBeforeTaxChargeAmount + amount);
      return mapMappedCharge(c, amount, "before_tax", isSpecialDay);
    });

  // STAGE 3: Exclusive Taxes Calculation
  const branchTaxes = Array.isArray(payload?.branchTaxes)
    ? payload.branchTaxes
    : Array.isArray(payload?.taxes)
      ? payload.taxes
      : [];
  const orderTypeTaxes = resolveOrderTypeTaxes(payload, selectedOrderType);

  let totalExclusiveTax = 0;
  const taxSummaryMap = new Map();

  const addTaxBreakdown = (tax, baseAmount, level, itemQty = 1) => {
    if (!tax || !tax.taxname) return;
    const taxcomputation = String(tax.taxcomputation ?? "exclusive").toLowerCase();
    if (taxcomputation === "inclusive") return;

    const taxid = tax.taxid ?? tax.taxname;
    const taxname = tax.taxname;
    const taxtype = String(tax.taxtype ?? "percentage").toLowerCase() === "fixed" ? "fixed" : "percentage";
    const rate = Number(tax.price) || 0;
    const isPct = taxtype === "percentage";

    const amount = roundToDec(isPct ? (baseAmount * rate) / 100 : rate * itemQty);
    totalExclusiveTax = roundToDec(totalExclusiveTax + amount);

    if (taxSummaryMap.has(taxid)) {
      const nextAmt = roundToDec(taxSummaryMap.get(taxid).amount + amount);
      taxSummaryMap.get(taxid).amount = nextAmt;
      taxSummaryMap.get(taxid).calculatedAmount = nextAmt;
    } else {
      taxSummaryMap.set(taxid, {
        taxid,
        taxname,
        taxtype,
        taxcomputation,
        taxLevel: level || "branch",
        rate,
        price: rate,
        amount,
        calculatedAmount: amount,
        isPct,
      });
    }
  };

  for (const item of items) {
    const itemTaxes = Array.isArray(item.taxes) ? item.taxes : [];
    const itemQty = getItemQty(item);
    const isWeightItem = isWeightedFn(item);
    const addonMultiplier = isWeightItem ? 1 : itemQty;
    const lineSub = roundToDec(
      getItemBaseAmountFn(item, useExactEmbeddedPrice) +
        (item.addons || []).reduce(
          (aSum, a) => (a && a.selected !== false ? aSum + getAddonPrice(a) * addonMultiplier : aSum),
          0
        )
    );

    const dedupedTaxes = resolveApplicableItemTaxes(itemTaxes, branchTaxes, orderTypeTaxes, payload);
    item.appliedTaxes = dedupedTaxes;

    const lineRatio = subtotal > 0 ? lineSub / subtotal : 0;
    const discountedLineSub = lineSub * discountFactor;
    const lineTaxableBase = discountedLineSub + lineRatio * totalBeforeTaxChargeAmount;

    const taxQtyMultiplier = isWeightItem ? 1 : itemQty;
    dedupedTaxes.forEach((tax) => {
      addTaxBreakdown(tax, lineTaxableBase, tax.taxLevel, taxQtyMultiplier);
    });
  }

  // STAGE 4: AFTER TAX Charges
  const afterTaxBase = roundToDec(netSubtotal + totalBeforeTaxChargeAmount + totalExclusiveTax);
  let totalAfterTaxChargeAmount = 0;
  const afterTaxCharges = activeCharges
    .filter((c) => c.applicationtiming === "after_tax")
    .map((c) => {
      const val = Number(c.chargevalue ?? c.chargeValue ?? c.val ?? c.value ?? c.price ?? c.amount) || 0;
      const isPct =
        String(c.chargetype || c.chargeType || c.type || c.charge_type || "percentage").toLowerCase().trim() ===
        "percentage";
      const amount = roundToDec(isPct ? (afterTaxBase * val) / 100 : val);
      totalAfterTaxChargeAmount = roundToDec(totalAfterTaxChargeAmount + amount);
      return mapMappedCharge(c, amount, "after_tax", isSpecialDay);
    });

  const allMappedCharges = [...beforeTaxCharges, ...afterTaxCharges];
  const specialDayCharges = isSpecialDay ? allMappedCharges : [];
  const additionalCharges = !isSpecialDay ? allMappedCharges : [];

  // STAGE 5: Round Off & Grand Total
  const rawGrand = roundToDec(
    netSubtotal + totalBeforeTaxChargeAmount + totalExclusiveTax + totalAfterTaxChargeAmount
  );
  let grandTotal = rawGrand;
  let roundoffObj = { status: false, roundedAmount: 0, roundtype: null, roundoffType: null };

  if (payload?.roundoff && (payload.roundoff.status === true || payload.roundoff.status === "true")) {
    const rawRoundType = String(
      payload.roundoff.roundoffType ||
        payload.roundoff.roundtype ||
        payload.roundoff.roundOffType ||
        payload.roundoff.roundofftype ||
        "round_up"
    )
      .toLowerCase()
      .trim();

    let rType;
    if (rawRoundType === "round_down" || rawRoundType === "down" || rawRoundType.includes("down")) {
      rType = "round_down";
      grandTotal = Math.floor(rawGrand);
    } else if (
      rawRoundType === "nearest_05" ||
      rawRoundType.includes("05") ||
      rawRoundType.includes("0.05") ||
      rawRoundType.includes("5 cent")
    ) {
      rType = "nearest_05";
      grandTotal = Math.round(rawGrand / 0.05) * 0.05;
    } else if (
      rawRoundType === "nearest_10" ||
      rawRoundType.includes("10") ||
      rawRoundType.includes("0.10") ||
      rawRoundType.includes("10 cent")
    ) {
      rType = "nearest_10";
      grandTotal = Math.round(rawGrand / 0.10) * 0.10;
    } else if (
      rawRoundType === "nearest_integer" ||
      rawRoundType === "nearest" ||
      rawRoundType.includes("whole") ||
      rawRoundType.includes("integer")
    ) {
      rType = "nearest_integer";
      grandTotal = Math.round(rawGrand);
    } else {
      rType = "round_up";
      grandTotal = Math.ceil(rawGrand);
    }

    const scaleFactor = Math.pow(10, resolvedDecimals);
    grandTotal = roundToDec(Math.round(grandTotal * scaleFactor) / scaleFactor);
    const roundedDiff = roundToDec(grandTotal - rawGrand);

    roundoffObj = {
      status: true,
      roundtype: rType,
      roundoffType: rType,
      roundedAmount: roundedDiff,
    };
  }

  const rows = Array.from(taxSummaryMap.values());

  return {
    subtotal,
    discountAmount,
    membershipDiscountAmount,
    ...(includeLoyaltyFields ? { loyaltyPointsDiscount } : {}),
    remainingAfterMembership,
    remainingAfterCouponAndMember,
    couponBlockedByMembership,
    ...(includeLoyaltyFields
      ? {
          loyaltyBlockedByMembership,
          loyaltyBlockedByCoupon,
          loyaltyBlocked,
        }
      : {}),
    netSubtotal,
    coupon: couponSnapshot,
    membership: membershipSnapshot,
    ...(includeLoyaltyFields
      ? {
          loyalty:
            appliedReward && appliedReward.valid && !loyaltyBlocked && loyaltyPointsDiscount > 0
              ? {
                  pointsRedeemed: Number(appliedReward.pointsToRedeem || 0),
                  discountAmount: loyaltyPointsDiscount,
                }
              : null,
        }
      : {}),
    beforeTaxCharges,
    taxRows: rows,
    totalExclusiveTax,
    afterTaxCharges,
    additionalCharges,
    specialDayCharges,
    roundoff: roundoffObj,
    grandTotal,
  };
};
