// =====================================================================
// Smart Shop Management Pro — গ্লোবাল কনস্ট্যান্ট ও ডিফল্ট সেটিংস
// =====================================================================
import {AppearancePrefs} from './types';

// Google Apps Script Web App API লিংক — শুধুমাত্র এই ফাইল (GitHub) থেকেই পরিবর্তনযোগ্য
// (ওয়েবসাইটের ভেতরে URL পরিবর্তনের কোনো অপশন রাখা হয়নি)
export const DEFAULT_API_URL =
  'https://script.google.com/macros/s/AKfycbyz2cC9Uoq5iR7L8oTn10De9tn2UqG6xsjyG6SFpAatGWdJNKeyzWfPxE4nQJyXZG2G/exec';

// লোকাল স্টোরেজে ব্যবহৃত কী-সমূহ (প্রতিটি ইউজারের সেটিংস আলাদাভাবে সংরক্ষিত থাকে)
export const STORE_TOKEN_KEY = 'smartshop_gas_session_token';
export const STORE_LANG_KEY = 'smartshop_lang';
export const STORE_SOUND_KEY = 'smartshop_sound';
export const STORE_SHARED_LOGO_KEY = 'smartshop_cached_logo';
export const STORE_SHARED_NAME_KEY = 'smartshop_cached_shop_name';
export const STORE_APPEARANCE_PREFIX = 'smartshop_appearance_v1_';
export const STORE_INVOICE_IMG_PREFIX = 'smartshop_invoice_img_v1_';
export const STORE_CALC_HIST_KEY = 'ssp_calc_history_v2';

// নতুন ইউজারের জন্য ডিফল্ট থিম ও ফন্ট সাইজ
export const DEFAULT_APPEARANCE: AppearancePrefs = {
  fontSize: 16,
  accentColor: '#047857',
  dark: false,
  animLevel: 'smooth',
  density: 'comfortable',
  bgImageDataUrl: '',
  bgOpacity: 0.12,
  bgBlur: 0,
  mobileShortcutBar: false,
};

export const ACCENT_PRESETS: Array<{nameBn: string; nameEn: string; hex: string}> = [
  {nameBn: 'এমেরাল্ড সবুজ', nameEn: 'Emerald', hex: '#047857'},
  {nameBn: 'টিল নীলচে', nameEn: 'Teal', hex: '#0f766e'},
  {nameBn: 'রয়েল ব্লু', nameEn: 'Royal Blue', hex: '#1d4ed8'},
  {nameBn: 'ওশান স্কাই', nameEn: 'Ocean', hex: '#0369a1'},
  {nameBn: 'ইন্ডিগো', nameEn: 'Indigo', hex: '#4338ca'},
  {nameBn: 'অ্যাম্বার গোল্ড', nameEn: 'Amber', hex: '#b45309'},
  {nameBn: 'ক্রিমসন রোজ', nameEn: 'Rose', hex: '#be123c'},
  {nameBn: 'স্ল্যাট চারকোল', nameEn: 'Slate', hex: '#0f172a'},
];

export const EXPENSE_CATEGORIES: Array<{value: string; bn: string; en: string}> = [
  {value: 'Shop Rent', bn: 'দোকান ভাড়া', en: 'Shop Rent'},
  {value: 'Electricity', bn: 'বিদ্যুৎ বিল', en: 'Electricity'},
  {value: 'Internet', bn: 'ইন্টারনেট বিল', en: 'Internet'},
  {value: 'Transport', bn: 'যাতায়াত ও পরিবহন', en: 'Transport'},
  {value: 'Salary', bn: 'কর্মচারী বেতন', en: 'Salary'},
  {value: 'Food', bn: 'নাস্তা ও খাবার', en: 'Food & Refreshment'},
  {value: 'Maintenance', bn: 'মেরামত ও রক্ষণাবেক্ষণ', en: 'Maintenance'},
  {value: 'Packaging', bn: 'প্যাকেজিং ও ব্যাগ', en: 'Packaging'},
  {value: 'Other', bn: 'অন্যান্য খরচ', en: 'Other'},
];

export const MFS_PROVIDERS = ['bKash', 'Nagad', 'Rocket', 'Upay', 'Other'];

export const KEYBOARD_SHORTCUTS = [
  {keys: 'Alt + D', bn: 'ড্যাশবোর্ডে যান', en: 'Go to Dashboard', view: 'dashboard'},
  {keys: 'Alt + P', bn: 'পিওএস বিক্রয় স্ক্রিন', en: 'Open POS Billing', view: 'pos'},
  {keys: 'Alt + S', bn: 'বিক্রয় তালিকা', en: 'Sales History', view: 'sales'},
  {keys: 'Alt + I', bn: 'পণ্য ও মজুদ', en: 'Inventory & Stock', view: 'inventory'},
  {keys: 'Alt + B', bn: 'ক্রয় ব্যবস্থাপনা', en: 'Purchases', view: 'purchases'},
  {keys: 'Alt + E', bn: 'খরচ হিসাব', en: 'Expenses', view: 'expenses'},
  {keys: 'Alt + U', bn: 'ক্রেতা ও বাকি', en: 'Customers & Due', view: 'due'},
  {keys: 'Alt + T', bn: 'সাপ্লায়ার তালিকা', en: 'Suppliers', view: 'suppliers'},
  {keys: 'Alt + X', bn: 'দৈনিক ক্যাশবক্স', en: 'Daily Cashbox', view: 'cashbox'},
  {keys: 'Alt + V', bn: 'চালান ও রসিদ হাব', en: 'Invoices Hub', view: 'invoices'},
  {keys: 'Alt + R', bn: 'রিপোর্ট ও লাভ-ক্ষতি', en: 'Reports & P/L', view: 'reports'},
  {keys: 'Alt + C', bn: 'স্মার্ট ক্যালকুলেটর প্রো', en: 'Smart Calculator Pro', view: ''},
  {keys: 'Ctrl + K / Alt + K', bn: 'কুইক সার্চ ও কমান্ড', en: 'Quick Command Search', view: ''},
  {keys: 'Alt + H / ?', bn: 'কীবোর্ড শর্টকাট তালিকা', en: 'Shortcuts Guide', view: ''},
  {keys: 'Esc', bn: 'মডাল বা মেনু বন্ধ করুন', en: 'Close Modal / Drawer', view: ''},
];
