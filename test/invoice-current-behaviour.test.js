'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var pricing = require('../lib/pricing');
var invoice = require('../lib/invoice');
var reports = require('../lib/reports');

function orderWith(item, coupon) {
  var totals = pricing.computeTotals([item], coupon || '');
  return {
    id: 41,
    date: '2026-11-28',
    customer: 'Test Customer',
    items: [item],
    coupon: coupon || '',
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total
  };
}

test('invoice uses checkout HSN slab rates and matches its GST split and total', function () {
  var item = { id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 2 };
  var billed = pricing.computeTotals([item], '');
  var printed = invoice.computeInvoiceFigures({ items: [item], coupon: '' });

  assert.deepEqual(
    { subtotal: billed.subtotal, tax: billed.tax, cgst: billed.cgst, sgst: billed.sgst, total: billed.total },
    { subtotal: 200, tax: 10, cgst: 5, sgst: 5, total: 210 }
  );
  assert.deepEqual(
    { subtotal: printed.subtotal, tax: printed.tax, cgst: printed.cgst, sgst: printed.sgst, total: printed.total },
    { subtotal: 200, tax: 10, cgst: 5, sgst: 5, total: 210 }
  );
  assert.equal(printed.rows[0].gstPercent, 5);
  assert.equal(printed.rows[0].lineTax, 10);
});

test('invoice applies the same coupon before GST as checkout', function () {
  var item = { id: 2, name: 'Rice', hsn: '1006', price: 100, qty: 2 };
  var billed = pricing.computeTotals([item], 'WELCOME');
  var printed = invoice.computeInvoiceFigures({ items: [item], coupon: 'WELCOME' });

  assert.deepEqual(
    { subtotal: billed.subtotal, discount: billed.discount, tax: billed.tax, total: billed.total },
    { subtotal: 200, discount: 10, tax: 9.5, total: 199.5 }
  );
  assert.deepEqual(
    { subtotal: printed.subtotal, discount: printed.discount, tax: printed.tax, total: printed.total },
    { subtotal: 200, discount: 10, tax: 9.5, total: 199.5 }
  );
  assert.equal(printed.rows[0].lineTax, 9.5);
});

test('invoice resolves decimal gstRate values the same way as checkout', function () {
  var item = { name: 'Oil', price: 100, qty: 1, gstRate: 0.05 };
  var billed = pricing.computeTotals([item], '');
  var printed = invoice.computeInvoiceFigures({ items: [item], coupon: '' });

  assert.equal(billed.tax, 5);
  assert.equal(printed.rows[0].gstPercent, 5);
  assert.equal(printed.tax, 5);
});

test('GST reconciliation matches stored checkout figures and invoice figures', function () {
  var order = orderWith({ id: 3, name: 'Rice', hsn: '1006', price: 100, qty: 2 }, 'WELCOME');
  var result = reports.getGstReconciliation({ orders: [order] });

  assert.equal(result.totalChecked, 1);
  assert.equal(result.mismatchCount, 0);
  assert.equal(result.totalDelta, 0);
  assert.deepEqual(
    {
      ledgerSubtotal: result.rows[0].ledgerSubtotal,
      ledgerDiscount: result.rows[0].ledgerDiscount,
      ledgerTax: result.rows[0].ledgerTax,
      ledgerTotal: result.rows[0].ledgerTotal,
      invoiceDiscount: result.rows[0].invoiceDiscount,
      invoiceTax: result.rows[0].invoiceTax,
      invoiceTotal: result.rows[0].invoiceTotal,
      delta: result.rows[0].delta,
      matched: result.rows[0].matched
    },
    {
      ledgerSubtotal: 200,
      ledgerDiscount: 10,
      ledgerTax: 9.5,
      ledgerTotal: 199.5,
      invoiceDiscount: 10,
      invoiceTax: 9.5,
      invoiceTotal: 199.5,
      delta: 0,
      matched: true
    }
  );
});
