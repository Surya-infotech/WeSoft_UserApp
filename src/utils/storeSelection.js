import AsyncStorage from '@react-native-async-storage/async-storage';

const normalizeStoredId = (val) => {
    if (val === null || val === undefined) return null;
    const str = String(val).trim();
    return str && str !== 'null' && str !== 'undefined' ? str : null;
};

/**
 * Resolves the active customer/business/branch selection from AsyncStorage,
 * requiring a non-expired branch selection before treating a business as active.
 */
export const resolveActiveStoreSelection = async (backendUrl) => {
    const [
        [, rawCustId],
        [, rawBizId],
        [, rawBizJson],
        [, rawBranchId],
        [, rawBranchObjId],
        [, rawOwnerId],
        [, rawOwnerAltId],
        [, rawSelectionExpiry],
    ] = await AsyncStorage.multiGet([
        'customerid',
        'selectedBusinessid',
        'selectedBusinessId',
        'selectedBranchid',
        'selectedBranchId',
        'ownerid',
        'owner_id',
        'selectionExpiry',
    ]);

    const customerId = normalizeStoredId(rawCustId);
    const expiryTs = rawSelectionExpiry ? parseInt(rawSelectionExpiry, 10) : NaN;
    const isSelectionExpired = Number.isFinite(expiryTs) && Date.now() > expiryTs;

    const branchId = isSelectionExpired
        ? null
        : (normalizeStoredId(rawBranchId) || normalizeStoredId(rawBranchObjId));
    const ownerId = isSelectionExpired ? null : (normalizeStoredId(rawOwnerId) || normalizeStoredId(rawOwnerAltId));

    let businessId = null;
    if (branchId) {
        businessId = normalizeStoredId(rawBizId);
        if (!businessId && rawBizJson) {
            try {
                const parsedBiz = JSON.parse(rawBizJson);
                businessId = normalizeStoredId(parsedBiz?.businessid);
            } catch {
                // ignore invalid JSON
            }
        }
    }

    if (!businessId && ownerId && branchId && backendUrl) {
        try {
            const branchRes = await fetch(`${backendUrl}/Customer/Home/GetBranchDetails/${ownerId}/${branchId}`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
            });
            if (branchRes.ok) {
                const bDetails = await branchRes.json().catch(() => null);
                if (bDetails?.businessid != null) {
                    businessId = normalizeStoredId(bDetails.businessid);
                    if (businessId) {
                        AsyncStorage.setItem('selectedBusinessid', businessId).catch(() => { });
                    }
                }
            }
        } catch {
            // ignore branch backfill errors
        }
    }

    return { customerId, businessId, branchId };
};
