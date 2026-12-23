/**
 * Centralized Cart Billing & Tax Breakdown Calculator for SavoryOps UserApp.
 * Delegates shared billing math to `./billingCalculatorCore`.
 */
import { computeCoreCartBilling } from "./billingCalculatorCore";

export const computeCartBilling = (
  items,
  payload,
  selectedOrderType = null,
  appliedCoupon = null,
  appliedMembership = null,
  appliedReward = null
) =>
  computeCoreCartBilling(items, payload, selectedOrderType, appliedCoupon, {
    appliedMembership,
    appliedReward,
  });
