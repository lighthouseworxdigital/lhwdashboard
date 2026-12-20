/* ---------- invoice PDFs ---------- */
// Business details come from Script Properties so they stay out of this public code:
//   BIZ_NAME, BIZ_ADDRESS, BIZ_PHONE, BIZ_EMAIL, BIZ_PAYMENT (bank / UPI lines), INVOICE_TERMS

function nextInvoiceNo_(date) {
  var ym = date.slice(0, 7), k = 'inv_seq_' + ym, n = Number(props_().getProperty(k) || 0) + 1;
  props_().setProperty(k, String(n));
  return 'LWX/' + ym.slice(0, 4) + '/' + ym.slice(5, 7) + '/' + ('00' + n).slice(-3);
}

function esc_(s) { return String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function longDate_(iso) {
  if (!iso) return '';
  var m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return Number(iso.slice(8, 10)) + ' ' + m[Number(iso.slice(5, 7)) - 1] + ' ' + iso.slice(0, 4);
}

// One invoice covers every service of the client due in the same month, so it has one line per service.
// A period keeps its invoice number when the PDF is made again.
function apiInvoice_(actor, p) {
  needMoney_(actor);
  var b0 = findRow_('Billing periods', p.billing_id);
  if (!b0) fail_('not_found', 'Billing period ' + p.billing_id + ' not found');
  var c = clientById_(b0.client_id);
  if (!c || (isSales_(actor) && c.salesperson !== actor.member_id)) fail_('not_found', 'Billing period ' + p.billing_id + ' not found');
  if (b0.status === 'Cancelled') fail_('bad_value', p.billing_id + ' is cancelled');
  var group = withLock_(function () {
    var month = b0.due_date.slice(0, 7);
    var rows = readRows_('Billing periods').filter(function (b) {
      if (b.client_id !== b0.client_id || b.status === 'Cancelled') return false;
      if (b0.invoice_no) return b.invoice_no === b0.invoice_no;
      return !b.invoice_no && b.due_date.slice(0, 7) === month;
    });
    var no = b0.invoice_no || nextInvoiceNo_(today_()), date = b0.invoice_date || today_();
    rows.forEach(function (b) { if (b.invoice_no !== no) systemUpdate_('Billing periods', b.billing_id, { invoice_no: no, invoice_date: date }, p._channel); });
    log_(actor, p._channel, 'invoice', 'Billing periods', no, null, null);
    return { no: no, date: date, rows: rows.map(function (b) { var o = clean_(b); o.invoice_no = no; return o; }) };
  });
  var services = {}; readRows_('Services').forEach(function (s) { services[s.service_id] = s; });
  var html = invoiceHtml_(group.no, group.date, c, group.rows, services);
  var name = group.no.replace(/\//g, '-') + ' ' + c.name + '.pdf';
  var pdf = HtmlService.createHtmlOutput(html).getAs('application/pdf').setName(name);
  var url = '';
  try {
    var file = invoiceFolder_(group.date).createFile(pdf);
    url = file.getUrl();
  } catch (e) { console.warn('could not save invoice to Drive: ' + e); }
  return { invoice_no: group.no, invoice_date: group.date, client_name: c.name, file_name: name, file_url: url,
    total_inr: sum_(group.rows, 'amount_inr'), pdf_base64: Utilities.base64Encode(pdf.getBytes()) };
}

function invoiceFolder_(date) {
  var root = DriveApp.getFolderById(prop_('BACKUP_FOLDER_ID')).getParents().next();
  var child = function (parent, nm) { var it = parent.getFoldersByName(nm); return it.hasNext() ? it.next() : parent.createFolder(nm); };
  return child(child(root, 'Invoices'), date.slice(0, 7));
}

function invoiceHtml_(no, date, c, rows, services) {
  var biz = { name: prop_('BIZ_NAME') || 'Lighthouseworx Digital', address: prop_('BIZ_ADDRESS'), phone: prop_('BIZ_PHONE'), email: prop_('BIZ_EMAIL'),
    payment: prop_('BIZ_PAYMENT'), terms: prop_('INVOICE_TERMS') || 'Fees are payable in advance at the start of each period.' };
  var total = sum_(rows, 'amount_inr'), got = sum_(rows, 'received_inr'), due = Math.max(total - got, 0);
  var lines = rows.map(function (b) {
    var s = services[b.service_id] || {};
    return '<tr><td><b>' + esc_(s.service || 'Service') + '</b>' + (s.campaign ? '<br><span class="m">' + esc_(s.campaign) + '</span>' : '') + '</td>' +
      '<td>' + esc_(longDate_(b.period_start)) + ' to ' + esc_(longDate_(b.period_end)) + '<br><span class="m">' + esc_(s.contract_type || '') + ', paid in advance</span></td>' +
      '<td class="r">' + esc_(inr_(b.amount_inr)) + '</td></tr>';
  }).join('');
  var nl = function (s) { return esc_(s).replace(/\n/g, '<br>'); };
  return '<html><head><meta charset="utf-8"><style>' +
    '@page{size:A4;margin:0}body{margin:0;font-family:Helvetica,Arial,sans-serif;color:#0F0F0F;font-size:12px}' +
    '.top{height:8px;background:#F2B705}.wrap{padding:36px 44px}' +
    '.head{width:100%;border-collapse:collapse}.head td{vertical-align:top}.r{text-align:right}' +
    'h1{font-size:28px;letter-spacing:2px;margin:0 0 6px;color:#0F0F0F}.m{color:#3A3A3A;font-size:11px}' +
    '.box{margin-top:26px;width:100%;border-collapse:collapse}.box td{vertical-align:top;width:50%}' +
    '.lbl{font-size:10px;letter-spacing:1px;text-transform:uppercase;color:#3A3A3A;margin-bottom:4px}' +
    '.items{width:100%;border-collapse:collapse;margin-top:26px}.items th{background:#0F0F0F;color:#fff;text-align:left;font-size:10px;letter-spacing:1px;text-transform:uppercase;padding:9px 10px}' +
    '.items td{padding:10px;border-bottom:1px solid #e4e4e0;vertical-align:top}.items th.r,.items td.r{text-align:right}' +
    '.tot{width:46%;margin-left:54%;border-collapse:collapse;margin-top:14px}.tot td{padding:6px 10px}.tot .due td{background:#F7F7F5;border-top:2px solid #F2B705;font-size:15px;font-weight:bold}' +
    '.pay{margin-top:30px;padding:14px 16px;background:#F7F7F5;border-left:4px solid #F2B705}.foot{margin-top:34px;border-top:1px solid #3A3A3A;padding-top:12px;color:#3A3A3A;font-size:11px}' +
    '</style></head><body><div class="top"></div><div class="wrap">' +
    '<table class="head"><tr><td><img src="data:image/png;base64,' + LOGO_PNG_B64 + '" style="width:230px"><div class="m" style="margin-top:10px">' +
    '<b style="color:#0F0F0F">' + esc_(biz.name) + '</b>' + (biz.address ? '<br>' + nl(biz.address) : '') + (biz.phone ? '<br>' + esc_(biz.phone) : '') + (biz.email ? '<br>' + esc_(biz.email) : '') + '</div></td>' +
    '<td class="r"><h1>INVOICE</h1><div><b>' + esc_(no) + '</b></div><div class="m">Date: ' + esc_(longDate_(date)) + '</div></td></tr></table>' +
    '<table class="box"><tr><td><div class="lbl">Bill to</div><b>' + esc_(c.name) + '</b>' + (c.contact_name ? '<br>' + esc_(c.contact_name) : '') +
    (c.phone ? '<br>' + esc_(c.phone) : '') + (c.city ? '<br>' + esc_(c.city) : '') + '</td>' +
    '<td class="r"><div class="lbl">Amount due</div><div style="font-size:22px;font-weight:bold">' + esc_(inr_(due)) + '</div><div class="m">Due ' + esc_(longDate_(rows.map(function (b) { return b.due_date; }).sort()[0])) + '</div></td></tr></table>' +
    '<table class="items"><tr><th>Service</th><th>Period</th><th class="r">Amount</th></tr>' + lines + '</table>' +
    '<table class="tot"><tr><td>Total</td><td class="r">' + esc_(inr_(total)) + '</td></tr>' +
    (got ? '<tr><td>Received</td><td class="r">' + esc_(inr_(got)) + '</td></tr>' : '') +
    '<tr class="due"><td>Balance due</td><td class="r">' + esc_(inr_(due)) + '</td></tr></table>' +
    (biz.payment ? '<div class="pay"><div class="lbl">Payment details</div>' + nl(biz.payment) + '</div>' : '') +
    '<div class="foot">' + esc_(biz.terms) + '<br>Thank you for working with ' + esc_(biz.name) + '.</div>' +
    '</div></body></html>';
}
