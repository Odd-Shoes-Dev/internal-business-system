'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Combobox, ComboboxInput, ComboboxOption, ComboboxOptions, ComboboxButton } from '@headlessui/react';
import Link from 'next/link';
import { useCompany } from '@/contexts/company-context';
import { formatCurrency as currencyFormatter } from '@/lib/currency';
import { buildRatesMap, convertCurrency, getExchangeRate } from '@/lib/exchange-rates';
import { CurrencySelect } from '@/components/ui';
import { useForm, useFieldArray } from 'react-hook-form';
import toast from 'react-hot-toast';
import {
  PlusIcon,
  TrashIcon,
  ChevronUpDownIcon,
  CheckIcon,
} from '@heroicons/react/24/outline';
import type { Customer, Product } from '@/types/database';
import { FitNumber } from '@/components/ui/fit-number';
import { PageHeader } from '@/components/page-header';

interface ReceiptLineInput {
  product_id: string;
  product_name?: string; // For display only
  description: string;
  quantity: number;
  unit_price: number;
  discount_percent: number;
  tax_rate: number;
}

interface ReceiptFormData {
  customer_id: string;
  receipt_date: string;
  payment_method: string;
  reference_invoice_number: string;
  notes: string;
  currency: string;
  amount_paid: number;
  lines: ReceiptLineInput[];
}

interface CustomerInvoice {
  id: string;
  invoice_number: string;
  total: number;
  amount_paid: number;
  balance_due: number;
  invoice_date: string;
  status: string;
}

export default function NewReceiptPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefilledInvoiceId = searchParams.get('invoice_id');
  const { company } = useCompany();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerQuery, setCustomerQuery] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [customerInvoices, setCustomerInvoices] = useState<CustomerInvoice[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<CustomerInvoice | null>(null);
  const [invoiceQuery, setInvoiceQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [isManualInvoiceEntry, setIsManualInvoiceEntry] = useState(false);
  const invoicePrefilledRef = useRef(false);
  const defaultTaxRate = (company?.sales_tax_rate ?? 0) / 100;
  const [exchangeRates, setExchangeRates] = useState<Record<string, number>>({});
  const [previousCurrency, setPreviousCurrency] = useState(company?.currency || 'USD');
  const [bankAccounts, setBankAccounts] = useState<Array<{ id: string; name: string; bank_name?: string }>>([]);
  const [bankAccountId, setBankAccountId] = useState('');

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<ReceiptFormData>({
    defaultValues: {
      receipt_date: new Date().toISOString().split('T')[0],
      payment_method: 'cash',
      currency: company?.currency || 'USD',
      amount_paid: 0,
      lines: [
        {
          product_id: '',
          product_name: '',
          description: '',
          quantity: 1,
          unit_price: 0,
          discount_percent: 0,
          tax_rate: defaultTaxRate,
        },
      ],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'lines',
  });

  const watchLines = watch('lines');
  const watchCurrency = watch('currency');
  const watchCustomerId = watch('customer_id');
  const watchPaymentMethod = watch('payment_method');
  const watchAmountPaid = watch('amount_paid');

  useEffect(() => {
    if (!company?.id) {
      return;
    }
    loadData();
    fetchExchangeRates();
  }, [company?.id]);

  const fetchExchangeRates = async () => {
    try {
      const response = await fetch('/api/exchange-rates', { credentials: 'include' });
      const result = await response.json();
      if (result.data && Array.isArray(result.data)) {
        const baseCurrency = company?.currency || 'USD';
        const ratesMap = buildRatesMap(result.data, baseCurrency);
        setExchangeRates(ratesMap);
      }
    } catch (error) {
      console.error('Failed to fetch exchange rates:', error);
    }
  };

  const loadData = async () => {
    try {
      if (!company?.id) {
        return;
      }

      const [customersRes, productsRes, bankAccountsRes] = await Promise.all([
        fetch(`/api/customers?company_id=${encodeURIComponent(company.id)}&active=true&limit=200`, {
          credentials: 'include',
        }),
        fetch(`/api/products?company_id=${encodeURIComponent(company.id)}&active=true&limit=200`, {
          credentials: 'include',
        }),
        fetch(`/api/bank-accounts?company_id=${encodeURIComponent(company.id)}&active=true`, {
          credentials: 'include',
        }),
      ]);

      if (!customersRes.ok || !productsRes.ok) {
        throw new Error('Failed to load customers or products');
      }

      const customersPayload = await customersRes.json();
      const productsPayload = await productsRes.json();

      setCustomers(customersPayload.data || []);
      setProducts(productsPayload.data || []);

      if (bankAccountsRes.ok) {
        const bankAccountsPayload = await bankAccountsRes.json();
        const accounts = bankAccountsPayload.data || [];
        setBankAccounts(accounts);
        const primary = accounts.find((a: any) => a.is_primary) || accounts[0];
        if (primary) setBankAccountId(primary.id);
      }
    } catch (error) {
      console.error('Failed to load data:', error);
    }
  };

  const fetchCustomerInvoices = async (customerId: string) => {
    try {
      if (!company?.id) {
        return;
      }

      console.log('Fetching invoices for customer:', customerId);
      const query = new URLSearchParams({
        company_id: company.id,
        customer_id: customerId,
        document_type: 'invoice',
        limit: '100',
      });

      const response = await fetch(`/api/invoices?${query.toString()}`, {
        credentials: 'include',
      });
      if (!response.ok) {
        throw new Error('Failed to fetch customer invoices');
      }

      const payload = await response.json();
      const data = (payload.data || []).filter((inv: any) =>
        ['sent', 'partial', 'overdue'].includes(inv.status)
      );

      console.log('Fetched invoices:', data);

      const invoicesWithBalance = (data || []).map((inv: any) => ({
        ...inv,
        balance_due: Number(inv.total) - Number(inv.amount_paid || 0),
      })).filter((inv: any) => inv.balance_due > 0);

      console.log('Invoices with balance:', invoicesWithBalance);
      setCustomerInvoices(invoicesWithBalance);
    } catch (error) {
      console.error('Failed to fetch customer invoices:', error);
      setCustomerInvoices([]);
    }
  };

  // Load customer invoices when customer changes; reset invoice selection
  useEffect(() => {
    if (invoicePrefilledRef.current) return; // don't reset when prefilling from URL
    setSelectedInvoice(null);
    setInvoiceQuery('');
    setIsManualInvoiceEntry(false);
    setValue('reference_invoice_number', '');
    if (watchCustomerId) {
      fetchCustomerInvoices(watchCustomerId);
    } else {
      setCustomerInvoices([]);
    }
  }, [watchCustomerId]);

  // Pre-fill from invoice_id query param
  useEffect(() => {
    if (!prefilledInvoiceId || !company?.id || invoicePrefilledRef.current) return;
    const prefill = async () => {
      try {
        const res = await fetch(`/api/invoices/${prefilledInvoiceId}`, { credentials: 'include' });
        if (!res.ok) return;
        const payload = await res.json();
        const inv = payload.data;
        if (!inv) return;

        invoicePrefilledRef.current = true;

        // Set customer — API returns customer data under `customers` (plural)
        setValue('customer_id', inv.customer_id);
        if (inv.customers) {
          setSelectedCustomer(inv.customers);
        }

        // Set currency
        if (inv.currency) setValue('currency', inv.currency);

        // Build invoice entry for selectedInvoice state
        const balanceDue = Number(inv.total) - Number(inv.amount_paid || 0);
        const invoiceEntry: CustomerInvoice = {
          id: inv.id,
          invoice_number: inv.invoice_number,
          total: Number(inv.total),
          amount_paid: Number(inv.amount_paid || 0),
          balance_due: balanceDue,
          invoice_date: inv.invoice_date,
          status: inv.status,
        };
        setCustomerInvoices([invoiceEntry]);
        setSelectedInvoice(invoiceEntry);
        setValue('reference_invoice_number', inv.invoice_number);
        setValue('amount_paid', balanceDue);

        // Populate line items
        const lines = (inv.invoice_lines || [])
          .sort((a: any, b: any) => a.line_number - b.line_number)
          .map((line: any) => ({
            product_id: line.product_id || '',
            product_name: '',
            description: line.description,
            quantity: Number(line.quantity),
            unit_price: Number(line.unit_price),
            discount_percent: Number(line.discount_percent || 0),
            tax_rate: Number(line.tax_rate || 0),
          }));
        if (lines.length > 0) setValue('lines', lines);
      } catch (e) {
        console.error('Failed to prefill invoice:', e);
      }
    };
    prefill();
  }, [prefilledInvoiceId, company?.id]);

  const handleInvoiceSelect = async (invoiceNumber: string) => {
    if (!invoiceNumber || invoiceNumber === 'MANUAL') {
      // Clear line items for manual entry
      setValue('lines', [{
        product_id: '',
        product_name: '',
        description: '',
        quantity: 1,
        unit_price: 0,
        discount_percent: 0,
        tax_rate: defaultTaxRate,
      }]);
      setValue('amount_paid', 0);
      return;
    }

    try {
      const selectedInvoice = customerInvoices.find((inv) => inv.invoice_number === invoiceNumber);
      if (!selectedInvoice) {
        throw new Error('Invoice not found');
      }

      const response = await fetch(`/api/invoices/${selectedInvoice.id}`, {
        credentials: 'include',
      });
      if (!response.ok) {
        throw new Error('Failed to load invoice details');
      }

      const payload = await response.json();
      const invoiceData = payload.data;

      console.log('Fetched invoice details:', invoiceData);

      // Calculate balance due
      const balanceDue = Number(invoiceData.total) - Number(invoiceData.amount_paid || 0);

      // Update currency if different
      if (invoiceData.currency) {
        setValue('currency', invoiceData.currency);
      }

      // Populate line items from invoice
      const invoiceLines = (invoiceData.invoice_lines || [])
        .sort((a: any, b: any) => a.line_number - b.line_number)
        .map((line: any) => {
          // Look up product name if product_id exists
          let productName = '';
          if (line.product_id) {
            const product = products.find(p => p.id === line.product_id);
            productName = product?.name || '';
          }
          return {
            product_id: line.product_id || '',
            product_name: productName,
            description: line.description,
            quantity: Number(line.quantity),
            unit_price: Number(line.unit_price),
            discount_percent: Number(line.discount_percent || 0),
            tax_rate: Number(line.tax_rate || 0),
          };
        });

      if (invoiceLines.length > 0) {
        setValue('lines', invoiceLines);
      }

      // Set amount paid to balance due
      setValue('amount_paid', balanceDue);

      toast.success(`Loaded ${invoiceLines.length} item(s) from invoice`);
    } catch (error: any) {
      console.error('Failed to fetch invoice details:', error);
      toast.error('Failed to load invoice details');
    }
  };

  const handleProductChange = (index: number, productName: string) => {
    if (!productName) {
      // Manual entry - clear fields for user to enter
      setValue(`lines.${index}.product_id`, '');
      setValue(`lines.${index}.product_name`, '');
      setValue(`lines.${index}.description`, '');
      setValue(`lines.${index}.unit_price`, 0);
      setValue(`lines.${index}.tax_rate`, defaultTaxRate);
      return;
    }
    
    // Try to find product by name
    const product = products.find((p) => p.name === productName);
    if (product) {
      const currentCurrency = watch('currency') || company?.currency || 'USD';
      const productCurrency = (product as any).currency || company?.currency || 'USD';
      // Convert from product's own currency to the receipt currency
      const convertedPrice = convertCurrency(product.unit_price, productCurrency, currentCurrency, exchangeRates);
      
      setValue(`lines.${index}.product_id`, product.id);
      setValue(`lines.${index}.product_name`, product.name);
      setValue(`lines.${index}.description`, product.name);
      setValue(`lines.${index}.unit_price`, Math.round(convertedPrice * 100) / 100);
      setValue(`lines.${index}.tax_rate`, product.is_taxable ? (Number(product.tax_rate) || defaultTaxRate) : 0);
    } else {
      // If not found, treat as manual entry
      setValue(`lines.${index}.product_id`, '');
      setValue(`lines.${index}.product_name`, productName);
      setValue(`lines.${index}.description`, productName);
    }
  };

  const calculateLineTotal = (line: ReceiptLineInput) => {
    const subtotal = line.quantity * line.unit_price;
    const discount = subtotal * (line.discount_percent / 100);
    return subtotal - discount;
  };

  const calculateLineTax = (line: ReceiptLineInput) => {
    return calculateLineTotal(line) * line.tax_rate;
  };

  const calculateSubtotal = () => {
    return watchLines.reduce((sum, line) => sum + calculateLineTotal(line), 0);
  };

  const calculateTax = () => {
    return watchLines.reduce((sum, line) => sum + calculateLineTax(line), 0);
  };

  const calculateTotal = () => {
    return calculateSubtotal() + calculateTax();
  };

  const formatCurrency = (amount: number) => {
    return currencyFormatter(amount, watchCurrency as any || 'USD');
  };

  const onSubmit = async (data: ReceiptFormData) => {
    if (data.lines.length === 0) {
      toast.error('Please add at least one line item');
      return;
    }

    setLoading(true);
    try {
      if (!company?.id) {
        throw new Error('No company selected');
      }

      const subtotal = calculateSubtotal();
      const tax_amount = calculateTax();
      const total = calculateTotal();
      
      // Use the amount paid from form, default to total if not specified
      const amountPaid = data.amount_paid && data.amount_paid > 0 ? data.amount_paid : total;
      
      const status = amountPaid >= total ? 'paid' : 'partial';

      const receiptPayload = {
        company_id: company.id,
        customer_id: data.customer_id,
        invoice_date: data.receipt_date,
        due_date: data.receipt_date,
        payment_terms: data.payment_method === 'cash' ? 0 : 30,
        reference_invoice_number: data.reference_invoice_number || null,
        notes: data.notes || null,
        currency: data.currency || 'USD',
        status,
        document_type: 'receipt',
        lines: data.lines.map((line) => ({
          product_id: line.product_id || null,
          description: line.description,
          quantity: line.quantity,
          unit_price: line.unit_price,
          discount_percent: line.discount_percent,
          tax_rate: line.tax_rate,
        })),
      };

      const createResponse = await fetch('/api/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(receiptPayload),
      });

      if (!createResponse.ok) {
        const payload = await createResponse.json().catch(() => ({}));
        throw new Error(payload.error || 'Failed to create receipt');
      }

      const created = await createResponse.json();
      const receipt = created?.data;

      if (!receipt?.id) {
        throw new Error('Invalid receipt response');
      }

      // Every customer payment, from any screen, goes through /api/receipts - it's what
      // creates the real ledger entry and keeps the Bank & Cash page in sync. Applied
      // against whichever invoice-shaped document is actually meant to be paid: a linked
      // existing invoice if one was selected, otherwise this receipt document itself.
      if (amountPaid > 0) {
        const baseCurrency = company?.currency || 'USD';
        const receiptCurrency = data.currency || baseCurrency;
        const exchangeRate = getExchangeRate(receiptCurrency, baseCurrency, exchangeRates);
        const paymentResponse = await fetch('/api/receipts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            company_id: company!.id,
            customer_id: data.customer_id,
            payment_date: data.receipt_date,
            amount: amountPaid,
            currency: receiptCurrency,
            exchange_rate: exchangeRate,
            payment_method: data.payment_method,
            bank_account_id: data.payment_method !== 'cash' ? bankAccountId || null : null,
            notes: data.notes || 'Payment recorded during receipt creation',
            invoice_id: selectedInvoice?.id || receipt.id,
          }),
        });

        if (!paymentResponse.ok) {
          const payload = await paymentResponse.json().catch(() => ({}));
          throw new Error(payload.error || 'Failed to record payment');
        }
      }

      // Keep local totals consistent with UI expectations.
      const _computedTotals = { subtotal, tax_amount, total };
      void _computedTotals;

      toast.success('Receipt created successfully!');
      router.push(`/dashboard/receipts/${receipt.id}`);
    } catch (error: any) {
      console.error('Failed to create receipt:', error);
      toast.error(error.message || 'Failed to create receipt');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-cyan-50 p-6">
      <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <PageHeader title="New Receipt" />

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* Receipt Details */}
        <div className="bg-white/80 backdrop-blur-xl border border-blueox-primary/20 rounded-3xl shadow-xl overflow-hidden">
          <div className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="form-group md:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="label mb-0">Customer *</label>
                  <Link
                    href={`/dashboard/customers/new?returnTo=${encodeURIComponent('/dashboard/receipts/new')}`}
                    className="flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800"
                  >
                    <PlusIcon className="w-3 h-3" />
                    New Customer
                  </Link>
                </div>
                <input type="hidden" {...register('customer_id', { required: 'Customer is required' })} />
                <Combobox
                  value={selectedCustomer}
                  onChange={(customer: Customer | null) => {
                    setSelectedCustomer(customer);
                    setValue('customer_id', customer?.id || '', { shouldValidate: true });
                    if (customer?.currency) {
                      setValue('currency', customer.currency);
                    }
                  }}
                >
                  <div className="relative">
                    <ComboboxInput
                      className={`input pr-10 ${errors.customer_id ? 'input-error' : ''}`}
                      displayValue={(customer: Customer | null) => customer?.name || ''}
                      onChange={(e) => setCustomerQuery(e.target.value)}
                      placeholder="Search customers..."
                    />
                    <ComboboxButton className="absolute inset-y-0 right-0 flex items-center pr-2">
                      <ChevronUpDownIcon className="w-5 h-5 text-gray-400" />
                    </ComboboxButton>
                    <ComboboxOptions className="absolute z-50 mt-1 max-h-60 w-full overflow-auto rounded-lg bg-white shadow-lg border border-gray-200 py-1 text-sm">
                      {customers
                        .filter((c) =>
                          customerQuery === '' ||
                          c.name.toLowerCase().includes(customerQuery.toLowerCase()) ||
                          (c.email || '').toLowerCase().includes(customerQuery.toLowerCase())
                        )
                        .map((customer) => (
                          <ComboboxOption
                            key={customer.id}
                            value={customer}
                            className="group flex items-center justify-between px-3 py-2 cursor-pointer hover:bg-blue-50 data-[focus]:bg-blue-50"
                          >
                            <div>
                              <span className="font-medium text-gray-900">{customer.name}</span>
                              {customer.email && (
                                <span className="ml-2 text-xs text-gray-400">{customer.email}</span>
                              )}
                            </div>
                            <CheckIcon className="w-4 h-4 text-blue-600 hidden group-data-[selected]:block" />
                          </ComboboxOption>
                        ))}
                      {customerQuery !== '' && customers.filter((c) =>
                        c.name.toLowerCase().includes(customerQuery.toLowerCase()) ||
                        (c.email || '').toLowerCase().includes(customerQuery.toLowerCase())
                      ).length === 0 && (
                        <div className="px-3 py-2 text-gray-500 text-sm">No customers found</div>
                      )}
                      <div className="border-t border-gray-100 mt-1 pt-1">
                        <Link
                          href={`/dashboard/customers/new?returnTo=${encodeURIComponent('/dashboard/receipts/new')}`}
                          className="flex items-center gap-2 px-3 py-2 text-sm text-blue-600 font-medium hover:bg-blue-50"
                        >
                          <PlusIcon className="w-4 h-4" />
                          Create New Customer
                        </Link>
                      </div>
                    </ComboboxOptions>
                  </div>
                </Combobox>
                {errors.customer_id && (
                  <p className="form-error">{errors.customer_id.message}</p>
                )}
              </div>

              <div className="form-group">
                <label className="label">Receipt Date *</label>
                <input
                  type="date"
                  {...register('receipt_date', { required: 'Receipt date is required' })}
                  className={`input ${errors.receipt_date ? 'input-error' : ''}`}
                />
              </div>

              <div className="form-group">
                <label className="label">Payment Method *</label>
                <select {...register('payment_method')} className="input">
                  <option value="cash">Cash</option>
                  <option value="check">Check</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="credit_card">Credit Card</option>
                  <option value="stripe">Stripe</option>
                  <option value="other">Other</option>
                </select>
              </div>

              {watchPaymentMethod !== 'cash' && (
                <div className="form-group">
                  <label className="label">Bank Account</label>
                  {bankAccounts.length > 0 ? (
                    <select value={bankAccountId} onChange={(e) => setBankAccountId(e.target.value)} className="input">
                      {bankAccounts.map((a) => (
                        <option key={a.id} value={a.id}>{a.name}{a.bank_name ? ` (${a.bank_name})` : ''}</option>
                      ))}
                    </select>
                  ) : (
                    <p className="text-xs text-gray-500">
                      No bank accounts set up yet, this payment will be recorded against your default cash account.{' '}
                      <Link href="/dashboard/bank" className="text-blueox-primary hover:underline">Set one up</Link>
                    </p>
                  )}
                </div>
              )}

              <div className="form-group">
                <label className="label">Currency *</label>
                <CurrencySelect
                  value={watchCurrency || 'USD'}
                  onChange={(e) => {
                    const newCurrency = e.target.value;
                    const oldCurrency = previousCurrency;
                    
                    console.log('Currency change:', { oldCurrency, newCurrency, exchangeRates });
                    
                    // Convert existing line items to new currency
                    if (oldCurrency !== newCurrency) {
                      const oldRate = exchangeRates[oldCurrency] || 1;
                      const newRate = exchangeRates[newCurrency] || 1;
                      const conversionFactor = newRate / oldRate;
                      
                      console.log('Conversion:', { oldRate, newRate, conversionFactor });
                      
                      // Convert all line items
                      watchLines.forEach((line, index) => {
                        const convertedUnitPrice = line.unit_price * conversionFactor;
                        setValue(`lines.${index}.unit_price`, Math.round(convertedUnitPrice * 100) / 100);
                      });
                      
                      setPreviousCurrency(newCurrency);
                    }
                    
                    setValue('currency', newCurrency);
                  }}
                />
              </div>

              <div className="form-group md:col-span-2">
                <label className="label">Related Invoice Number (Optional)</label>
                {prefilledInvoiceId && selectedInvoice ? (
                  <div className="input bg-gray-50 text-gray-700 flex items-center justify-between">
                    <span>{selectedInvoice.invoice_number} — Balance: {formatCurrency(selectedInvoice.balance_due)}</span>
                    <span className="text-xs text-gray-400 ml-2">linked from invoice</span>
                  </div>
                ) : !isManualInvoiceEntry ? (
                  <Combobox
                    value={selectedInvoice}
                    onChange={(invoice: CustomerInvoice | null) => {
                      setSelectedInvoice(invoice);
                      if (invoice) {
                        setValue('reference_invoice_number', invoice.invoice_number);
                        handleInvoiceSelect(invoice.invoice_number);
                      } else {
                        setValue('reference_invoice_number', '');
                        handleInvoiceSelect('');
                      }
                    }}
                  >
                    <div className="relative">
                      <ComboboxInput
                        className="input pr-10"
                        displayValue={(invoice: CustomerInvoice | null) =>
                          invoice ? `${invoice.invoice_number} — Balance: ${formatCurrency(invoice.balance_due)}` : ''
                        }
                        onChange={(e) => setInvoiceQuery(e.target.value)}
                        placeholder={watchCustomerId ? 'Search invoices...' : 'Select a customer first'}
                        disabled={!watchCustomerId}
                      />
                      <ComboboxButton className="absolute inset-y-0 right-0 flex items-center pr-2" disabled={!watchCustomerId}>
                        <ChevronUpDownIcon className="w-5 h-5 text-gray-400" />
                      </ComboboxButton>
                      <ComboboxOptions className="absolute z-50 mt-1 max-h-60 w-full overflow-auto rounded-lg bg-white shadow-lg border border-gray-200 py-1 text-sm">
                        {customerInvoices.length === 0 && (
                          <div className="px-3 py-2 text-gray-400 text-sm italic">No unpaid invoices for this customer</div>
                        )}
                        {customerInvoices
                          .filter((inv) =>
                            invoiceQuery === '' ||
                            inv.invoice_number.toLowerCase().includes(invoiceQuery.toLowerCase())
                          )
                          .map((invoice) => (
                            <ComboboxOption
                              key={invoice.id}
                              value={invoice}
                              className="group flex items-center justify-between px-3 py-2 cursor-pointer hover:bg-blue-50 data-[focus]:bg-blue-50"
                            >
                              <div>
                                <span className="font-medium text-gray-900">{invoice.invoice_number}</span>
                                <span className="ml-2 text-xs text-gray-500">
                                  Due: {formatCurrency(invoice.balance_due)}
                                </span>
                              </div>
                              <CheckIcon className="w-4 h-4 text-blue-600 hidden group-data-[selected]:block" />
                            </ComboboxOption>
                          ))}
                        {invoiceQuery !== '' && customerInvoices.filter((inv) =>
                          inv.invoice_number.toLowerCase().includes(invoiceQuery.toLowerCase())
                        ).length === 0 && customerInvoices.length > 0 && (
                          <div className="px-3 py-2 text-gray-500 text-sm">No invoices match your search</div>
                        )}
                        <div className="border-t border-gray-100 mt-1 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setIsManualInvoiceEntry(true);
                              setSelectedInvoice(null);
                              setValue('reference_invoice_number', '');
                              handleInvoiceSelect('');
                            }}
                            className="flex items-center gap-2 w-full px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 text-left"
                          >
                            Enter external invoice number manually...
                          </button>
                        </div>
                      </ComboboxOptions>
                    </div>
                  </Combobox>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      {...register('reference_invoice_number')}
                      className="input flex-1"
                      placeholder="e.g., EXT-INV-12345"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setIsManualInvoiceEntry(false);
                        setValue('reference_invoice_number', '');
                        handleInvoiceSelect('');
                        setSelectedInvoice(null);
                        setInvoiceQuery('');
                      }}
                      className="btn-secondary whitespace-nowrap"
                    >
                      Select from List
                    </button>
                  </div>
                ) }
                <p className="text-sm text-gray-500 mt-1">
                  {isManualInvoiceEntry
                    ? 'Type external/physical invoice number and enter items manually below'
                    : customerInvoices.length > 0
                      ? `${customerInvoices.length} unpaid invoice(s) — select to auto-fill line items`
                      : 'Select a customer first to see their unpaid invoices'}
                </p>
              </div>

              <div className="form-group">
                <label className="label">Amount Paid *</label>
                <input
                  type="number"
                  step="0.01"
                  {...register('amount_paid', { min: 0 })}
                  className="input"
                  placeholder="0.00"
                />
                <p className="text-sm text-gray-500 mt-1">
                  Leave empty or 0 to record full payment. Enter partial amount if not fully paid.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Line Items */}
        <div className="bg-white/80 backdrop-blur-xl border border-blueox-primary/20 rounded-3xl shadow-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-blueox-primary/20 flex items-center justify-between">
            <h3 className="text-lg font-semibold">Line Items</h3>
            <button
              type="button"
              onClick={() =>
                append({
                  product_id: '',
                  product_name: '',
                  description: '',
                  quantity: 1,
                  unit_price: 0,
                  discount_percent: 0,
                  tax_rate: defaultTaxRate,
                })
              }
              className="btn-secondary"
            >
              <PlusIcon className="w-4 h-4 mr-2" />
              Add Line
            </button>
          </div>
          <div className="p-6">
            <div className="space-y-4">
              {fields.map((field, index) => (
                <div key={field.id} className="p-4 bg-gray-50 rounded-lg space-y-3">
                  <div className="flex items-start justify-between">
                    <span className="text-sm font-medium text-gray-700">Item {index + 1}</span>
                    {fields.length > 1 && (
                      <button
                        type="button"
                        onClick={() => remove(index)}
                        className="text-red-600 hover:text-red-700"
                      >
                        <TrashIcon className="w-5 h-5" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="form-group">
                      <label className="label text-sm">Product/Service</label>
                      <input
                        {...register(`lines.${index}.product_name`)}
                        list={`products-${index}`}
                        onChange={(e) => handleProductChange(index, e.target.value)}
                        className="input input-sm"
                        placeholder="Type or select a product"
                      />
                      <datalist id={`products-${index}`}>
                        {products.map((product) => (
                          <option key={product.id} value={product.name} />
                        ))}
                      </datalist>
                    </div>

                    <div className="form-group">
                      <label className="label text-sm">Description *</label>
                      <input
                        {...register(`lines.${index}.description`, { required: true })}
                        className="input input-sm"
                        placeholder="Item description"
                      />
                    </div>

                    <div className="form-group">
                      <label className="label text-sm">Quantity *</label>
                      <input
                        type="number"
                        step="0.01"
                        {...register(`lines.${index}.quantity`, { required: true, min: 0.01 })}
                        className="input input-sm"
                      />
                    </div>

                    <div className="form-group">
                      <label className="label text-sm">Unit Price *</label>
                      <input
                        type="number"
                        step="0.01"
                        {...register(`lines.${index}.unit_price`, { required: true, min: 0 })}
                        className="input input-sm"
                      />
                    </div>

                    <div className="form-group">
                      <label className="label text-sm">Discount %</label>
                      <input
                        type="number"
                        step="0.01"
                        {...register(`lines.${index}.discount_percent`)}
                        className="input input-sm"
                        placeholder="0.00"
                      />
                    </div>

                    <div className="form-group">
                      <label className="label text-sm">Tax Rate</label>
                      <input
                        type="number"
                        step="0.0001"
                        {...register(`lines.${index}.tax_rate`)}
                        className="input input-sm"
                        placeholder="0.0625"
                      />
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-sm text-gray-600">Line Total: </span>
                    <span className="font-semibold text-green-600">
                      {formatCurrency(calculateLineTotal(watchLines[index]) + calculateLineTax(watchLines[index]))}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Totals */}
        <div className="bg-white/80 backdrop-blur-xl border border-blueox-primary/20 rounded-3xl shadow-xl overflow-hidden">
          <div className="p-6">
            <div className="flex justify-end">
              <div className="w-80 space-y-2">
                <div className="flex justify-between">
                  <span className="text-gray-600">Subtotal:</span>
                  <span className="font-medium">{formatCurrency(calculateSubtotal())}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Tax:</span>
                  <span className="font-medium">{formatCurrency(calculateTax())}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-gray-200">
                  <span className="text-lg font-semibold text-green-600">Total Amount Paid:</span>
                  <FitNumber value={formatCurrency(calculateTotal())} className="font-bold text-green-600" />
                </div>
                {(() => {
                  const total = calculateTotal();
                  const amountPaid = watchAmountPaid && watchAmountPaid > 0 ? Number(watchAmountPaid) : total;
                  const balanceRemaining = total - amountPaid;
                  if (balanceRemaining === 0) return null;
                  return (
                    <div className="flex justify-between pt-1">
                      <span className="text-sm font-medium text-gray-600">Balance Remaining:</span>
                      <span className={`font-semibold ${balanceRemaining > 0 ? 'text-red-600' : 'text-amber-600'}`}>
                        {formatCurrency(Math.abs(balanceRemaining))}
                        {balanceRemaining < 0 ? ' overpaid' : ''}
                      </span>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>

        {/* Notes */}
        <div className="bg-white/80 backdrop-blur-xl border border-blueox-primary/20 rounded-3xl shadow-xl overflow-hidden">
          <div className="p-6">
            <div className="form-group">
              <label className="label">Notes</label>
              <textarea
                {...register('notes')}
                rows={4}
                className="input"
                placeholder="Additional notes about this receipt..."
              />
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between">
          <Link href="/dashboard/receipts" className="btn-secondary">
            Cancel
          </Link>
          <button type="submit" disabled={loading} className="btn-primary">
            {loading ? 'Creating...' : 'Create Receipt'}
          </button>
        </div>
      </form>
      </div>
    </div>
  );
}

