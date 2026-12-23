import moment from 'moment-timezone';
import * as FileSystem from 'expo-file-system/legacy';
import { formatPrice as formatPriceCentralized } from './currencyFormatter';
import {
    consolidateOrderItems,
    isWeightedOrderItem,
    formatOrderItemWeightLabel,
    getOrderItemAddonMultiplier,
    getOrderItemBaseAmount,
    formatRemainingPaymentMethodLabel,
} from './orderStatusHelpers';

const logoCache = new Map();


const escapeHtmlAttr = (value) =>
    String(value)
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;');

const getInvoiceLogoUrl = async (orderData) => {
    let rawUrl = orderData?.logourl;
    if (rawUrl && typeof rawUrl === 'object') {
        rawUrl = rawUrl.url || rawUrl.uri || rawUrl.secure_url || null;
    }

    if (typeof rawUrl !== 'string' || rawUrl.trim() === '') {
        return null;
    }

    const cleanUrl = rawUrl.trim();

    // Already a data URI or local file URI
    if (cleanUrl.startsWith('data:') || cleanUrl.startsWith('file:')) {
        return cleanUrl;
    }

    if (logoCache.has(cleanUrl)) {
        return logoCache.get(cleanUrl);
    }

    try {
        const extMatch = cleanUrl.match(/\.([a-zA-Z0-9]+)(?:\?.*)?$/);
        const ext = extMatch ? extMatch[1].toLowerCase() : 'png';
        const tempFilename = `invoice_logo_${Date.now()}.${ext}`;
        const baseDir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
        const targetDir = baseDir?.endsWith('/') ? baseDir : `${baseDir}/`;
        const tempUri = `${targetDir}${tempFilename}`;

        const downloadResult = await FileSystem.downloadAsync(cleanUrl, tempUri);
        if (downloadResult?.status === 200 && downloadResult.uri) {
            const base64 = await FileSystem.readAsStringAsync(downloadResult.uri, {
                encoding: FileSystem.EncodingType.Base64,
            });
            FileSystem.deleteAsync(downloadResult.uri, { idempotent: true }).catch(() => { });
            if (base64) {
                let mime = 'image/png';
                if (base64.startsWith('/9j/')) {
                    mime = 'image/jpeg';
                } else if (base64.startsWith('iVBOR')) {
                    mime = 'image/png';
                } else if (base64.startsWith('R0lGOD')) {
                    mime = 'image/gif';
                } else if (base64.startsWith('UklGR')) {
                    mime = 'image/webp';
                } else if (base64.startsWith('PHN2Zy') || base64.startsWith('PD94b')) {
                    mime = 'image/svg+xml';
                } else if (ext === 'jpg' || ext === 'jpeg') {
                    mime = 'image/jpeg';
                } else if (ext === 'webp') {
                    mime = 'image/webp';
                }
                const dataUri = `data:${mime};base64,${base64}`;
                logoCache.set(cleanUrl, dataUri);
                return dataUri;
            }
        }
    } catch (e) {
        console.log('Failed to convert logourl to base64, using raw URL fallback:', e);
    }

    return cleanUrl;
};

const formatPriceForPDF = (price, currencySymbol, currencyPosition, thousandSeparator, decimalSeparator, currencyDecimal) => {
    return formatPriceCentralized(price, currencySymbol, currencyPosition, thousandSeparator, decimalSeparator, currencyDecimal);
};

const formatOrderDateForPDF = (dateString, dateFormat, timeFormat, timeZone) => {
    const normalizedDateFmt = String(dateFormat || 'DD/MM/YYYY')
        .trim()
        .replace(/yyyy/g, 'YYYY')
        .replace(/yy/g, 'YY')
        .replace(/dd/g, 'DD');
    const combinedFormat = `${normalizedDateFmt} ${timeFormat}`;
    return moment.tz(dateString, timeZone).format(combinedFormat);
};

export const generateInvoiceHTML = async (orderData, dateFormat, timeFormat, timeZone, getTranslation, invoiceGeneratedAt = new Date().toISOString()) => {
    const formatPrice = (price) => {
        return formatPriceForPDF(price, orderData.currencysymbol, orderData.currencyposition,
            orderData.thousandseparator, orderData.decimalseparator, orderData.decimal);
    };

    const notAvailableText = getTranslation("notavailable");
    const formatCustomerField = (value) => {
        if (value === undefined || value === null) return notAvailableText;
        const normalized = typeof value === 'string' ? value.trim() : value.toString();
        return normalized === '' ? notAvailableText : normalized;
    };

    // Build table details HTML from areatabledetails or tableno/areaname (legacy)
    const getTableDetailsHTML = () => {
        const areaDetails = orderData.areatabledetails;
        if (Array.isArray(areaDetails) && areaDetails.length > 0) {
            return areaDetails.map((area) => {
                const tableNos = (area.tables && area.tables.length)
                    ? area.tables.map((t) => t.tableno).join(', ')
                    : '';
                return `<div class="info-item"><span class="info-label">${area.areaname || ''}:</span><span class="info-value">${tableNos || '-'}</span></div>`;
            }).join('');
        }
        if (orderData.tableno || orderData.areaname) {
            return `<div class="info-item"><span class="info-label">${getTranslation("tableno")}:</span><span class="info-value">${orderData.tableno || ''} ${orderData.areaname ? `(${orderData.areaname})` : ''}</span></div>`;
        }
        return '';
    };
    const tableDetailsHTML = getTableDetailsHTML();

    const formattedInvoiceGeneratedAt = formatOrderDateForPDF(invoiceGeneratedAt, dateFormat, timeFormat, timeZone);
    const invoiceLogoUrl = await getInvoiceLogoUrl(orderData);
    const invoiceLogoHtml = invoiceLogoUrl
        ? `<img class="logo" src="${escapeHtmlAttr(invoiceLogoUrl)}" alt="Logo" />`
        : '';

    const rawCustomerEmail = orderData?.customerEmail ?? orderData?.customer?.email ?? '';
    const customerEmail = typeof rawCustomerEmail === 'string'
        ? rawCustomerEmail.trim()
        : (rawCustomerEmail ? String(rawCustomerEmail).trim() : '');
    const hasCustomerEmail = customerEmail !== '' && customerEmail.toLowerCase() !== 'n/a';

    const branchDetails = orderData.branchdetails || null;
    const formatBranchAddress = (details) => {
        if (!details || typeof details !== 'object') return '';
        const address = (details.address || '').trim();
        const cityname = (details.cityname || '').trim();
        const statename = (details.statename || '').trim();
        const postalcode = (details.postalcode || '').trim();
        const countryname = (details.countryname || '').trim();

        let cityStateZip = [cityname, statename].filter(Boolean).join(', ');
        if (postalcode) {
            cityStateZip = cityStateZip ? `${cityStateZip} - ${postalcode}` : postalcode;
        }
        const fullAddress = [address, cityStateZip, countryname].filter(Boolean).join(', ');
        return fullAddress || '';
    };
    const branchAddressDisplay = formatBranchAddress(branchDetails);
    const branchPhoneDisplay = branchDetails?.phone ? String(branchDetails.phone).trim() : '';

    let pdfContent = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <style>
        @page {
            size: A4;
            margin-top: 10mm;
        }
        .order-info {
            margin-bottom: 15px;
            width: 100%;
            box-sizing: border-box;
        }
        .order-info-row-full {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            justify-content: space-between;
            gap: 15px;
        }
        .order-info-row-full .info-item {
            display: flex;
            align-items: center;
            padding: 0;
        }
        .header-date {
            position: absolute;
            right: 15px;
            bottom: 15px;
            text-align: right;
            font-size: 11px;
            color: #444;
        }
        body { 
            font-family: Arial, sans-serif; 
            margin: 0; 
            padding: 10px;
            background-color: #f8f8f8;
            color: #333;
            font-size: 12px;
            line-height: 1.3;
        }
        .header { 
            text-align: center; 
            border-bottom: 2px solid #28a745; 
            padding-bottom: 10px; 
            margin-bottom: 15px;
            background-color: white;
            padding: 15px;
            border-radius: 6px;
            box-shadow: 0 1px 3px rgba(0,0,0,0.1);
            position: relative;
            min-height: 80px;
        }
        .logo {
            position: absolute;
            left: 15px;
            top: 15px;
            width: 80px;
            height: 80px;
            object-fit: contain;
        }
        .header-content {
            margin: 0 95px;
        }
        .header h1 {
            color: #28a745;
            margin: 0 0 5px 0;
            font-size: 20px;
        }
        .header h2 {
            color: #333;
            margin: 0 0 5px 0;
            font-size: 16px;
        }
        .header p {
            margin: 0;
            font-size: 12px;
            color: #555;
            font-weight: 500;
        }
        .info-row-wrapper {
            display: flex;
            gap: 15px;
            margin-bottom: 15px;
            flex-wrap: wrap;
        }
        .info-card {
            flex: 1 1 0;
            background-color: white;
            padding: 12px;
            border-radius: 6px;
            box-shadow: 0 1px 3px rgba(0,0,0,0.1);
            min-width: 0;
        }
        .info-card h3 {
            color: #28a745;
            border-bottom: 1px solid #eee;
            padding-bottom: 5px;
            margin: 0 0 10px 0;
            font-size: 14px;
        }
        .info-list {
            display: flex;
            flex-direction: column;
            gap: 3px;
        }
        .info-item {
            display: flex;
            align-items: center;
            padding: 2px 0;
        }
        .info-label {
            font-weight: bold;
            color: #555;
            font-size: 11px;
        }
        .info-value {
            color: #333;
            font-size: 11px;
            margin-left: 5px;
        }
        .status-badge {
            background-color: #28a745;
            color: white;
            padding: 2px 6px;
            border-radius: 8px;
            font-size: 10px;
            font-weight: bold;
            margin-left: 5px;
        }
        .status-unpaid {
            background-color: #dc3545;
            color: white;
        }
        .status-paid {
            background-color: #28a745;
            color: white;
        }
        .status-refunded {
            background-color: #8b5cf6;
            color: white;
        }
        .status-void {
            background-color: #64748b;
            color: white;
        }
        .items-table { 
            width: 100%; 
            border-collapse: collapse; 
            margin-bottom: 15px;
            background-color: white;
            border-radius: 6px;
            overflow: hidden;
            box-shadow: 0 1px 3px rgba(0,0,0,0.1);
            font-size: 11px;
        }
        .items-table th, .items-table td { 
            border: 1px solid #ddd; 
            padding: 6px; 
            text-align: left; 
        }
        .price-column, .amount-column {
            text-align: right !important;
        }
        .items-table th { 
            background-color: #28a745; 
            color: white;
            font-weight: bold;
            font-size: 11px;
        }
        .items-table tr:nth-child(even) {
            background-color: #f9f9f9;
        }
        .addon-item { 
            margin-left: 15px; 
            font-style: italic; 
            color: #666; 
            font-size: 10px;
        }
        .summary { 
            margin-top: 15px;
            background-color: white;
            padding: 15px;
            border-radius: 6px;
            box-shadow: 0 1px 3px rgba(0,0,0,0.1);
        }
        .summary h3 {
            color: #28a745;
            border-bottom: 1px solid #eee;
            padding-bottom: 5px;
            margin: 0 0 10px 0;
            font-size: 14px;
        }
        .summary-row { 
            display: flex; 
            justify-content: space-between; 
            margin-bottom: 5px;
            padding: 2px 0;
            font-size: 11px;
        }
        .total-row { 
            font-weight: bold; 
            font-size: 14px; 
            border-top: 2px solid #28a745; 
            padding-top: 8px;
            margin-top: 8px;
            color: #28a745;
        }
        .cancelled-section-title {
            color: #dc2626;
            margin: 18px 0 10px 0;
            font-size: 14px;
            font-weight: bold;
            display: flex;
            align-items: center;
            gap: 6px;
        }
        .cancelled-items-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 15px;
            background-color: #ffffff;
            border-radius: 6px;
            overflow: hidden;
            border: 1px solid #fecaca;
            box-shadow: 0 1px 3px rgba(0,0,0,0.1);
            font-size: 11px;
        }
        .cancelled-items-table th {
            background-color: #dc2626;
            color: #ffffff;
            font-weight: bold;
            font-size: 11px;
            padding: 6px 8px;
            border: 1px solid #dc2626;
            text-align: left;
        }
        .cancelled-items-table td {
            border: 1px solid #fee2e2;
            padding: 6px 8px;
            text-align: left;
            vertical-align: top;
        }
        .cancelled-items-table tr:nth-child(even) {
            background-color: #fffbfb;
        }
        .cancelled-badge {
            display: inline-block;
            background-color: #fee2e2;
            color: #dc2626;
            border: 1px solid #fca5a5;
            border-radius: 4px;
            padding: 1px 6px;
            font-size: 9px;
            font-weight: bold;
            margin-left: 6px;
            text-transform: uppercase;
            letter-spacing: 0.3px;
            vertical-align: middle;
        }
        .cancelled-item-name {
            color: #991b1b;
        }
        .cancellation-info-box {
            margin-top: 6px;
            padding: 6px 8px;
            background-color: #fef2f2;
            border: 1px solid #fecaca;
            border-radius: 4px;
            font-size: 10px;
            color: #7f1d1d;
            line-height: 1.45;
        }
        .cancellation-meta-row {
            display: flex;
            flex-wrap: wrap;
            gap: 4px;
            margin-bottom: 2px;
        }
        .cancellation-meta-row:last-child {
            margin-bottom: 0;
        }
        .cancellation-meta-row .meta-label {
            font-weight: bold;
            color: #b91c1c;
        }
        .cancellation-meta-row .meta-value {
            color: #450a0a;
        }
        .cancelled-price-text {
            color: #991b1b;
        }
        .refund-deduction-row {
            font-weight: bold;
            color: #dc2626;
            background-color: #fef2f2;
            padding: 4px 6px;
            border-radius: 4px;
            margin-top: 6px;
            border: 1px dashed #fca5a5;
        }
        .net-total-row {
            font-weight: bold;
            font-size: 13px;
            color: #1e293b;
            border-top: 2px solid #28a745;
            padding-top: 6px;
            margin-top: 6px;
        }
        .special-instructions { 
            color: #dc3545; 
            font-style: italic; 
            margin-top: 3px;
            font-size: 10px;
        }
        .footer {
            margin-top: 15px; 
            text-align: center; 
            color: #666;
            background-color: white;
            padding: 12px;
            border-radius: 6px;
            box-shadow: 0 1px 3px rgba(0,0,0,0.1);
            font-size: 10px;
        }
        .footer p {
            margin: 3px 0;
        }
        @media print {
            body {
                background-color: white;
                margin: 0;
                padding: 0;
            }
            .header, .info-card, .summary, .footer {
                box-shadow: none;
                border: 1px solid #ddd;
            }
        }
    </style>
</head>
<body>
    <div class="header">
        ${invoiceLogoHtml}
        <div class="header-content"${!invoiceLogoHtml ? ' style="margin-left: 15px;"' : ''}>
            <h1>${getTranslation('invoice')}</h1>
            <h2>${orderData.businessname}</h2>
            ${orderData.branchname ? `<p>${escapeHtmlAttr(orderData.branchname)}</p>` : ''}
        </div>
        <div class="header-date">
            <span>${formattedInvoiceGeneratedAt}</span>
        </div>
    </div>

    <!-- Customer Info & Business Info Cards Side-by-Side (Row 1) -->
    <div class="info-row-wrapper">
        <div class="customer-info info-card">
            <h3>${getTranslation("customerinfo")}</h3>
            <div class="info-list">
                <div class="info-item">
                    <span class="info-label">${getTranslation("customername")}:</span>
                    <span class="info-value">${formatCustomerField(orderData.customerName)}</span>
                </div>
                <div class="info-item">
                    <span class="info-label">${getTranslation("customerphone")}:</span>
                    <span class="info-value">${formatCustomerField(orderData.customerPhone)}</span>
                </div>
                ${hasCustomerEmail ? `
                <div class="info-item">
                    <span class="info-label">${getTranslation("customeremail")}:</span>
                    <span class="info-value">${escapeHtmlAttr(customerEmail)}</span>
                </div>` : ''}
            </div>
        </div>

        <div class="business-info info-card">
            <h3>${getTranslation("businessinfo")}</h3>
            <div class="info-list">
                <div class="info-item">
                    <span class="info-label">${getTranslation("phonenumber")}:</span>
                    <span class="info-value">${escapeHtmlAttr(branchPhoneDisplay)}</span>
                </div>
                <div class="info-item">
                    <span class="info-label">${getTranslation("address")}:</span>
                    <span class="info-value">${escapeHtmlAttr(branchAddressDisplay)}</span>
                </div>
                ${tableDetailsHTML ? `
                <div style="margin-top: 8px; padding-top: 8px; border-top: 1px solid #eee;">
                    <div class="info-item" style="margin-bottom: 6px;"><span class="info-label" style="font-weight: bold; color: #28a745;">${getTranslation("tabledetails")}</span></div>
                    ${tableDetailsHTML}
                </div>
                ` : ''}
            </div>
        </div>
    </div>

    <!-- Order Info Card Full Width (Row 2) -->
    <div class="order-info info-card">
        <h3>${getTranslation("orderinfo")}</h3>
        <div class="order-info-row-full">
            <div class="info-item">
                <span class="info-label">${getTranslation("orderno")}:</span>
                <span class="info-value">#${orderData.orderno}</span>
            </div>
            <div class="info-item">
                <span class="info-label">${getTranslation("ordertype")}:</span>
                <span class="info-value">${getTranslation(orderData.ordertype)}</span>
            </div>
            <div class="info-item">
                <span class="info-label">${getTranslation("orderdate")}:</span>
                <span class="info-value">${orderData.createdAtDateTimeFormatted || formatOrderDateForPDF(orderData.createdAt, dateFormat, timeFormat, timeZone)}</span>
            </div>
            <div class="info-item">
                <span class="info-label">${getTranslation("payment")}:</span>
                <span class="status-badge status-${orderData.paymentstatus.toLowerCase().replace(/\s+/g, '-')}">${getTranslation(orderData.paymentstatus)}</span>
            </div>
        </div>
    </div>

    <h3 style="color: #28a745; margin: 0 0 10px 0; font-size: 14px;">${getTranslation("itemordered")}</h3>
    <table class="items-table">
        <thead>
            <tr>
                <th>${getTranslation("items")}</th>
                <th>${getTranslation("qty")}</th>
                <th class="price-column">${getTranslation("price")}</th>
                <th class="amount-column">${getTranslation("total")}</th>
            </tr>
        </thead>
        <tbody>`;

    const isOrderCancelled = String(orderData?.orderstatus || orderData?.orderStatus || '').toLowerCase() === 'cancelled';
    const isItemCancelled = (product) => String(product.itemstatus || product.itemStatus || product.status || '').toLowerCase() === 'cancelled';
    const rawProducts = (Array.isArray(orderData.products) && orderData.products.length > 0
        ? orderData.products
        : (Array.isArray(orderData.items) ? orderData.items : []));
    const allProducts = consolidateOrderItems(rawProducts, orderData.decimal || 2);

    const activeProducts = allProducts.filter(product => isOrderCancelled || !isItemCancelled(product));
    const cancelledProducts = isOrderCancelled ? [] : allProducts.filter(product => isItemCancelled(product));

    if (activeProducts.length > 0) {
        activeProducts.forEach((product) => {
            const productName = product.productname || product.itemname || product.name || '';
            const productPrice = product.price;
            const isWeighted = isWeightedOrderItem(product);
            const productQuantityDisplay = isWeighted
                ? formatOrderItemWeightLabel(product)
                : (product.quantity || product.qty || 1);
            const productUnitPriceDisplay = isWeighted
                ? `${formatPrice(productPrice)}/${product.weightUnit || 'kg'}`
                : formatPrice(productPrice);
            const regularTotal = getOrderItemBaseAmount(product);
            const productAmount = isOrderCancelled
                ? (product.amount !== undefined && Number(product.amount) > 0 ? product.amount : regularTotal)
                : (product.amount !== undefined ? product.amount : regularTotal);

            const isDeal = Boolean(
                product.isDeal ||
                product.isdeal ||
                product.bundletype ||
                product.bundleType ||
                (Array.isArray(product.bundleItems) && product.bundleItems.length > 0)
            );
            const bundletype = product.bundletype || product.bundleType || (isDeal ? 'Deal' : null);
            const bundleItems = Array.isArray(product.bundleItems) ? product.bundleItems : (Array.isArray(product.bundleitems) ? product.bundleitems : []);

            let dealTagHtml = '';
            if (isDeal) {
                const dealLabel = bundletype ? getTranslation(bundletype.toLowerCase()) : getTranslation("deal");
                dealTagHtml = ` <span style="display: inline-block; background-color: #FEF3C7; color: #D97706; border: 1px solid #FCD34D; border-radius: 4px; padding: 1px 6px; font-size: 9px; font-weight: bold; margin-left: 4px; text-transform: uppercase;">${dealLabel}</span>`;
            }

            let bundleItemsHtml = '';
            if (bundleItems.length > 0) {
                const includedItemsLabel = getTranslation("includeditems");
                bundleItemsHtml = `
                    <div style="margin-top: 6px; padding: 6px 8px; background-color: #F0FDF4; border: 1px solid #DCFCE7; border-radius: 6px;">
                        <div style="font-size: 9px; font-weight: bold; color: #166534; text-transform: uppercase; margin-bottom: 4px; display: flex; align-items: center; gap: 4px;">
                            <span style="display: inline-block; width: 5px; height: 5px; border-radius: 50%; background-color: #16A34A; margin-right: 4px;"></span>
                            ${includedItemsLabel} (${bundleItems.length})
                        </div>
                        <div style="display: flex; flex-direction: column; gap: 3px;">
                            ${bundleItems.map(bi => {
                    const isUnlim = Boolean(bi.isunlimited ?? bi.isUnlimited ?? (String(bundletype || '').toLowerCase() === 'unlimited'));
                    const badgeHtml = isUnlim
                        ? '<span style="background-color: #FEF3C7; color: #D97706; font-weight: bold; padding: 0 4px; border-radius: 3px; font-size: 11px; line-height: 1;">&infin;</span>'
                        : `<span style="background-color: #DCFCE7; color: #16A34A; font-weight: bold; padding: 0 4px; border-radius: 3px; font-size: 9px;">${bi.qty || bi.quantity || 1}x</span>`;
                    return `
                                    <div style="display: flex; align-items: center; gap: 5px; font-size: 10px; color: #374151; background: #ffffff; border: 1px solid #E5E7EB; border-radius: 4px; padding: 2px 6px;">
                                        ${badgeHtml}
                                        <span>${bi.itemname || bi.name || ''}</span>
                                    </div>
                                `;
                }).join('')}
                        </div>
                    </div>
                `;
            }

            pdfContent += `
            <tr>
                <td>
                    <strong>${productName}</strong>${dealTagHtml}${bundleItemsHtml}`;

            if (product.addons && product.addons.length > 0) {
                product.addons.forEach(addon => {
                    const addonName = addon.addonname || addon.name || '';
                    const addonPrice = addon.addonprice || addon.price || 0;
                    pdfContent += `<br><span class="addon-item">+ ${addonName} (${formatPrice(addonPrice)})</span>`;
                });
            }

            if (product.specialInstructions) {
                pdfContent += `<br><span class="special-instructions">${getTranslation("specialinstructions")}: ${product.specialInstructions}</span>`;
            }

            pdfContent += `
                </td>
                <td>${productQuantityDisplay}</td>
                <td class="price-column">${productUnitPriceDisplay}</td>
                <td class="amount-column">${formatPrice(productAmount)}</td>
            </tr>`;
        });
    } else {
        pdfContent += `
        <tr>
            <td colspan="4" style="text-align: center; color: #888; padding: 12px;">
                ${getTranslation("noitemfound")}
            </td>
        </tr>`;
    }

    pdfContent += `
        </tbody>
    </table>`;

    if (cancelledProducts.length > 0) {
        pdfContent += `
        <h3 class="cancelled-section-title">${getTranslation("cancelleditems")}</h3>
        <table class="cancelled-items-table">
            <thead>
                <tr>
                    <th>${getTranslation("items")}</th>
                    <th style="text-align: center;">${getTranslation("qty")}</th>
                    <th class="price-column">${getTranslation("price")}</th>
                    <th class="amount-column">${getTranslation("total")}</th>
                </tr>
            </thead>
            <tbody>`;

        cancelledProducts.forEach((product) => {
            const productName = product.productname || product.itemname || product.name || getTranslation("item");
            const productPrice = product.price || 0;
            const isWeighted = isWeightedOrderItem(product);
            const productQuantityDisplay = isWeighted
                ? formatOrderItemWeightLabel(product)
                : (product.quantity || product.qty || 1);
            const productUnitPriceDisplay = isWeighted
                ? `${formatPrice(productPrice)}/${product.weightUnit || 'kg'}`
                : formatPrice(productPrice);
            const regularTotal = getOrderItemBaseAmount(product);
            const productAmount = product.amount !== undefined && Number(product.amount) > 0 ? product.amount : regularTotal;

            const isDeal = Boolean(
                product.isDeal ||
                product.isdeal ||
                product.bundletype ||
                product.bundleType ||
                (Array.isArray(product.bundleItems) && product.bundleItems.length > 0)
            );
            const bundletype = product.bundletype || product.bundleType || (isDeal ? 'Deal' : null);
            const bundleItems = Array.isArray(product.bundleItems) ? product.bundleItems : (Array.isArray(product.bundleitems) ? product.bundleitems : []);

            let dealTagHtml = '';
            if (isDeal) {
                const dealLabel = bundletype ? getTranslation(bundletype.toLowerCase()) : getTranslation("deal");
                dealTagHtml = ` <span style="display: inline-block; background-color: #FEF3C7; color: #D97706; border: 1px solid #FCD34D; border-radius: 4px; padding: 1px 6px; font-size: 9px; font-weight: bold; margin-left: 4px; text-transform: uppercase;">${dealLabel}</span>`;
            }

            let bundleItemsHtml = '';
            if (bundleItems.length > 0) {
                const includedItemsLabel = getTranslation("includeditems");
                bundleItemsHtml = `
                    <div style="margin-top: 6px; padding: 6px 8px; background-color: #F0FDF4; border: 1px solid #DCFCE7; border-radius: 6px;">
                        <div style="font-size: 9px; font-weight: bold; color: #166534; text-transform: uppercase; margin-bottom: 4px; display: flex; align-items: center; gap: 4px;">
                            <span style="display: inline-block; width: 5px; height: 5px; border-radius: 50%; background-color: #16A34A; margin-right: 4px;"></span>
                            ${includedItemsLabel} (${bundleItems.length})
                        </div>
                        <div style="display: flex; flex-direction: column; gap: 3px;">
                            ${bundleItems.map(bi => {
                    const isUnlim = Boolean(bi.isunlimited ?? bi.isUnlimited ?? (String(bundletype || '').toLowerCase() === 'unlimited'));
                    const badgeHtml = isUnlim
                        ? '<span style="background-color: #FEF3C7; color: #D97706; font-weight: bold; padding: 0 4px; border-radius: 3px; font-size: 11px; line-height: 1;">&infin;</span>'
                        : `<span style="background-color: #DCFCE7; color: #16A34A; font-weight: bold; padding: 0 4px; border-radius: 3px; font-size: 9px;">${bi.qty || bi.quantity || 1}x</span>`;
                    return `
                                    <div style="display: flex; align-items: center; gap: 5px; font-size: 10px; color: #374151; background: #ffffff; border: 1px solid #E5E7EB; border-radius: 4px; padding: 2px 6px;">
                                        ${badgeHtml}
                                        <span>${bi.itemname || bi.name || ''}</span>
                                    </div>
                                `;
                }).join('')}
                        </div>
                    </div>
                `;
            }

            let addonsHtml = '';
            if (product.addons && product.addons.length > 0) {
                product.addons.forEach(addon => {
                    const addonName = addon.addonname || addon.name || '';
                    const addonPrice = addon.addonprice || addon.price || 0;
                    addonsHtml += `<br><span class="addon-item">+ ${addonName} (${formatPrice(addonPrice)})</span>`;
                });
            }

            let specialInstructionsHtml = '';
            if (product.specialInstructions) {
                specialInstructionsHtml = `<br><span class="special-instructions">${getTranslation("specialinstructions")}: ${product.specialInstructions}</span>`;
            }

            const cancelReason = product.cancelreason || product.cancelReason || product.reason || "";
            const cancelledBy = product.cancelledby || product.cancelledBy || "";
            const cancelledAt = product.cancelledat || product.cancelledtime || product.cancelledTime || product.cancelledAt || null;

            let cancellationBoxHtml = '';
            if (cancelReason || cancelledBy || cancelledAt) {
                cancellationBoxHtml = `
                    <div class="cancellation-info-box">
                        ${cancelReason ? `<div class="cancellation-meta-row"><span class="meta-label">${getTranslation("cancellationreason")}:</span> <span class="meta-value">${cancelReason}</span></div>` : ''}
                        ${cancelledBy ? `<div class="cancellation-meta-row"><span class="meta-label">${getTranslation("cancelledby")}:</span> <span class="meta-value">${cancelledBy}</span></div>` : ''}
                        ${cancelledAt ? `<div class="cancellation-meta-row"><span class="meta-label">${getTranslation("cancelledtime")}:</span> <span class="meta-value">${product.cancelledAtDateTimeFormatted || formatOrderDateForPDF(cancelledAt, dateFormat, timeFormat, timeZone)}</span></div>` : ''}
                    </div>
                `;
            }

            pdfContent += `
            <tr>
                <td>
                    <strong class="cancelled-item-name">${productName}</strong>
                    <span class="cancelled-badge">${getTranslation("cancelled")}</span>
                    ${dealTagHtml}
                    ${bundleItemsHtml}
                    ${addonsHtml}
                    ${specialInstructionsHtml}
                    ${cancellationBoxHtml}
                </td>
                <td style="text-align: center;">${productQuantityDisplay}</td>
                <td class="price-column cancelled-price-text">${productUnitPriceDisplay}</td>
                <td class="amount-column cancelled-price-text">${formatPrice(productAmount)}</td>
            </tr>`;
        });

        pdfContent += `
            </tbody>
        </table>`;
    }

    pdfContent += `
    <div class="summary">
        <h3>${getTranslation("billsummary")}</h3>
        <div class="summary-row">
            <span>${getTranslation("subtotal")}</span>
            <span>${formatPrice(orderData.subtotalprice)}</span>
        </div>`;

    // Pre-Tax Membership & Coupon Discounts (parity with Website orderInvoiceGenerator.js)
    const memberObj = orderData?.membership || null;
    const memberAllowanceSave = Number(memberObj?.allowanceSavings || 0);
    const memberPlanSave = Number(memberObj?.discountamount || 0);
    const memberDiscountVal = Number(
        orderData?.membershipDiscountAmount ??
        ((memberPlanSave + memberAllowanceSave) || 0)
    ) || 0;
    const memberBadgeName = memberObj?.badgeText || memberObj?.planName || memberObj?.planname || getTranslation("vip");
    const memberCodeLabel = memberObj?.memberCode
        ? ` (${memberBadgeName} · ${memberObj.memberCode})`
        : (memberObj?.planName || memberObj?.planname)
            ? ` (${memberObj.planName || memberObj.planname})`
            : '';
    const showMembershipRow = memberDiscountVal > 0;
    if (showMembershipRow) {
        pdfContent += `
        <div class="summary-row" style="color: #028802; font-weight: 600;">
            <span>${getTranslation("membership")}${memberCodeLabel}</span>
            <span>- ${formatPrice(memberDiscountVal)}</span>
        </div>`;
        if (memberAllowanceSave > 0 && memberPlanSave > 0) {
            pdfContent += `
        <div class="summary-row" style="font-size: 10px; color: #64748b;">
            <span>${getTranslation("freeitems")} ${formatPrice(memberAllowanceSave)} · ${getTranslation("plan")} ${formatPrice(memberPlanSave)}</span>
            <span></span>
        </div>`;
        }
    }

    const couponDiscountAmt = Number(orderData?.discountAmount ?? orderData?.coupon?.discountamount ?? 0) || 0;
    const invoiceSubtotalNum = Number(orderData?.subtotalprice ?? 0) || 0;
    const afterMembershipVal = Math.max(0, invoiceSubtotalNum - memberDiscountVal);
    if (memberDiscountVal > 0 && couponDiscountAmt > 0) {
        pdfContent += `
        <div class="summary-row" style="font-size: 10.5px; color: #64748b;">
            <span>${getTranslation("aftermembership")}</span>
            <span>${formatPrice(afterMembershipVal)}</span>
        </div>`;
    }

    if (couponDiscountAmt > 0) {
        const couponPctSuffix =
            String(orderData?.coupon?.discounttype || '').toLowerCase() === 'percentage' &&
                Number(orderData?.coupon?.discountvalue) > 0
                ? ` · ${orderData.coupon.discountvalue}%`
                : '';
        const codeLabel = orderData?.coupon?.couponcode
            ? ` (${orderData.coupon.couponcode}${couponPctSuffix})`
            : '';
        pdfContent += `
        <div class="summary-row" style="color: #059669; font-weight: 600;">
            <span>${getTranslation("discount")}${codeLabel}</span>
            <span>- ${formatPrice(couponDiscountAmt)}</span>
        </div>`;
    }

    const loyaltyDiscountAmt = Number(orderData?.loyaltyPointsDiscount ?? orderData?.loyalty?.discountAmount ?? 0) || 0;
    if (loyaltyDiscountAmt > 0) {
        const ptsLabel = orderData?.loyalty?.pointsRedeemed > 0
            ? ` (${orderData.loyalty.pointsRedeemed} ${getTranslation("loyaltypointsabbr")})`
            : '';
        pdfContent += `
        <div class="summary-row" style="color: #d97706; font-weight: 600;">
            <span>${getTranslation("loyaltypointsdiscount")}${ptsLabel}</span>
            <span>- ${formatPrice(loyaltyDiscountAmt)}</span>
        </div>`;
    }

    if (memberDiscountVal > 0 || couponDiscountAmt > 0 || loyaltyDiscountAmt > 0) {
        pdfContent += `
        <div class="summary-row" style="font-weight: 600;">
            <span>${getTranslation("netsubtotal")}</span>
            <span>${formatPrice(Math.max(0, afterMembershipVal - couponDiscountAmt - loyaltyDiscountAmt))}</span>
        </div>`;
    }

    // Before-tax charges
    const beforeTaxCharges = (orderData?.additionalCharges || [])
        .concat(orderData?.specialDayCharges || [])
        .filter((c) => c.applicationtiming === "before_tax");
    beforeTaxCharges.forEach((chg) => {
        const rawVal = chg.chargevalue ?? chg.val ?? chg.value;
        const valLabel = rawVal != null && rawVal !== ""
            ? (chg.chargetype === "percentage" ? ` (${rawVal}%)` : chg.chargetype === "fixed" ? ` (${formatPrice(rawVal)})` : ` (${rawVal})`)
            : "";
        pdfContent += `
        <div class="summary-row">
            <span>${chg.name || chg.chargename || chg.eventname}${valLabel}</span>
            <span>${formatPrice(chg.amount)}</span>
        </div>`;
    });

    // Exclusive Taxes
    const invoiceTaxes = (() => {
        let list;
        if (Array.isArray(orderData.taxes) && orderData.taxes.length > 0) {
            list = [...orderData.taxes];
        } else {
            const branch = Array.isArray(orderData.branchTaxes) ? orderData.branchTaxes : [];
            const orderType = Array.isArray(orderData.orderTypeTaxes) ? orderData.orderTypeTaxes : [];
            const itemLvl = Array.isArray(orderData.itemTaxes) ? orderData.itemTaxes : [];
            list = [...branch, ...orderType, ...itemLvl];
        }
        if (list.length === 0 && Array.isArray(orderData.items)) {
            const itemTaxMap = new Map();
            const isOrderCancelled = String(orderData?.orderstatus || orderData?.orderStatus || '').toLowerCase() === 'cancelled';
            for (const item of (orderData.items || [])) {
                if (!isOrderCancelled && String(item.itemStatus || item.itemstatus || item.status || '').toLowerCase() === 'cancelled') continue;
                const itemTaxesList = (item.appliedTaxes && item.appliedTaxes.length > 0)
                    ? item.appliedTaxes
                    : (item.taxes || []);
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
        const valid = list.filter(t => t && t.taxname && String(t.taxname).trim() !== "" && String(t.taxcomputation ?? "exclusive").toLowerCase() !== "inclusive");
        return Array.from(new Map(valid.map(t => [t.taxid ?? t.taxname, t])).values());
    })();

    invoiceTaxes.forEach((tax) => {
        const taxAmount = tax.calculatedAmount != null && Number(tax.calculatedAmount) > 0
            ? Number(tax.calculatedAmount)
            : (tax.amount != null ? Number(tax.amount) : Number(tax.price || 0));
        pdfContent += `
        <div class="summary-row">
            <span>${tax.taxname} ${tax.taxtype === 'percentage' ? `(${tax.price ?? tax.rate}%)` :
                tax.taxtype === 'fixed' ? `(${formatPrice(tax.price ?? tax.rate)})` : ''}</span>
            <span>${formatPrice(taxAmount)}</span>
        </div>`;
    });

    // After-tax charges
    const afterTaxCharges = (orderData?.additionalCharges || [])
        .concat(orderData?.specialDayCharges || [])
        .filter((c) => c.applicationtiming === "after_tax");
    afterTaxCharges.forEach((chg) => {
        const rawVal = chg.chargevalue ?? chg.val ?? chg.value;
        const valLabel = rawVal != null && rawVal !== ""
            ? (chg.chargetype === "percentage" ? ` (${rawVal}%)` : chg.chargetype === "fixed" ? ` (${formatPrice(rawVal)})` : ` (${rawVal})`)
            : "";
        pdfContent += `
        <div class="summary-row">
            <span>${chg.name || chg.chargename || chg.eventname}${valLabel}</span>
            <span>${formatPrice(chg.amount)}</span>
        </div>`;
    });

    // Round Off
    const roundoffAmount = Number(orderData?.roundoff?.roundedAmount ?? orderData?.roundoffAmount ?? 0);
    if (orderData?.roundoff?.status || roundoffAmount !== 0) {
        const roundoffDisplay = roundoffAmount > 0
            ? `+${formatPrice(roundoffAmount)}`
            : roundoffAmount < 0
                ? `-${formatPrice(Math.abs(roundoffAmount))}`
                : formatPrice(0);
        pdfContent += `
        <div class="summary-row">
            <span>${getTranslation("roundoff")}</span>
            <span>${roundoffDisplay}</span>
        </div>`;
    }

    pdfContent += `
        <div class="summary-row total-row">
            <span>${getTranslation("grandtotal")}</span>
            <span>${formatPrice(orderData.totalprice)}</span>
        </div>`;

    const gcPaidInv = Number(orderData?.giftCardPaidAmount ?? orderData?.splitPaymentSummary?.giftCardPaidAmount ?? 0) || 0;
    const walPaidInv = Number(orderData?.walletPaidAmount ?? orderData?.splitPaymentSummary?.walletPaidAmount ?? 0) || 0;
    const remMethodInv = String(orderData?.remainingPaymentMethod ?? orderData?.splitPaymentSummary?.remainingPaymentMethod ?? '').trim();
    const depAppliedInv = Number(orderData?.reservationDepositApplied || 0);
    const balDueInv = orderData?.balanceDue != null
        ? Number(orderData.balanceDue)
        : Math.max(0, (Number(orderData.totalprice) || 0) - depAppliedInv);
    const remPaidInv = orderData?.remainingPaidAmount != null
        ? Number(orderData.remainingPaidAmount)
        : Math.max(0, balDueInv - gcPaidInv - walPaidInv);
    const cbEarnedInv = Number(orderData?.cashback?.cashbackAmount ?? orderData?.cashbackEarnedAmount ?? 0) || 0;
    const gcCodesInv = (Array.isArray(orderData?.giftCardPayments) ? orderData.giftCardPayments : [])
        .map((p) => p?.maskedCode || (p?.cardNumberLast4 ? `****-${p.cardNumberLast4}` : ''))
        .filter(Boolean)
        .join(', ');
    if (gcPaidInv > 0) {
        pdfContent += `
        <div class="summary-row">
            <span>${getTranslation("giftcardpaid")}${gcCodesInv ? ` (${gcCodesInv})` : ''}</span>
            <span>-${formatPrice(gcPaidInv)}</span>
        </div>`;
    }
    if (walPaidInv > 0) {
        pdfContent += `
        <div class="summary-row">
            <span>${getTranslation("walletpaid")}</span>
            <span>-${formatPrice(walPaidInv)}</span>
        </div>`;
    }
    if ((gcPaidInv > 0 || walPaidInv > 0) && remPaidInv > 0) {
        const remLabelInv = formatRemainingPaymentMethodLabel(remMethodInv, getTranslation);
        pdfContent += `
        <div class="summary-row">
            <span>${remLabelInv}</span>
            <span>${formatPrice(remPaidInv)}</span>
        </div>`;
    }
    if (cbEarnedInv > 0) {
        pdfContent += `
        <div class="summary-row" style="color: #15803d; font-weight: 700;">
            <span>${getTranslation("cashbackearned")}</span>
            <span>+${formatPrice(cbEarnedInv)} (${getTranslation("addedtowallet")})</span>
        </div>`;
    }

    const explicitRefundAmt = Number(orderData.refundAmount || 0);
    const refundDetailsList = Array.isArray(orderData.refundDetails) ? orderData.refundDetails : [];
    const refundDetailsSum = refundDetailsList.reduce((s, r) => s + (Number(r?.amount) || 0), 0);
    const isRefundedStatus = String(orderData.paymentstatus || '').toLowerCase() === 'refunded';
    const isPaidStatus = String(orderData.paymentstatus || '').toLowerCase() === 'paid';

    const cancelledItemsTotal = cancelledProducts.reduce((sum, p) => {
        const addonMult = getOrderItemAddonMultiplier(p);
        const addonsTotal = Array.isArray(p.addons)
            ? p.addons.reduce((aSum, a) => aSum + (parseFloat(a.addonprice || a.price) || 0) * addonMult, 0)
            : 0;
        const baseTotal = getOrderItemBaseAmount(p) + addonsTotal;
        const itemAmt = p.amount !== undefined && p.amount !== null && Number(p.amount) > 0
            ? Number(p.amount)
            : baseTotal;
        return sum + itemAmt;
    }, 0);

    let effectiveRefund = 0;
    if (explicitRefundAmt > 0) {
        effectiveRefund = explicitRefundAmt;
    } else if (refundDetailsSum > 0) {
        effectiveRefund = refundDetailsSum;
    } else if (isRefundedStatus && Number(orderData.totalprice || 0) > 0) {
        effectiveRefund = Number(orderData.totalprice || 0);
    } else if (cancelledItemsTotal > 0 && (isPaidStatus || isRefundedStatus)) {
        effectiveRefund = cancelledItemsTotal;
    }

    const grandTotalNum = Number(orderData.totalprice) || 0;
    const netTotalDisplay = Math.max(0, grandTotalNum - effectiveRefund);

    if (effectiveRefund > 0) {
        pdfContent += `
        <div class="summary-row refund-deduction-row">
            <span>${getTranslation("refundamount")}</span>
            <span>-${formatPrice(effectiveRefund)}</span>
        </div>
        <div class="summary-row net-total-row">
            <span>${getTranslation("nettotal")}</span>
            <span>${formatPrice(netTotalDisplay)}</span>
        </div>`;
    }

    pdfContent += `
    </div>

    <div class="footer">
        <p><strong>${getTranslation("thankyouforyourorder")}</strong></p>
        <p>${getTranslation("computerbasedgeneratedinvoice")}</p>
    </div>
</body>
</html>`;

    return pdfContent;
};