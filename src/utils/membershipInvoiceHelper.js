import * as FileSystem from 'expo-file-system/legacy';
import { printToFileAsync } from 'expo-print';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import {
  buildWebsitePlanPerks,
  formatAllowancePeriod,
  formatMembershipDateValue,
  formatMembershipStatusLabel,
  getPlanTypeLabel,
} from './membershipService';

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

/**
 * Formats stored raw or E.164 phone numbers into readable international spacing
 * (e.g. "917621908664" -> "+91 76219 08664") matching Website membershipInvoiceGenerator.js.
 */
const formatPhoneDisplay = (value) => {
  const raw = String(value ?? '').trim();
  if (!raw) return '-';
  const normalized = raw.replace(/[^\d+]/g, '');
  if (!normalized) return raw;

  const candidates = normalized.startsWith('+') ? [normalized] : [`+${normalized}`, normalized];
  for (const candidate of candidates) {
    const parsed = parsePhoneNumberFromString(candidate);
    if (parsed && parsed.isValid()) {
      return parsed.formatInternational();
    }
  }

  return raw;
};

const buildInvoiceStyles = () => `
  @page {
    size: A4;
    margin: 14px;
  }
  body {
    margin: 0;
    padding: 0;
    background-color: #ffffff;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    color: #1e293b;
    font-size: 12px;
    line-height: 1.4;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .mem-invoice-wrapper {
    box-sizing: border-box;
    margin: 0 auto;
    padding: 16px;
    background-color: #ffffff;
    color: #1e293b;
    width: 100%;
    max-width: 794px;
  }
  .mem-invoice-wrapper * {
    box-sizing: border-box;
  }
  .mem-invoice-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 16px 18px;
    border-radius: 10px;
    border: 1px solid #e2e8f0;
    border-top: 4px solid #028802;
    background: #ffffff;
    margin-bottom: 14px;
  }
  .mem-header-left {
    display: flex;
    align-items: center;
    gap: 14px;
    min-width: 0;
  }
  .mem-logo {
    width: 62px;
    height: 62px;
    display: block;
    object-fit: cover;
    object-position: center;
    overflow: hidden;
    border-radius: 8px;
    border: 1px solid #e2e8f0;
    background: #f8fafc;
    flex-shrink: 0;
  }
  .mem-header-titles h1 {
    margin: 0 0 3px 0;
    font-size: 18px;
    font-weight: 800;
    color: #028802;
    letter-spacing: 0.4px;
    text-transform: uppercase;
  }
  .mem-header-titles h2 {
    margin: 0 0 2px 0;
    font-size: 15px;
    font-weight: 700;
    color: #0f172a;
  }
  .mem-header-titles p {
    margin: 0;
    font-size: 11px;
    color: #64748b;
  }
  .mem-header-right {
    text-align: right;
    flex-shrink: 0;
  }
  .mem-invoice-no {
    font-size: 13px;
    font-weight: 800;
    color: #0f172a;
    margin-bottom: 3px;
  }
  .mem-invoice-date {
    font-size: 11px;
    color: #64748b;
    margin-bottom: 5px;
  }
  .mem-status-pill {
    display: inline-block;
    padding: 3px 9px;
    border-radius: 9999px;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.4px;
    text-transform: uppercase;
    background: #dcfce7;
    color: #15803d;
    border: 1px solid #bbf7d0;
  }
  .mem-status-pill.is-refunded {
    background: #fee2e2;
    color: #b91c1c;
    border-color: #fecaca;
  }
  .mem-status-pill.is-scheduled {
    background: #dbeafe;
    color: #1d4ed8;
    border-color: #bfdbfe;
  }
  .mem-grid-two {
    display: flex;
    gap: 14px;
    margin-bottom: 14px;
  }
  .mem-card {
    flex: 1 1 0;
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    padding: 12px 14px;
    min-width: 0;
  }
  .mem-card-title {
    margin: 0 0 9px 0;
    padding-bottom: 6px;
    border-bottom: 1px solid #f1f5f9;
    font-size: 12px;
    font-weight: 800;
    color: #028802;
    text-transform: uppercase;
    letter-spacing: 0.4px;
  }
  .mem-info-row {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    padding: 3px 0;
    font-size: 11px;
  }
  .mem-info-label {
    color: #64748b;
    font-weight: 600;
    flex-shrink: 0;
  }
  .mem-info-value {
    color: #0f172a;
    font-weight: 700;
    text-align: right;
    word-break: break-word;
  }
  .mem-pass-card-inner {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }
  .mem-pass-rows {
    flex: 1;
    min-width: 0;
  }
  .mem-qr-box {
    text-align: center;
    padding: 5px;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    background: #f8fafc;
    flex-shrink: 0;
  }
  .mem-qr-box img {
    width: 72px;
    height: 72px;
    display: block;
  }
  .mem-qr-code-text {
    margin-top: 3px;
    font-size: 9px;
    font-weight: 800;
    color: #0f172a;
    font-family: monospace;
  }
  .mem-txn-bar {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 10px 18px;
    padding: 10px 14px;
    border-radius: 10px;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    margin-bottom: 14px;
    font-size: 11px;
  }
  .mem-txn-item {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .mem-txn-item span:first-child {
    font-size: 9.5px;
    text-transform: uppercase;
    color: #64748b;
    font-weight: 700;
  }
  .mem-txn-item span:last-child {
    font-weight: 700;
    color: #0f172a;
  }
  .mem-table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 14px;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    overflow: hidden;
  }
  .mem-table th {
    background: #f0fdf4;
    color: #166534;
    font-size: 11px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.3px;
    padding: 9px 12px;
    text-align: left;
    border-bottom: 1px solid #bbf7d0;
  }
  .mem-table td {
    padding: 10px 12px;
    font-size: 11.5px;
    color: #1e293b;
    border-bottom: 1px solid #f1f5f9;
    vertical-align: top;
  }
  .mem-table tr:last-child td {
    border-bottom: none;
  }
  .mem-item-sub {
    margin-top: 3px;
    font-size: 10.5px;
    color: #64748b;
  }
  .mem-num-col {
    text-align: right !important;
    white-space: nowrap;
    font-weight: 700;
  }
  .mem-bottom-grid {
    display: flex;
    gap: 14px;
    align-items: flex-start;
    margin-bottom: 14px;
  }
  .mem-perks-card {
    flex: 1.25 1 0;
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    padding: 12px 14px;
  }
  .mem-perks-list {
    margin: 0;
    padding-left: 16px;
    color: #334155;
    font-size: 11px;
  }
  .mem-perks-list li {
    margin-bottom: 4px;
  }
  .mem-summary-card {
    flex: 0.95 1 0;
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    padding: 12px 14px;
  }
  .mem-sum-row {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    padding: 4px 0;
    font-size: 11.5px;
    color: #334155;
  }
  .mem-sum-sub {
    color: #64748b;
    font-size: 10.5px;
  }
  .mem-sum-total {
    margin-top: 6px;
    padding-top: 8px;
    border-top: 2px solid #028802;
    font-size: 14px;
    font-weight: 800;
    color: #028802;
  }
  .mem-footer {
    text-align: center;
    padding: 12px 14px;
    border-top: 1px solid #e2e8f0;
    background: #f8fafc;
    border-radius: 10px;
    font-size: 10.5px;
    color: #64748b;
  }
  .mem-footer strong {
    display: block;
    color: #0f172a;
    font-size: 11.5px;
    margin-bottom: 3px;
  }
`;

/**
 * Generates and shares an A4 PDF membership invoice matching Website membershipInvoiceGenerator.js.
 */
export const downloadMembershipInvoicePdf = async ({
  membership,
  payment = null,
  formatAmount,
  getTranslation,
  showToast,
}) => {
  if (!membership) return;
  try {
    const paymentRow =
      payment ||
      (Array.isArray(membership.paymentHistory) && membership.paymentHistory.length > 0
        ? membership.paymentHistory[membership.paymentHistory.length - 1]
        : null);

    const snap = membership.planname ? membership : membership.planSnapshot || membership;
    const resolvedBizName = membership.businessname || membership.businessName || '';
    const resolvedBranchName = membership.branchname || '';
    const logoUrl = membership.businessImageUrl || '';

    const invoiceNo = String(
      paymentRow?.invoiceNo || paymentRow?.transactionRef || membership.memberCode || `MEM-${membership.membershipid || 'INV'}`
    );
    const txRef = paymentRow?.transactionRef || '-';
    const safeFileToken = invoiceNo.replace(/[^a-zA-Z0-9_-]/g, '_');
    const fileName = `Membership_Invoice_${safeFileToken}.pdf`;

    const paidDate =
      paymentRow?.paidAtDateTimeFormatted ||
      formatMembershipDateValue(
        paymentRow?.paidAt || membership.createdAt || membership.startDate,
        paymentRow?.paidAtFormatted || membership.startDateFormatted || ''
      ) ||
      '-';
    const validFrom = formatMembershipDateValue(membership.startDate, membership.startDateFormatted || '') || '-';
    const validUntil = membership.endDate
      ? formatMembershipDateValue(membership.endDate, membership.endDateFormatted || '') || '-'
      : getTranslation('lifetime');

    const paymentStatusRaw = String(paymentRow?.paymentStatus || 'paid').toLowerCase();
    const isRefunded = paymentStatusRaw === 'refunded';
    const paymentStatusLabel = getTranslation(paymentStatusRaw);
    const memberStatusUpper = String(membership.status || 'active').toUpperCase();
    const statusPillClass = isRefunded
      ? 'is-refunded'
      : memberStatusUpper === 'SCHEDULED'
      ? 'is-scheduled'
      : '';
    const statusBadgeText = isRefunded
      ? getTranslation('refunded')
      : formatMembershipStatusLabel(membership.status, getTranslation);

    const providerRaw = paymentRow?.provider || paymentRow?.gatewayProvider || '';
    const paymentMethodLabel = getTranslation(String(paymentRow?.paymentMethod || 'online').toLowerCase());
    const providerLabel = providerRaw ? getTranslation(String(providerRaw).toLowerCase()) : '';
    const methodDisplay = providerLabel
      ? `${paymentMethodLabel} (${providerLabel})`
      : paymentMethodLabel;

    // Itemized subtotal lines matching paymentRow.amount + snap.signupFee
    const totalPaidAmt = Number(paymentRow?.totalAmount ?? membership.totalPaid ?? 0);
    const totalTaxAmt = Number(paymentRow?.taxAmount ?? paymentRow?.totalTax ?? 0);
    const subtotalAmt = Number(
      paymentRow?.amount ?? paymentRow?.subtotal ?? Math.max(0, totalPaidAmt - totalTaxAmt)
    );
    const planPrice = Number(snap.price || 0);
    const signupFee = Number(snap.signupFee || 0);
    const includesSignupFee = signupFee > 0 && Math.abs(planPrice + signupFee - subtotalAmt) < 0.05;

    const lineItems = [
      {
        title: snap.planname || getTranslation('membershipplan'),
        subtitle: '',
        total: includesSignupFee ? planPrice : subtotalAmt,
      },
    ];
    if (includesSignupFee) {
      lineItems.push({
        title: getTranslation('onetimesignupfee'),
        subtitle: getTranslation('initialenrollmentactivation'),
        total: signupFee,
      });
    }

    // Individual exclusive tax breakdown rows (inclusive taxes stay embedded in subtotal)
    const taxList = Array.isArray(snap.taxes) ? snap.taxes : [];
    const exclusiveTaxList = taxList.filter(
      (t) => String(t?.taxcomputation || 'exclusive').toLowerCase() !== 'inclusive'
    );
    const taxRowsHtml =
      exclusiveTaxList.length > 0
        ? exclusiveTaxList
            .map((t) => {
              const rateStr =
                String(t.taxtype || '').toLowerCase() === 'percentage'
                  ? `${Number(t.price || 0)}%`
                  : formatAmount(t.price || 0, membership);
              const amtForLine =
                String(t.taxtype || '').toLowerCase() === 'percentage'
                  ? (subtotalAmt * Number(t.price || 0)) / 100
                  : Number(t.price || 0);
              return `
                <div class="mem-sum-row mem-sum-sub">
                  <span>${escapeHtml(t.taxname || `${getTranslation('tax')} #${t.taxid}`)} (${escapeHtml(rateStr)})</span>
                  <span>${escapeHtml(formatAmount(amtForLine, membership))}</span>
                </div>
              `;
            })
            .join('')
        : '';

    const perks = buildWebsitePlanPerks(snap, (v) => formatAmount(v, membership), getTranslation, {
      compact: false,
    });
    const allowances = Array.isArray(snap.itemAllowances) ? snap.itemAllowances : [];
    const allowanceBullets = allowances.map((a) =>
      getTranslation('freeitemallowance', {
        item: a.itemname || `${getTranslation('item')} #${a.itemid}`,
        qty: a.maxQtyPerPeriod || 1,
        period: formatAllowancePeriod(a.period, getTranslation),
      })
    );
    const allPerks = [
      ...perks.filter((p) => !String(p.key || '').startsWith('allowance-')).map((p) => p.text),
      ...allowanceBullets,
    ];
    if (snap.benefits?.birthdayPerkText) {
      allPerks.push(`${getTranslation('birthdayperk')}: ${snap.benefits.birthdayPerkText}`);
    }

    const planTypeLabel = getPlanTypeLabel(snap.planType, getTranslation);

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8" />
          <style>${buildInvoiceStyles()}</style>
        </head>
        <body>
          <div class="mem-invoice-wrapper">
            <div class="mem-invoice-header">
              <div class="mem-header-left">
                ${logoUrl ? `<img class="mem-logo" src="${escapeHtml(logoUrl)}" onerror="this.style.display='none'" alt="Logo" />` : ''}
                <div class="mem-header-titles">
                  <h1>${escapeHtml(getTranslation('membershipinvoice'))}</h1>
                  <h2>${escapeHtml(resolvedBizName)}</h2>
                  ${resolvedBranchName ? `<p>${escapeHtml(resolvedBranchName)}</p>` : ''}
                </div>
              </div>
              <div class="mem-header-right">
                <div class="mem-invoice-no">${escapeHtml(invoiceNo)}</div>
                <div class="mem-invoice-date">${escapeHtml(getTranslation('issued'))}: ${escapeHtml(paidDate)}</div>
                <span class="mem-status-pill ${statusPillClass}">${escapeHtml(statusBadgeText)}</span>
              </div>
            </div>

            <div class="mem-grid-two">
              <div class="mem-card">
                <h3 class="mem-card-title">${escapeHtml(getTranslation('billedto'))}</h3>
                <div class="mem-info-row">
                  <span class="mem-info-label">${escapeHtml(getTranslation('customername'))}</span>
                  <span class="mem-info-value">${escapeHtml(membership.customername || '-')}</span>
                </div>
                <div class="mem-info-row">
                  <span class="mem-info-label">${escapeHtml(getTranslation('phone'))}</span>
                  <span class="mem-info-value">${escapeHtml(formatPhoneDisplay(membership.customerphone))}</span>
                </div>
                ${
                  membership.customeremail
                    ? `
                      <div class="mem-info-row">
                        <span class="mem-info-label">${escapeHtml(getTranslation('email'))}</span>
                        <span class="mem-info-value">${escapeHtml(membership.customeremail)}</span>
                      </div>
                    `
                    : ''
                }
                <div class="mem-info-row">
                  <span class="mem-info-label">${escapeHtml(getTranslation('membercode'))}</span>
                  <span class="mem-info-value">${escapeHtml(membership.memberCode || '-')}</span>
                </div>
                <div class="mem-info-row">
                  <span class="mem-info-label">${escapeHtml(getTranslation('channel'))}</span>
                  <span class="mem-info-value">${escapeHtml(String(membership.enrollmentChannel || 'user_app').replace(/_/g, ' ').toUpperCase())}</span>
                </div>
              </div>

              <div class="mem-card">
                <h3 class="mem-card-title">${escapeHtml(getTranslation('membershippassdetails'))}</h3>
                <div class="mem-pass-card-inner">
                  <div class="mem-pass-rows">
                    <div class="mem-info-row">
                      <span class="mem-info-label">${escapeHtml(getTranslation('plan'))}</span>
                      <span class="mem-info-value">${escapeHtml(snap.planname || '-')}</span>
                    </div>
                    <div class="mem-info-row">
                      <span class="mem-info-label">${escapeHtml(getTranslation('tier'))}</span>
                      <span class="mem-info-value">${escapeHtml(planTypeLabel)}</span>
                    </div>
                    <div class="mem-info-row">
                      <span class="mem-info-label">${escapeHtml(getTranslation('validfrom'))}</span>
                      <span class="mem-info-value">${escapeHtml(validFrom)}</span>
                    </div>
                    <div class="mem-info-row">
                      <span class="mem-info-label">${escapeHtml(getTranslation('validuntil'))}</span>
                      <span class="mem-info-value">${escapeHtml(validUntil)}</span>
                    </div>
                  </div>
                  ${
                    membership.qrCodeDataUrl
                      ? `
                        <div class="mem-qr-box">
                          <img src="${escapeHtml(membership.qrCodeDataUrl)}" alt="QR" />
                          <div class="mem-qr-code-text">${escapeHtml(membership.memberCode || '')}</div>
                        </div>
                      `
                      : ''
                  }
                </div>
              </div>
            </div>

            <div class="mem-txn-bar">
              <div class="mem-txn-item">
                <span>${escapeHtml(getTranslation('transactionref'))}</span>
                <span>${escapeHtml(txRef)}</span>
              </div>
              <div class="mem-txn-item">
                <span>${escapeHtml(getTranslation('paymentmethod'))}</span>
                <span>${escapeHtml(methodDisplay)}</span>
              </div>
              <div class="mem-txn-item">
                <span>${escapeHtml(getTranslation('paidat'))}</span>
                <span>${escapeHtml(paidDate)}</span>
              </div>
              <div class="mem-txn-item">
                <span>${escapeHtml(getTranslation('paymentstatus'))}</span>
                <span>${escapeHtml(paymentStatusLabel)}</span>
              </div>
            </div>

            <table class="mem-table">
              <thead>
                <tr>
                  <th>${escapeHtml(getTranslation('description'))}</th>
                  <th class="mem-num-col" style="width: 120px;">${escapeHtml(getTranslation('amount'))}</th>
                </tr>
              </thead>
              <tbody>
                ${lineItems
                  .map(
                    (item) => `
                      <tr>
                        <td>
                          <strong>${escapeHtml(item.title)}</strong>
                          ${item.subtitle ? `<div class="mem-item-sub">${escapeHtml(item.subtitle)}</div>` : ''}
                        </td>
                        <td class="mem-num-col">${escapeHtml(formatAmount(item.total, membership))}</td>
                      </tr>
                    `
                  )
                  .join('')}
              </tbody>
            </table>

            <div class="mem-bottom-grid">
              <div class="mem-perks-card">
                <h3 class="mem-card-title">${escapeHtml(getTranslation('includedplanbenefits'))}</h3>
                ${
                  allPerks.length > 0
                    ? `<ul class="mem-perks-list">${allPerks.map((text) => `<li>${escapeHtml(text)}</li>`).join('')}</ul>`
                    : `<p style="margin: 0; font-size: 11px; color: #64748b;">${escapeHtml(getTranslation('standardmembershipperksapplied'))}</p>`
                }
                ${
                  Array.isArray(snap.ordertypes) && snap.ordertypes.length > 0
                    ? `<p style="margin: 8px 0 0; font-size: 10.5px; color: #475569;"><strong>${escapeHtml(getTranslation('validordertypes'))}:</strong> ${escapeHtml(snap.ordertypes.map((ot) => getTranslation(String(ot).toLowerCase())).join(', '))}</p>`
                    : ''
                }
              </div>

              <div class="mem-summary-card">
                <h3 class="mem-card-title">${escapeHtml(getTranslation('paymentsummary'))}</h3>
                <div class="mem-sum-row">
                  <span>${escapeHtml(getTranslation('subtotal'))}</span>
                  <strong>${escapeHtml(formatAmount(subtotalAmt, membership))}</strong>
                </div>
                ${taxRowsHtml}
                <div class="mem-sum-row">
                  <span>${escapeHtml(getTranslation('totaltax'))}</span>
                  <strong>${escapeHtml(formatAmount(totalTaxAmt, membership))}</strong>
                </div>
                <div class="mem-sum-row mem-sum-total">
                  <span>${escapeHtml(getTranslation('totalpaid'))}</span>
                  <span>${escapeHtml(formatAmount(totalPaidAmt, membership))}</span>
                </div>
              </div>
            </div>

            <div class="mem-footer">
              <strong>${escapeHtml(getTranslation('thankyoubecomingmember', { business: resolvedBizName }))}</strong>
              <span>${escapeHtml(getTranslation('computergeneratedmembershipinvoice'))}</span>
            </div>
          </div>
        </body>
      </html>
    `;

    const { uri, base64 } = await printToFileAsync({ html, base64: true });
    const baseDir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
    const targetDir = baseDir?.endsWith('/') ? baseDir : `${baseDir}/`;
    const targetUri = baseDir ? `${targetDir}${fileName}` : uri;

    if (baseDir && base64) {
      await FileSystem.writeAsStringAsync(targetUri, base64, {
        encoding: FileSystem.EncodingType.Base64,
      });
    } else if (baseDir && uri && targetUri !== uri) {
      await FileSystem.copyAsync({ from: uri, to: targetUri });
    }

    if (await isAvailableAsync()) {
      await shareAsync(targetUri, {
        mimeType: 'application/pdf',
        dialogTitle: `${getTranslation('membershipinvoice')} - ${invoiceNo}`,
        UTI: 'com.adobe.pdf',
      });
      if (showToast) {
        showToast('success', getTranslation('success'), getTranslation('invoicepdfgenerated'));
      }
    } else {
      const docDir = FileSystem.documentDirectory || baseDir;
      const targetDocDir = docDir?.endsWith('/') ? docDir : `${docDir}/`;
      const docUri = `${targetDocDir}${fileName}`;
      if (docDir && docUri !== targetUri) {
        if (base64) {
          await FileSystem.writeAsStringAsync(docUri, base64, {
            encoding: FileSystem.EncodingType.Base64,
          });
        } else if (uri) {
          await FileSystem.copyAsync({ from: uri, to: docUri });
        }
      }
      if (showToast) {
        showToast('success', getTranslation('success'), getTranslation('invoicepdfsaved'));
      }
    }
  } catch (err) {
    console.log('Membership invoice PDF error:', err);
    if (showToast) {
      showToast('error', getTranslation('error'), getTranslation('unabletogeneratereceiptpdf'));
    }
  }
};