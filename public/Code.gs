/**
 * ============================================================================
 * SMART SHOP MANAGEMENT PRO — ALL-IN-ONE GOOGLE APPS SCRIPT BACKEND (Code.gs)
 * ============================================================================
 * Architecture : Single-file Google Apps Script Web App + Google Sheets DB
 * Timezone     : Asia/Dhaka | Currency: BDT (৳)
 * Backup       : Google Drive (SmartShop_Pro_Backups)
 * Deployment   : Execute as "Me" | Who has access: "Anyone"
 *                (Auth & permissions are strictly enforced server-side below)
 *
 * SETUP (1-time):
 * 1. Open your Google Sheet -> Extensions -> Apps Script.
 * 2. Paste this ENTIRE file into Code.gs and Save.
 * 3. (Optional) Project Settings -> Script Properties -> Add SS_ID = your Sheet ID.
 *    If omitted, this script uses the active Google Sheet it is bound to.
 * 4. Run initializeDatabase() once and approve permissions.
 * 5. (Optional) Run installDailyBackupTrigger() for daily 23:00 Drive backups.
 * 6. Deploy -> New deployment -> Web app -> Execute as: Me -> Access: Anyone.
 * 7. Copy the Web App URL (ending in /exec) into your GitHub Pages index.html.
 * ============================================================================
 */

const APP_TZ = 'Asia/Dhaka';
const SESSION_TTL_HOURS = 720; // 30 days persistent session (explicit logout revokes immediately)
const BACKUP_FOLDER_NAME = 'SmartShop_Pro_Backups';
const HASH_ITERATIONS = 600;

const SCHEMAS = {
  Users: [
    'id', 'fullName', 'username', 'email', 'mobile', 'role', 'status',
    'passwordHash', 'salt', 'permissionsJson', 'failedAttempts', 'lockedUntil',
    'bannedUntil', 'isDeleted', 'deletedAt',
    'recoveryCodeHash', 'recoveryCodeExpiresAt', 'lastLoginAt', 'createdAt', 'updatedAt'
  ],
  PasswordResetRequests: [
    'id', 'userId', 'username', 'fullName', 'email', 'mobile',
    'status', 'requestedAt', 'resolvedAt', 'resolvedBy', 'expiresAt'
  ],
  Sessions: ['tokenHash', 'userId', 'createdAt', 'expiresAt'],
  Categories: ['id', 'name', 'nameBn', 'ownerUserId', 'createdAt'],
  Products: [
    'id', 'name', 'categoryId', 'categoryName', 'sku', 'barcode', 'barcodeFormat',
    'unit', 'purchasePrice', 'sellingPrice', 'stockQty', 'minStockLevel',
    'isDeleted', 'ownerUserId', 'createdAt', 'updatedAt'
  ],
  Sales: [
    'id', 'invoiceNo', 'clientTxId', 'customerId', 'customerName', 'customerMobile',
    'subtotal', 'discount', 'grandTotal', 'paidAmount', 'dueAmount', 'cogsTotal',
    'grossProfit', 'paymentMethod', 'initialPayMethod', 'mobileProvider', 'mobileTxId', 'mobileNumber', 'notes',
    'itemsJson', 'isDeleted', 'ownerUserId', 'ownerName', 'date', 'time', 'createdAt', 'updatedAt'
  ],
  SaleItems: ['id', 'saleId', 'productId', 'productName', 'sku', 'qty', 'unitPrice', 'unitCost', 'lineTotal'],
  Purchases: [
    'id', 'invoiceNo', 'clientTxId', 'supplierId', 'supplierName', 'totalAmount',
    'paidAmount', 'dueAmount', 'paymentMethod', 'mobileProvider', 'mobileTxId',
    'notes', 'itemsJson', 'isDeleted', 'ownerUserId', 'ownerName', 'date', 'time', 'createdAt', 'updatedAt'
  ],
  PurchaseItems: ['id', 'purchaseId', 'productId', 'productName', 'sku', 'qty', 'unitCost', 'lineTotal'],
  Expenses: [
    'id', 'clientTxId', 'title', 'category', 'amount', 'paymentMethod',
    'mobileProvider', 'mobileTxId', 'description', 'isDeleted',
    'ownerUserId', 'ownerName', 'date', 'time', 'createdAt'
  ],
  Customers: [
    'id', 'customerCode', 'name', 'mobile', 'address', 'notes',
    'totalSales', 'totalPaid', 'totalDue', 'isDeleted', 'ownerUserId', 'createdAt', 'updatedAt'
  ],
  DuePayments: [
    'id', 'receiptNo', 'clientTxId', 'customerId', 'customerName', 'amount',
    'paymentMethod', 'mobileProvider', 'mobileTxId', 'previousDue', 'remainingDue',
    'notes', 'ownerUserId', 'ownerName', 'date', 'time', 'createdAt'
  ],
  Suppliers: [
    'id', 'supplierCode', 'name', 'businessName', 'mobile', 'address', 'notes',
    'totalPurchases', 'totalPaid', 'totalDue', 'isDeleted', 'ownerUserId', 'createdAt', 'updatedAt'
  ],
  SupplierPayments: [
    'id', 'receiptNo', 'clientTxId', 'supplierId', 'supplierName', 'amount',
    'paymentMethod', 'mobileProvider', 'mobileTxId', 'previousDue', 'remainingDue',
    'notes', 'ownerUserId', 'ownerName', 'date', 'time', 'createdAt'
  ],
  StockLedger: [
    'id', 'productId', 'productName', 'sku', 'type', 'qtyChange', 'balanceAfter',
    'unitCost', 'referenceId', 'referenceType', 'note', 'ownerUserId', 'ownerName',
    'date', 'time', 'createdAt'
  ],
  Cashbox: [
    'id', 'date', 'status', 'openingBalance', 'cashSales', 'customerCashPayments',
    'otherCashIn', 'cashDeposits', 'cashPurchases', 'cashExpenses',
    'supplierCashPayments', 'cashWithdrawals', 'otherCashOut', 'expectedClosing',
    'actualCounted', 'difference', 'closingNote', 'ownerUserId', 'openedBy', 'openedAt', 'closedBy', 'closedAt'
  ],
  CashTransactions: [
    'id', 'cashboxId', 'date', 'time', 'type', 'direction', 'amount',
    'referenceId', 'referenceType', 'note', 'ownerUserId', 'ownerName', 'createdAt'
  ],
  Invoices: ['invoiceNo', 'type', 'referenceId', 'amount', 'date', 'ownerUserId', 'createdAt'],
  AuditLogs: ['id', 'userId', 'username', 'actionType', 'module', 'recordId', 'summary', 'result', 'timestamp'],
  RecycleBin: ['id', 'originalModule', 'originalRecordId', 'label', 'dataJson', 'deletedByUserId', 'deletedByName', 'deletedAt'],
  Notifications: ['id', 'type', 'severity', 'title', 'message', 'isRead', 'targetRole', 'ownerUserId', 'createdAt'],
  BackupHistory: ['id', 'driveFileId', 'filename', 'type', 'sizeBytes', 'status', 'createdBy', 'createdAt'],
  SyncQueue: ['clientTxId', 'userId', 'module', 'recordId', 'processedAt'],
  Settings: ['key', 'value', 'updatedAt']
};

const DEFAULT_USER_PERMS = {
  canCreateSales: true,
  canCreatePurchases: true,
  canManageInventory: true,
  canCreateExpenses: true,
  canManageCustomers: true,
  canRecordDuePayments: true,
  canManageCashbox: true
};

const ADMIN_PERMS = {
  canCreateSales: true,
  canCreatePurchases: true,
  canManageInventory: true,
  canCreateExpenses: true,
  canManageCustomers: true,
  canRecordDuePayments: true,
  canManageCashbox: true
};

// ============================================================================
// HTTP ENTRY POINTS (CORS-safe for GitHub Pages via text/plain POST JSON)
// ============================================================================
function doGet(e) {
  const ss = getSS_();
  const initialized = Boolean(ss.getSheetByName('Users'));
  return jsonOut_({
    ok: true,
    service: 'Smart Shop Management Pro API',
    timezone: APP_TZ,
    currency: 'BDT',
    initialized: initialized,
    serverTime: dhakaNow_().iso
  });
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const req = JSON.parse(raw);
    const action = String(req.action || '');
    const data = req.data || {};
    const token = String(req.token || '');

    // Public endpoints
    if (action === 'auth.status') return jsonOut_(apiAuthStatus_());
    if (action === 'auth.setup') return jsonOut_(apiSetupAdmin_(data));
    if (action === 'auth.login') return jsonOut_(apiLogin_(data));
    if (action === 'auth.register') return jsonOut_(apiRegister_(data));
    if (action === 'auth.requestReset') return jsonOut_(apiRequestReset_(data));
    if (action === 'auth.recover') return jsonOut_(apiRecover_(data));
    if (action === 'system.initialize') return jsonOut_(apiSystemInitialize_(token));

    // Authenticated endpoints
    const authSession = requireSession_(token);
    const requestedWorkspace = req.workspaceUserId || data.workspaceUserId || '';
    const scope = resolveScope_(authSession, requestedWorkspace);

    switch (action) {
      case 'auth.me': return jsonOut_({ ok: true, user: safeUser_(authSession) });
      case 'auth.logout': return jsonOut_(apiLogout_(token));
      case 'auth.changePassword': return jsonOut_(apiChangePassword_(data, authSession));
      case 'bootstrap': return jsonOut_(apiBootstrap_(scope));
      case 'categories.create': return jsonOut_(apiCreateCategory_(data, scope));
      case 'products.save': return jsonOut_(apiSaveProduct_(data, scope));
      case 'products.adjust': return jsonOut_(apiAdjustStock_(data, scope));
      case 'products.delete': return jsonOut_(apiSoftDelete_('Products', data.id, scope));
      case 'sales.create': return jsonOut_(apiCreateSale_(data, scope));
      case 'sales.delete': return jsonOut_(apiVoidSale_(data.id, scope));
      case 'purchases.create': return jsonOut_(apiCreatePurchase_(data, scope));
      case 'expenses.create': return jsonOut_(apiCreateExpense_(data, scope));
      case 'expenses.delete': return jsonOut_(apiDeleteExpense_(data.id, scope));
      case 'customers.create': return jsonOut_(apiCreateCustomer_(data, scope));
      case 'due.pay': return jsonOut_(apiRecordDuePayment_(data, scope));
      case 'suppliers.create': return jsonOut_(apiCreateSupplier_(data, scope));
      case 'suppliers.pay': return jsonOut_(apiRecordSupplierPayment_(data, scope));
      case 'cashbox.open': return jsonOut_(apiOpenCashbox_(data, scope));
      case 'cashbox.tx': return jsonOut_(apiManualCashTx_(data, scope));
      case 'cashbox.close': return jsonOut_(apiCloseCashbox_(data, scope));
      case 'notifications.readAll': return jsonOut_(apiReadAllNotifications_(scope));
      case 'settings.save': return jsonOut_(apiSaveSettings_(data, scope));
      case 'data.export': return jsonOut_(apiExportMyData_(scope));
      case 'data.import': return jsonOut_(apiImportMyData_(data, scope));
      case 'sync.batch': return jsonOut_(apiSyncBatch_(data, authSession, requestedWorkspace));
      case 'admin.users': requireAdmin_(authSession); return jsonOut_(apiAdminUsers_());
      case 'admin.userUpdate': requireAdmin_(authSession); return jsonOut_(apiUpdateUser_(data, authSession));
      case 'admin.userBan': requireAdmin_(authSession); return jsonOut_(apiBanUser_(data, authSession));
      case 'admin.userSetPassword': requireAdmin_(authSession); return jsonOut_(apiSetUserPassword_(data, authSession));
      case 'admin.userDelete': requireAdmin_(authSession); return jsonOut_(apiDeleteUser_(data, authSession));
      case 'admin.issueRecovery': requireAdmin_(authSession); return jsonOut_(apiIssueRecovery_(data, authSession));
      case 'admin.resetRequests': requireAdmin_(authSession); return jsonOut_({ ok: true, requests: getRows_('PasswordResetRequests').reverse() });
      case 'admin.resetApprove': requireAdmin_(authSession); return jsonOut_(apiApproveReset_(data, authSession));
      case 'admin.resetReject': requireAdmin_(authSession); return jsonOut_(apiRejectReset_(data, authSession));
      case 'admin.broadcast': requireAdmin_(authSession); return jsonOut_(apiBroadcast_(data, authSession));
      case 'admin.audit': requireAdmin_(authSession); return jsonOut_({ ok: true, logs: getRows_('AuditLogs').reverse().slice(0, 400) });
      case 'admin.recycleList': requireAdmin_(authSession); return jsonOut_({ ok: true, items: getRows_('RecycleBin').reverse() });
      case 'admin.recycleRestore': requireAdmin_(authSession); return jsonOut_(apiRestoreRecycle_(data.id, authSession));
      case 'admin.recyclePurge': requireAdmin_(authSession); return jsonOut_(apiPurgeRecycle_(data.id, authSession));
      case 'admin.backupCreate': requireAdmin_(authSession); return jsonOut_(apiCreateDriveBackup_('MANUAL', authSession.username));
      case 'admin.backupList': requireAdmin_(authSession); return jsonOut_({ ok: true, backups: getRows_('BackupHistory').reverse() });
      case 'admin.settingsSave': requireAdmin_(authSession); return jsonOut_(apiSaveSettings_(data, scope));
      case 'admin.systemExport': requireAdmin_(authSession); return jsonOut_(apiAdminSystemExport_(authSession));
      case 'admin.systemImport': requireAdmin_(authSession); return jsonOut_(apiAdminSystemImport_(data, authSession));
      case 'admin.systemWipe': requireAdmin_(authSession); return jsonOut_(apiAdminSystemWipe_(data, authSession));
      default:
        return jsonOut_({ ok: false, error: 'Unknown action: ' + action });
    }
  } catch (err) {
    return jsonOut_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ============================================================================
// DATABASE INITIALIZATION & LOW-LEVEL SHEET HELPERS
// ============================================================================
function getSS_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('SS_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}

function initializeDatabase() {
  return withLock_(function() {
    const ss = getSS_();
    ss.setSpreadsheetTimeZone(APP_TZ);
    const names = Object.keys(SCHEMAS);
    for (let i = 0; i < names.length; i++) {
      const name = names[i];
      let sh = ss.getSheetByName(name);
      if (!sh) {
        sh = ss.insertSheet(name);
        sh.appendRow(SCHEMAS[name]);
        sh.getRange(1, 1, 1, SCHEMAS[name].length)
          .setFontWeight('bold')
          .setBackground('#047857')
          .setFontColor('#FFFFFF');
        sh.setFrozenRows(1);
      } else if (sh.getLastRow() === 0) {
        sh.appendRow(SCHEMAS[name]);
        sh.setFrozenRows(1);
      } else {
        // Safely ensure any newly added schema columns exist on legacy sheets
        const lastCol = Math.max(1, sh.getLastColumn());
        const existingHeaders = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
        const expected = SCHEMAS[name];
        if (existingHeaders.length < expected.length || expected.some(function(h, idx) { return existingHeaders[idx] !== h; })) {
          sh.getRange(1, 1, 1, expected.length).setValues([expected]).setFontWeight('bold').setBackground('#047857').setFontColor('#FFFFFF');
        }
      }
    }
    // Seed default categories only if empty (no fake transactions)
    if (getRows_('Categories').length === 0) {
      const now = dhakaNow_().iso;
      const defaults = [
        ['CAT-GROCERY', 'Grocery', 'মুদি পণ্য'],
        ['CAT-BEVERAGE', 'Beverages', 'পানীয়'],
        ['CAT-ELECTRONICS', 'Electronics', 'ইলেকট্রনিক্স'],
        ['CAT-STATIONERY', 'Stationery', 'স্টেশনারি'],
        ['CAT-COSMETICS', 'Cosmetics', 'কসমেটিক্স'],
        ['CAT-GENERAL', 'General', 'সাধারণ']
      ];
      defaults.forEach(function(d) {
        appendRow_('Categories', { id: d[0], name: d[1], nameBn: d[2], ownerUserId: 'SYSTEM', createdAt: now });
      });
    }
    // Seed default settings only if empty
    if (getRows_('Settings').length === 0) {
      const defSettings = {
        shopName: 'Smart Shop Management Pro',
        shopNameBn: 'স্মার্ট শপ ম্যানেজমেন্ট প্রো',
        tagline: 'Quality Products & Honest Service',
        address: 'Dhaka, Bangladesh',
        phone: '',
        email: '',
        invoicePrefix: 'INV',
        invoiceFooter: 'Thank you for shopping with us! / আমাদের সাথে কেনাকাটার জন্য ধন্যবাদ!',
        thermalWidth: '80mm',
        autoApproveUsers: 'false'
      };
      const now = dhakaNow_().iso;
      Object.keys(defSettings).forEach(function(k) {
        appendRow_('Settings', { key: k, value: defSettings[k], updatedAt: now });
      });
    }
    return { ok: true, sheetsCreated: names.length };
  });
}

function getSheetOrCreate_(sheetName) {
  const ss = getSS_();
  let sh = ss.getSheetByName(sheetName);
  if (!sh) {
    const headers = SCHEMAS[sheetName];
    if (!headers) return null;
    sh = ss.insertSheet(sheetName);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#0f766e').setFontColor('#ffffff');
  }
  return sh;
}

function getRows_(sheetName) {
  const ss = getSS_();
  let sh = ss.getSheetByName(sheetName);
  if (!sh) return [];
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  const values = sh.getDataRange().getValues();
  const headers = values[0];
  const out = [];
  for (let r = 1; r < values.length; r++) {
    const obj = { _rowIndex: r + 1 };
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = values[r][c];
    }
    out.push(obj);
  }
  return out;
}

function appendRow_(sheetName, obj) {
  const sh = getSheetOrCreate_(sheetName);
  if (!sh) throw new Error('Unknown sheet schema: ' + sheetName);
  const headers = SCHEMAS[sheetName];
  const row = headers.map(function(h) {
    const v = obj[h];
    if (v === undefined || v === null) return '';
    return v;
  });
  sh.appendRow(row);
  return obj;
}

function updateRow_(sheetName, idKey, idVal, patch) {
  const sh = getSheetOrCreate_(sheetName);
  if (!sh) throw new Error('Unknown sheet schema: ' + sheetName);
  const headers = SCHEMAS[sheetName];
  const rows = getRows_(sheetName);
  const found = rows.find(function(r) { return String(r[idKey]) === String(idVal); });
  if (!found) throw new Error(sheetName + ' record not found: ' + idVal);
  const merged = Object.assign({}, found, patch);
  const line = headers.map(function(h) { return merged[h] !== undefined && merged[h] !== null ? merged[h] : ''; });
  sh.getRange(found._rowIndex, 1, 1, headers.length).setValues([line]);
  return merged;
}

function deleteRowPhysical_(sheetName, idKey, idVal) {
  const sh = getSheetOrCreate_(sheetName);
  if (!sh) return;
  const rows = getRows_(sheetName);
  const found = rows.find(function(r) { return String(r[idKey]) === String(idVal); });
  if (found) sh.deleteRow(found._rowIndex);
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) throw new Error('System busy processing another transaction. Please retry.');
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function dhakaNow_() {
  const d = new Date();
  return {
    date: Utilities.formatDate(d, APP_TZ, 'yyyy-MM-dd'),
    time: Utilities.formatDate(d, APP_TZ, 'HH:mm:ss'),
    iso: d.toISOString()
  };
}

function uid_(prefix) {
  return prefix + '-' + Utilities.getUuid().slice(0, 8).toUpperCase();
}

function num_(v, fallback) {
  const n = Number(v);
  return isFinite(n) ? Math.round(n * 100) / 100 : (fallback || 0);
}

function clean_(v, maxLen) {
  return String(v === undefined || v === null ? '' : v)
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen || 250);
}

function isTrue_(v) {
  return v === true || String(v).toLowerCase() === 'true';
}

function parseJson_(str, fallback) {
  if (!str) return fallback;
  if (typeof str === 'object') return str;
  try { return JSON.parse(str); } catch (e) { return fallback; }
}

// ============================================================================
// SECURITY & AUTHENTICATION HELPERS
// ============================================================================
function genSalt_() {
  return Utilities.getUuid().replace(/-/g, '');
}

function hashSecret_(secret, salt) {
  let acc = salt + ':' + String(secret);
  for (let i = 0; i < HASH_ITERATIONS; i++) {
    const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, acc, Utilities.Charset.UTF_8);
    acc = bytes.map(function(b) { return ('0' + (b & 0xFF).toString(16)).slice(-2); }).join('');
  }
  return acc;
}

function hashToken_(token) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'SS_TOK:' + String(token), Utilities.Charset.UTF_8);
  return bytes.map(function(b) { return ('0' + (b & 0xFF).toString(16)).slice(-2); }).join('');
}

function safeEq_(a, b) {
  const sA = String(a || '');
  const sB = String(b || '');
  if (sA.length !== sB.length) return false;
  let diff = 0;
  for (let i = 0; i < sA.length; i++) diff |= sA.charCodeAt(i) ^ sB.charCodeAt(i);
  return diff === 0;
}

function rateLimit_(key, maxHits, sec) {
  const cache = CacheService.getScriptCache();
  const k = 'RL_' + key;
  const count = Number(cache.get(k) || 0);
  if (count >= maxHits) throw new Error('Too many requests. Please wait and try again.');
  cache.put(k, String(count + 1), sec || 60);
}

function normMobile_(m) {
  return String(m || '').replace(/[^\d+]/g, '').replace(/^\+?88/, '');
}

function genSixDigitCode_() {
  const n = Math.floor(100000 + Math.random() * 900000);
  return String(n);
}

function safeUser_(u) {
  return {
    id: u.id,
    fullName: u.fullName,
    username: u.username,
    email: u.email,
    mobile: u.mobile,
    role: u.role,
    status: u.status,
    bannedUntil: u.bannedUntil || '',
    isDeleted: isTrue_(u.isDeleted),
    permissions: parseJson_(u.permissionsJson, DEFAULT_USER_PERMS),
    lastLoginAt: u.lastLoginAt || '',
    createdAt: u.createdAt || ''
  };
}

function requireSession_(token) {
  if (!token) throw new Error('UNAUTHORIZED: Please sign in.');
  const tHash = hashToken_(token);
  const sessions = getRows_('Sessions');
  const s = sessions.find(function(x) { return safeEq_(x.tokenHash, tHash); });
  if (!s || new Date(s.expiresAt).getTime() < Date.now()) {
    throw new Error('UNAUTHORIZED: Session expired.');
  }
  const user = getRows_('Users').find(function(u) { return u.id === s.userId; });
  if (!user || isTrue_(user.isDeleted)) throw new Error('UNAUTHORIZED: Account removed.');
  if (user.status === 'BANNED' && user.bannedUntil && new Date(user.bannedUntil).getTime() <= Date.now()) {
    updateRow_('Users', 'id', user.id, { status: 'ACTIVE', bannedUntil: '', updatedAt: dhakaNow_().iso });
    user.status = 'ACTIVE';
    user.bannedUntil = '';
  }
  if (user.status !== 'ACTIVE') throw new Error('UNAUTHORIZED: Account is ' + user.status + '.');
  return safeUser_(user);
}

function requireAdmin_(session) {
  if (!session || session.role !== 'ADMIN') throw new Error('FORBIDDEN: Admin access required.');
}

function hasPerm_(session, perm) {
  return session.role === 'ADMIN' || Boolean(session.permissions && session.permissions[perm]);
}

function audit_(session, actionType, module, recordId, summary, result) {
  appendRow_('AuditLogs', {
    id: uid_('AUD'),
    userId: session ? session.id : 'SYSTEM',
    username: session ? session.username : 'system',
    actionType: actionType,
    module: module,
    recordId: recordId || '',
    summary: clean_(summary, 400),
    result: result || 'SUCCESS',
    timestamp: dhakaNow_().iso
  });
}

function notify_(type, severity, title, message, targetRole, ownerUserId) {
  appendRow_('Notifications', {
    id: uid_('NTF'),
    type: type,
    severity: severity || 'INFO',
    title: clean_(title, 120),
    message: clean_(message, 250),
    isRead: false,
    targetRole: targetRole || 'ALL',
    ownerUserId: ownerUserId || '',
    createdAt: dhakaNow_().iso
  });
}

function getPrimaryAdminId_() {
  const users = getRows_('Users').filter(function(u) { return !isTrue_(u.isDeleted); });
  const adm = users.find(function(u) { return u.role === 'ADMIN'; });
  return adm ? String(adm.id) : (users[0] ? String(users[0].id) : '');
}

function resolveScope_(authSession, requestedWorkspaceId) {
  const raw = String(requestedWorkspaceId || '').trim();
  // Strict security: non-ADMIN callers can NEVER switch or override workspace owner
  if (authSession.role !== 'ADMIN') {
    return Object.assign({}, authSession, {
      _actorId: authSession.id,
      _actorRole: authSession.role,
      _actorName: authSession.fullName,
      _actorUsername: authSession.username,
      _viewAll: false,
      _actingAsOther: false
    });
  }
  if (raw === 'ALL') {
    return Object.assign({}, authSession, {
      _actorId: authSession.id,
      _actorRole: 'ADMIN',
      _actorName: authSession.fullName,
      _actorUsername: authSession.username,
      _viewAll: true,
      _actingAsOther: false
    });
  }
  if (raw && raw !== String(authSession.id)) {
    const target = getRows_('Users').find(function(u) { return String(u.id) === raw && !isTrue_(u.isDeleted); });
    if (target) {
      return Object.assign({}, authSession, {
        id: String(target.id),
        fullName: String(target.fullName),
        username: String(target.username),
        _actorId: authSession.id,
        _actorRole: 'ADMIN',
        _actorName: authSession.fullName,
        _actorUsername: authSession.username,
        _viewAll: false,
        _actingAsOther: true
      });
    }
  }
  return Object.assign({}, authSession, {
    _actorId: authSession.id,
    _actorRole: 'ADMIN',
    _actorName: authSession.fullName,
    _actorUsername: authSession.username,
    _viewAll: false,
    _actingAsOther: false
  });
}

function recordOwnerId_(ownerUserId) {
  const s = String(ownerUserId || '').trim();
  if (s) return s;
  return getPrimaryAdminId_();
}

function inScope_(ownerUserId, session) {
  if (session._viewAll) return true;
  return recordOwnerId_(ownerUserId) === String(session.id);
}

function canMutate_(ownerUserId, session) {
  if (recordOwnerId_(ownerUserId) === String(session.id)) return true;
  return (session._actorRole || session.role) === 'ADMIN' && Boolean(session._viewAll);
}

function getSettingsMap_() {
  const rows = getRows_('Settings');
  const map = {};
  rows.forEach(function(r) {
    const k = String(r.key || '');
    if (k && k.indexOf('user::') !== 0) map[k] = r.value;
  });
  return map;
}

function getUserSettingsMap_(ownerUserId) {
  const rows = getRows_('Settings');
  const base = {};
  const prefix = 'user::' + String(ownerUserId) + '::';
  rows.forEach(function(r) {
    const k = String(r.key || '');
    if (k && k.indexOf('user::') !== 0) base[k] = r.value;
  });
  rows.forEach(function(r) {
    const k = String(r.key || '');
    if (k.indexOf(prefix) === 0) {
      base[k.slice(prefix.length)] = r.value;
    }
  });
  return base;
}

function apiAdminUsers_() {
  const users = getRows_('Users').filter(function(u) { return !isTrue_(u.isDeleted); });
  const products = getRows_('Products').filter(function(r) { return !isTrue_(r.isDeleted); });
  const sales = getRows_('Sales').filter(function(r) { return !isTrue_(r.isDeleted); });
  const purchases = getRows_('Purchases').filter(function(r) { return !isTrue_(r.isDeleted); });
  const expenses = getRows_('Expenses').filter(function(r) { return !isTrue_(r.isDeleted); });
  const customers = getRows_('Customers').filter(function(r) { return !isTrue_(r.isDeleted); });
  const suppliers = getRows_('Suppliers').filter(function(r) { return !isTrue_(r.isDeleted); });
  const cashboxes = getRows_('Cashbox').slice().reverse();
  const primaryAdm = users.find(function(u) { return u.role === 'ADMIN'; });
  const primaryAdmId = primaryAdm ? String(primaryAdm.id) : (users[0] ? String(users[0].id) : '');
  const matchOwner = function(r, uid) {
    const oid = String(r.ownerUserId || '').trim() || primaryAdmId;
    return oid === String(uid);
  };
  return {
    ok: true,
    users: users.map(function(u) {
      const uid = String(u.id);
      const uProds = products.filter(function(r) { return matchOwner(r, uid); });
      const uSales = sales.filter(function(r) { return matchOwner(r, uid); });
      const uPurs = purchases.filter(function(r) { return matchOwner(r, uid); });
      const uExps = expenses.filter(function(r) { return matchOwner(r, uid); });
      const uCusts = customers.filter(function(r) { return matchOwner(r, uid); });
      const uSups = suppliers.filter(function(r) { return matchOwner(r, uid); });
      const uBox = cashboxes.find(function(b) { return b.status === 'OPEN' && matchOwner(b, uid); }) ||
                   cashboxes.find(function(b) { return matchOwner(b, uid); }) || null;
      if (uBox) recalcCashboxObj_(uBox);
      return Object.assign({}, safeUser_(u), {
        stats: {
          productsCount: uProds.length,
          salesCount: uSales.length,
          salesTotal: num_(uSales.reduce(function(a, b) { return a + num_(b.grandTotal); }, 0)),
          purchasesCount: uPurs.length,
          purchasesTotal: num_(uPurs.reduce(function(a, b) { return a + num_(b.totalAmount); }, 0)),
          expensesCount: uExps.length,
          expensesTotal: num_(uExps.reduce(function(a, b) { return a + num_(b.amount); }, 0)),
          customersCount: uCusts.length,
          customerDueTotal: num_(uCusts.reduce(function(a, b) { return a + num_(b.totalDue); }, 0)),
          suppliersCount: uSups.length,
          supplierDueTotal: num_(uSups.reduce(function(a, b) { return a + num_(b.totalDue); }, 0)),
          cashboxBalance: uBox ? num_(uBox.expectedClosing) : 0
        }
      });
    })
  };
}

// ============================================================================
// AUTH ROUTES
// ============================================================================
function apiAuthStatus_() {
  const usersSheet = getSS_().getSheetByName('Users');
  const users = usersSheet ? getRows_('Users') : [];
  const settings = usersSheet ? getSettingsMap_() : {};
  const activeUsers = users.filter(function(u) { return !isTrue_(u.isDeleted); });
  return {
    ok: true,
    needsSetup: activeUsers.length === 0,
    wiped: !usersSheet || activeUsers.length === 0,
    sheetsCount: Object.keys(SCHEMAS).length,
    shopName: settings.shopNameBn || settings.shopName || 'Smart Shop Management Pro',
    settings: settings
  };
}

function apiSetupAdmin_(data) {
  return withLock_(function() {
    if (!getSS_().getSheetByName('Users')) initializeDatabase();
    if (getRows_('Users').length > 0) throw new Error('System already initialized. Please sign in.');
    const fullName = clean_(data.fullName, 100);
    const username = clean_(data.username, 50).toLowerCase().replace(/[^a-z0-9._-]/g, '');
    const email = clean_(data.email, 120).toLowerCase();
    const mobile = clean_(data.mobile, 30);
    const password = String(data.password || '');
    if (!fullName || !username || !email || password.length < 8) {
      throw new Error('Provide valid name, username, email and 8+ character password.');
    }
    const salt = genSalt_();
    const now = dhakaNow_().iso;
    const user = {
      id: uid_('USR'), fullName: fullName, username: username, email: email, mobile: mobile,
      role: 'ADMIN', status: 'ACTIVE', passwordHash: hashSecret_(password, salt), salt: salt,
      permissionsJson: JSON.stringify(ADMIN_PERMS), failedAttempts: 0, lockedUntil: '',
      recoveryCodeHash: '', recoveryCodeExpiresAt: '', lastLoginAt: now, createdAt: now, updatedAt: now
    };
    appendRow_('Users', user);
    if (data.shopName) {
      updateRow_('Settings', 'key', 'shopName', { value: clean_(data.shopName, 120), updatedAt: now });
      updateRow_('Settings', 'key', 'shopNameBn', { value: clean_(data.shopName, 120), updatedAt: now });
    }
    const token = Utilities.getUuid() + Utilities.getUuid();
    appendRow_('Sessions', {
      tokenHash: hashToken_(token),
      userId: user.id,
      createdAt: now,
      expiresAt: new Date(Date.now() + SESSION_TTL_HOURS * 3600000).toISOString()
    });
    const su = safeUser_(user);
    audit_(su, 'REGISTER', 'AUTH', user.id, 'Initial admin claimed', 'SUCCESS');
    return { ok: true, token: token, user: su };
  });
}

function apiRegister_(data) {
  return withLock_(function() {
    rateLimit_('reg', 20, 300);
    const fullName = clean_(data.fullName, 100);
    const username = clean_(data.username, 50).toLowerCase().replace(/[^a-z0-9._-]/g, '');
    const email = clean_(data.email, 120).toLowerCase();
    const mobileRaw = clean_(data.mobile, 30);
    const mobileDigits = mobileRaw.replace(/\D/g, '').replace(/^88(?=01)/, '');
    const mobile = mobileDigits;
    const mobileNorm = normMobile_(mobileDigits);
    const password = String(data.password || '');
    if (!fullName || username.length < 3 || !email || !/^\d{11}$/.test(mobileDigits) || password.length < 8) {
      throw new Error('Provide valid name, username, email, 11-digit mobile number and an 8+ character password.');
    }
    const users = getRows_('Users').filter(function(u) { return !isTrue_(u.isDeleted); });
    if (users.some(function(u) { return String(u.email).toLowerCase() === email; })) {
      throw new Error('This email is already registered.');
    }
    if (users.some(function(u) { return String(u.username).toLowerCase() === username; })) {
      throw new Error('This username is already taken.');
    }
    if (users.some(function(u) { return String(u.fullName).trim().toLowerCase() === fullName.toLowerCase(); })) {
      throw new Error('This full name is already registered.');
    }
    if (users.some(function(u) { return mobileNorm && normMobile_(u.mobile) === mobileNorm; })) {
      throw new Error('This mobile number is already registered.');
    }
    const settings = getSettingsMap_();
    const auto = isTrue_(settings.autoApproveUsers);
    const salt = genSalt_();
    const now = dhakaNow_().iso;
    const user = {
      id: uid_('USR'), fullName: fullName, username: username, email: email,
      mobile: mobile, role: 'USER', status: auto ? 'ACTIVE' : 'PENDING',
      passwordHash: hashSecret_(password, salt), salt: salt,
      permissionsJson: JSON.stringify(DEFAULT_USER_PERMS), failedAttempts: 0, lockedUntil: '',
      bannedUntil: '', isDeleted: false, deletedAt: '',
      recoveryCodeHash: '', recoveryCodeExpiresAt: '', lastLoginAt: '', createdAt: now, updatedAt: now
    };
    appendRow_('Users', user);
    notify_('USER', 'INFO', 'New Registration: ' + fullName, username + ' (' + user.status + ')', 'ADMIN', '');
    audit_(safeUser_(user), 'REGISTER', 'AUTH', user.id, 'Registered as ' + user.status, 'SUCCESS');
    return { ok: true, message: auto ? 'Account created! You can sign in now.' : 'Registered! Waiting for Admin approval.' };
  });
}

function apiLogin_(data) {
  return withLock_(function() {
    const id = clean_(data.identifier, 120).toLowerCase();
    const idMob = normMobile_(id);
    rateLimit_('login_' + id, 20, 300);
    const password = String(data.password || '');
    const user = getRows_('Users').find(function(u) {
      if (isTrue_(u.isDeleted)) return false;
      return String(u.email).toLowerCase() === id ||
        String(u.username).toLowerCase() === id ||
        (idMob && normMobile_(u.mobile) === idMob);
    });
    if (!user) throw new Error('Invalid email/username/mobile or password.');
    if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
      throw new Error('Account temporarily locked. Try again later.');
    }
    if (!safeEq_(hashSecret_(password, user.salt), user.passwordHash)) {
      const fails = Number(user.failedAttempts || 0) + 1;
      updateRow_('Users', 'id', user.id, {
        failedAttempts: fails,
        lockedUntil: fails >= 5 ? new Date(Date.now() + 15 * 60000).toISOString() : ''
      });
      audit_(safeUser_(user), 'LOGIN', 'AUTH', user.id, 'Failed attempt ' + fails, 'FAILED');
      throw new Error('Invalid email/username/mobile or password.');
    }
    if (user.status === 'BANNED' && user.bannedUntil && new Date(user.bannedUntil).getTime() <= Date.now()) {
      user.status = 'ACTIVE';
      user.bannedUntil = '';
    }
    if (user.status !== 'ACTIVE') {
      throw new Error('Account is ' + user.status + (user.bannedUntil ? ' until ' + user.bannedUntil : '') + '. Contact Admin.');
    }
    const now = dhakaNow_().iso;
    updateRow_('Users', 'id', user.id, { failedAttempts: 0, lockedUntil: '', bannedUntil: '', status: 'ACTIVE', lastLoginAt: now });
    const token = Utilities.getUuid() + Utilities.getUuid();
    appendRow_('Sessions', {
      tokenHash: hashToken_(token),
      userId: user.id,
      createdAt: now,
      expiresAt: new Date(Date.now() + SESSION_TTL_HOURS * 3600000).toISOString()
    });
    const su = safeUser_(user);
    audit_(su, 'LOGIN', 'AUTH', user.id, 'Signed in', 'SUCCESS');
    return { ok: true, token: token, user: su };
  });
}

function apiLogout_(token) {
  return withLock_(function() {
    deleteRowPhysical_('Sessions', 'tokenHash', hashToken_(token));
    return { ok: true };
  });
}

function apiChangePassword_(data, session) {
  return withLock_(function() {
    const user = getRows_('Users').find(function(u) { return u.id === session.id; });
    if (!safeEq_(hashSecret_(String(data.currentPassword || ''), user.salt), user.passwordHash)) {
      throw new Error('Current password is incorrect.');
    }
    const np = String(data.newPassword || '');
    if (np.length < 8) throw new Error('New password must be 8+ characters.');
    const salt = genSalt_();
    updateRow_('Users', 'id', user.id, { passwordHash: hashSecret_(np, salt), salt: salt, updatedAt: dhakaNow_().iso });
    audit_(session, 'UPDATE', 'AUTH', user.id, 'Changed password', 'SUCCESS');
    return { ok: true };
  });
}

function apiRequestReset_(data) {
  return withLock_(function() {
    const id = clean_(data.identifier, 120).toLowerCase();
    const idMob = normMobile_(id);
    rateLimit_('reqreset_' + id, 10, 300);
    const user = getRows_('Users').find(function(u) {
      if (isTrue_(u.isDeleted)) return false;
      return String(u.email).toLowerCase() === id ||
        String(u.username).toLowerCase() === id ||
        (idMob && normMobile_(u.mobile) === idMob);
    });
    if (user) {
      const now = dhakaNow_().iso;
      appendRow_('PasswordResetRequests', {
        id: uid_('RST'), userId: user.id, username: user.username,
        fullName: user.fullName, email: user.email, mobile: user.mobile || '',
        status: 'PENDING', requestedAt: now, resolvedAt: '', resolvedBy: '', expiresAt: ''
      });
      notify_('PASSWORD_RESET', 'WARNING', 'Password Reset Request: ' + user.fullName, '@' + user.username + ' requested a 6-digit reset code.', 'ADMIN', '');
      audit_(safeUser_(user), 'UPDATE', 'AUTH', user.id, 'Requested password reset', 'SUCCESS');
    }
    return { ok: true, message: 'If an account matches, your request has been sent to Admin for a 6-digit code.' };
  });
}

function apiIssueRecovery_(data, session) {
  return withLock_(function() {
    const code = genSixDigitCode_();
    const now = dhakaNow_().iso;
    const expiresAt = new Date(Date.now() + 3600000).toISOString();
    updateRow_('Users', 'id', data.userId, {
      recoveryCodeHash: hashToken_(code),
      recoveryCodeExpiresAt: expiresAt
    });
    getRows_('PasswordResetRequests').forEach(function(r) {
      if (r.userId === data.userId && r.status === 'PENDING') {
        updateRow_('PasswordResetRequests', 'id', r.id, {
          status: 'APPROVED', resolvedAt: now, resolvedBy: session.fullName, expiresAt: expiresAt
        });
      }
    });
    audit_(session, 'PERMISSION', 'AUTH', data.userId, 'Issued 6-digit reset code', 'SUCCESS');
    return { ok: true, recoveryCode: code };
  });
}

function apiApproveReset_(data, session) {
  return withLock_(function() {
    const r = getRows_('PasswordResetRequests').find(function(x) { return x.id === data.id; });
    if (!r) throw new Error('Reset request not found.');
    const code = genSixDigitCode_();
    const now = dhakaNow_().iso;
    const expiresAt = new Date(Date.now() + 3600000).toISOString();
    updateRow_('Users', 'id', r.userId, {
      recoveryCodeHash: hashToken_(code),
      recoveryCodeExpiresAt: expiresAt
    });
    updateRow_('PasswordResetRequests', 'id', r.id, {
      status: 'APPROVED', resolvedAt: now, resolvedBy: session.fullName, expiresAt: expiresAt
    });
    audit_(session, 'PERMISSION', 'AUTH', r.userId, 'Approved reset request ' + r.id, 'SUCCESS');
    return { ok: true, recoveryCode: code, username: r.username, expiresAt: expiresAt };
  });
}

function apiRejectReset_(data, session) {
  return withLock_(function() {
    updateRow_('PasswordResetRequests', 'id', data.id, {
      status: 'REJECTED', resolvedAt: dhakaNow_().iso, resolvedBy: session.fullName
    });
    return { ok: true };
  });
}

function apiRecover_(data) {
  return withLock_(function() {
    const id = clean_(data.identifier, 120).toLowerCase();
    const idMob = normMobile_(id);
    const code = clean_(data.recoveryCode, 10).replace(/\s/g, '');
    const np = String(data.newPassword || '');
    if (np.length < 8) throw new Error('New password must be 8+ characters.');
    const user = getRows_('Users').find(function(u) {
      if (isTrue_(u.isDeleted)) return false;
      return String(u.email).toLowerCase() === id ||
        String(u.username).toLowerCase() === id ||
        (idMob && normMobile_(u.mobile) === idMob);
    });
    if (!user || !user.recoveryCodeHash || new Date(user.recoveryCodeExpiresAt).getTime() < Date.now()) {
      throw new Error('Invalid or expired 6-digit code.');
    }
    if (!safeEq_(hashToken_(code), user.recoveryCodeHash)) throw new Error('Invalid 6-digit code.');
    const salt = genSalt_();
    const now = dhakaNow_().iso;
    updateRow_('Users', 'id', user.id, {
      passwordHash: hashSecret_(np, salt), salt: salt, recoveryCodeHash: '',
      recoveryCodeExpiresAt: '', failedAttempts: 0, lockedUntil: '', updatedAt: now
    });
    getRows_('PasswordResetRequests').forEach(function(r) {
      if (r.userId === user.id && (r.status === 'PENDING' || r.status === 'APPROVED')) {
        updateRow_('PasswordResetRequests', 'id', r.id, { status: 'COMPLETED', resolvedAt: now });
      }
    });
    getRows_('Sessions').forEach(function(s) {
      if (s.userId === user.id) deleteRowPhysical_('Sessions', 'tokenHash', s.tokenHash);
    });
    audit_(safeUser_(user), 'UPDATE', 'AUTH', user.id, 'Password reset via 6-digit code', 'SUCCESS');
    return { ok: true, message: 'Password updated! You may now sign in.' };
  });
}

// ============================================================================
// BOOTSTRAP (SINGLE FAST LOAD FOR ENTIRE FRONTEND)
// ============================================================================
function apiBootstrap_(session) {
  const isAdminActor = (session._actorRole || session.role) === 'ADMIN';
  const own = function(r) { return inScope_(r.ownerUserId, session); };

  const products = getRows_('Products').filter(function(r) { return !isTrue_(r.isDeleted) && own(r); }).map(function(p) {
    return Object.assign({}, p, {
      purchasePrice: num_(p.purchasePrice), sellingPrice: num_(p.sellingPrice),
      stockQty: num_(p.stockQty), minStockLevel: num_(p.minStockLevel)
    });
  });

  const sales = getRows_('Sales').filter(function(r) { return !isTrue_(r.isDeleted) && own(r); }).reverse().map(function(s) {
    return Object.assign({}, s, {
      subtotal: num_(s.subtotal), discount: num_(s.discount), grandTotal: num_(s.grandTotal),
      paidAmount: num_(s.paidAmount), dueAmount: num_(s.dueAmount),
      cogsTotal: num_(s.cogsTotal), grossProfit: num_(s.grossProfit),
      items: parseJson_(s.itemsJson, [])
    });
  });

  const purchases = getRows_('Purchases').filter(function(r) { return !isTrue_(r.isDeleted) && own(r); }).reverse().map(function(p) {
    return Object.assign({}, p, {
      totalAmount: num_(p.totalAmount), paidAmount: num_(p.paidAmount), dueAmount: num_(p.dueAmount),
      items: parseJson_(p.itemsJson, [])
    });
  });

  const expenses = getRows_('Expenses').filter(function(r) { return !isTrue_(r.isDeleted) && own(r); }).reverse().map(function(e) {
    return Object.assign({}, e, { amount: num_(e.amount) });
  });

  const customers = getRows_('Customers').filter(function(r) { return !isTrue_(r.isDeleted) && own(r); }).reverse().map(function(c) {
    return Object.assign({}, c, { totalSales: num_(c.totalSales), totalPaid: num_(c.totalPaid), totalDue: num_(c.totalDue) });
  });

  const suppliers = getRows_('Suppliers').filter(function(r) { return !isTrue_(r.isDeleted) && own(r); }).reverse().map(function(s) {
    return Object.assign({}, s, { totalPurchases: num_(s.totalPurchases), totalPaid: num_(s.totalPaid), totalDue: num_(s.totalDue) });
  });

  const duePayments = getRows_('DuePayments').filter(own).reverse().map(function(p) {
    return Object.assign({}, p, { amount: num_(p.amount), previousDue: num_(p.previousDue), remainingDue: num_(p.remainingDue) });
  });

  const supplierPayments = getRows_('SupplierPayments').filter(own).reverse().map(function(p) {
    return Object.assign({}, p, { amount: num_(p.amount), previousDue: num_(p.previousDue), remainingDue: num_(p.remainingDue) });
  });

  const categories = getRows_('Categories').filter(function(c) {
    const oid = String(c.ownerUserId || '').trim();
    return !oid || oid === 'SYSTEM' || own(c);
  });

  const cashboxes = getRows_('Cashbox').filter(own).reverse();
  const activeBox = cashboxes.find(function(b) { return b.status === 'OPEN'; }) || cashboxes[0] || null;
  if (activeBox) recalcCashboxObj_(activeBox);

  const notifications = getRows_('Notifications').reverse().filter(function(n) {
    if (n.targetRole === 'ADMIN' && !isAdminActor) return false;
    if (session._viewAll) return true;
    const oid = String(n.ownerUserId || '').trim();
    return !oid || oid === String(session.id) || (isAdminActor && !session._actingAsOther && n.targetRole === 'ADMIN');
  }).slice(0, 60);

  return {
    ok: true,
    user: safeUser_(session._actingAsOther ? Object.assign({}, session, { id: session._actorId, fullName: session._actorName, username: session._actorUsername, role: session._actorRole }) : session),
    workspaceUserId: session._viewAll ? 'ALL' : String(session.id),
    workspaceOwnerName: session._viewAll ? 'All Users' : String(session.fullName),
    workspaceViewAll: Boolean(session._viewAll),
    settings: getUserSettingsMap_(session.id),
    categories: categories,
    products: products,
    sales: sales,
    purchases: purchases,
    expenses: expenses,
    customers: customers,
    suppliers: suppliers,
    duePayments: duePayments,
    supplierPayments: supplierPayments,
    stockLedger: getRows_('StockLedger').filter(own).reverse().slice(0, 250),
    cashbox: activeBox,
    cashboxHistory: cashboxes.slice(0, 40),
    cashTransactions: getRows_('CashTransactions').filter(own).reverse().slice(0, 250),
    notifications: notifications,
    lastSyncedAt: dhakaNow_().iso
  };
}

// ============================================================================
// PRODUCTS, CATEGORIES & INVENTORY LEDGER
// ============================================================================
function genEan13_() {
  const seq = String(Date.now()).slice(-9);
  const body = '200' + seq;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(body[i]) * (i % 2 === 0 ? 1 : 3);
  const check = (10 - (sum % 10)) % 10;
  return body + String(check);
}

function apiCreateCategory_(data, session) {
  if (!hasPerm_(session, 'canManageInventory')) throw new Error('Inventory permission required.');
  return withLock_(function() {
    const name = clean_(data.name, 60);
    if (!name) throw new Error('Category name required.');
    const cat = { id: uid_('CAT'), name: name, nameBn: clean_(data.nameBn, 60) || name, ownerUserId: session.id, createdAt: dhakaNow_().iso };
    appendRow_('Categories', cat);
    return { ok: true, category: cat };
  });
}

function apiSaveProduct_(data, session) {
  if (!hasPerm_(session, 'canManageInventory')) throw new Error('Inventory permission required.');
  return withLock_(function() {
    const name = clean_(data.name, 140);
    if (!name) throw new Error('Product name required.');
    const now = dhakaNow_();
    const buy = Math.max(0, num_(data.purchasePrice));
    const sell = Math.max(0, num_(data.sellingPrice));
    const minLvl = Math.max(0, num_(data.minStockLevel, 5));
    const allCats = getRows_('Categories');
    const cat = allCats.find(function(c) { return c.id === data.categoryId; }) || allCats[0] || { id: 'CAT-OTHER', name: 'Other' };
    const isTempId = Boolean(data.id && String(data.id).indexOf('OFF-') === 0);

    if (data.id && !isTempId) {
      const existingAll = getRows_('Products').filter(function(p) { return !isTrue_(p.isDeleted) && p.id !== data.id && inScope_(p.ownerUserId, session); });
      const current = getRows_('Products').find(function(p) { return p.id === data.id && inScope_(p.ownerUserId, session); });
      if (current) {
        let nextSku = clean_(data.sku, 60).toUpperCase() || current.sku;
        let nextBarcode = clean_(data.barcode, 64) || current.barcode;
        if (existingAll.some(function(p) { return String(p.sku) === nextSku; })) {
          if (data.autoResolveConflict) nextSku = nextSku + '-' + String(Date.now()).slice(-3);
          else throw new Error('SKU already exists.');
        }
        if (existingAll.some(function(p) { return String(p.barcode) === nextBarcode; })) {
          if (data.autoResolveConflict) nextBarcode = genEan13_();
          else throw new Error('Barcode already assigned.');
        }
        const nextStock = data.stockQty !== undefined && data.stockQty !== '' ? Math.max(0, num_(data.stockQty, current.stockQty)) : num_(current.stockQty);
        const stockDiff = num_(nextStock - num_(current.stockQty));
        const updated = updateRow_('Products', 'id', data.id, {
          name: name, categoryId: cat.id, categoryName: cat.name,
          sku: nextSku, barcode: nextBarcode,
          barcodeFormat: /^\d{13}$/.test(nextBarcode) ? 'EAN13' : 'CODE128',
          unit: clean_(data.unit, 20) || 'pcs',
          purchasePrice: buy, sellingPrice: sell,
          stockQty: nextStock, minStockLevel: minLvl, updatedAt: now.iso
        });
        if (stockDiff !== 0) {
          appendRow_('StockLedger', {
            id: uid_('STK'), productId: data.id, productName: name, sku: nextSku,
            type: stockDiff > 0 ? 'ADJUST_IN' : 'ADJUST_OUT', qtyChange: stockDiff, balanceAfter: nextStock,
            unitCost: buy, referenceId: data.id, referenceType: 'EDIT', note: 'Updated via product edit',
            ownerUserId: recordOwnerId_(current.ownerUserId), ownerName: session.fullName, date: now.date, time: now.time, createdAt: now.iso
          });
        }
        audit_(session, 'UPDATE', 'PRODUCTS', data.id, name, 'SUCCESS');
        return { ok: true, product: updated };
      }
      if (!data.autoResolveConflict) throw new Error('Product not found.');
    }

    const existing = getRows_('Products').filter(function(p) { return !isTrue_(p.isDeleted) && inScope_(p.ownerUserId, session); });
    let sku = clean_(data.sku, 60).toUpperCase() || ('SKU-' + String(Date.now()).slice(-6));
    let barcode = clean_(data.barcode, 64) || genEan13_();
    if (existing.some(function(p) { return String(p.sku) === sku; })) {
      if (data.autoResolveConflict) sku = sku + '-' + String(Date.now()).slice(-3) + Math.floor(Math.random() * 9);
      else throw new Error('SKU already exists.');
    }
    if (existing.some(function(p) { return String(p.barcode) === barcode; })) {
      if (data.autoResolveConflict) barcode = genEan13_();
      else throw new Error('Barcode already assigned.');
    }

    const openStock = Math.max(0, num_(data.stockQty, 0));
    const p = {
      id: uid_('PRD'), name: name, categoryId: cat.id, categoryName: cat.name,
      sku: sku, barcode: barcode, barcodeFormat: /^\d{13}$/.test(barcode) ? 'EAN13' : 'CODE128',
      unit: clean_(data.unit, 20) || 'pcs', purchasePrice: buy, sellingPrice: sell,
      stockQty: openStock, minStockLevel: minLvl, isDeleted: false,
      ownerUserId: session.id, createdAt: now.iso, updatedAt: now.iso
    };
    appendRow_('Products', p);
    if (openStock > 0) {
      appendRow_('StockLedger', {
        id: uid_('STK'), productId: p.id, productName: p.name, sku: p.sku,
        type: 'OPENING', qtyChange: openStock, balanceAfter: openStock, unitCost: buy,
        referenceId: p.id, referenceType: 'OPENING', note: 'Opening stock',
        ownerUserId: session.id, ownerName: session.fullName, date: now.date, time: now.time, createdAt: now.iso
      });
    }
    audit_(session, 'CREATE', 'PRODUCTS', p.id, p.name + ' (' + p.sku + ')', 'SUCCESS');
    return { ok: true, product: p };
  });
}

function apiAdjustStock_(data, session) {
  if (!hasPerm_(session, 'canManageInventory')) throw new Error('Inventory permission required.');
  return withLock_(function() {
    const p = getRows_('Products').find(function(x) { return x.id === data.productId && !isTrue_(x.isDeleted) && inScope_(x.ownerUserId, session); });
    if (!p) throw new Error('Product not found.');
    const delta = num_(data.qtyChange, 0);
    if (delta === 0) throw new Error('Quantity adjustment cannot be zero.');
    const nextQty = num_(num_(p.stockQty) + delta);
    if (nextQty < 0) throw new Error('Negative stock is not permitted. Current: ' + p.stockQty);
    const now = dhakaNow_();
    updateRow_('Products', 'id', p.id, { stockQty: nextQty, updatedAt: now.iso });
    appendRow_('StockLedger', {
      id: uid_('STK'), productId: p.id, productName: p.name, sku: p.sku,
      type: delta > 0 ? 'ADJUST_IN' : 'ADJUST_OUT', qtyChange: delta, balanceAfter: nextQty,
      unitCost: num_(p.purchasePrice), referenceId: p.id, referenceType: 'ADJUST',
      note: clean_(data.note, 200) || 'Manual adjustment',
      ownerUserId: session.id, ownerName: session.fullName, date: now.date, time: now.time, createdAt: now.iso
    });
    audit_(session, 'STOCK_ADJUST', 'INVENTORY', p.id, p.name + ': ' + delta + ' -> ' + nextQty, 'SUCCESS');
    return { ok: true, stockQty: nextQty };
  });
}

// ============================================================================
// POS & SALES (ATOMIC STOCK, COGS, CUSTOMER DUE & PHYSICAL CASHBOX)
// ============================================================================
function nextInv_(prefix) {
  const d = dhakaNow_().date.replace(/-/g, '');
  const props = PropertiesService.getScriptProperties();
  const key = 'SEQ_' + prefix;
  const next = Number(props.getProperty(key) || 1000) + 1;
  props.setProperty(key, String(next));
  return prefix + '-' + d + '-' + next;
}

function isTxSynced_(clientTxId) {
  if (!clientTxId) return false;
  return getRows_('SyncQueue').some(function(r) { return String(r.clientTxId) === String(clientTxId); });
}

function getSyncedRecordId_(clientTxId) {
  if (!clientTxId) return '';
  const row = getRows_('SyncQueue').find(function(r) { return String(r.clientTxId) === String(clientTxId); });
  return row ? String(row.recordId || '') : '';
}

function markTxSynced_(clientTxId, userId, module, recordId) {
  if (!clientTxId) return;
  appendRow_('SyncQueue', { clientTxId: clientTxId, userId: userId, module: module, recordId: recordId, processedAt: dhakaNow_().iso });
}

function apiCreateSale_(data, session) {
  if (!hasPerm_(session, 'canCreateSales')) throw new Error('Sales permission required.');
  return withLock_(function() {
    const clientTxId = clean_(data.clientTxId, 100);
    if (clientTxId && isTxSynced_(clientTxId)) return { ok: true, duplicate: true };

    const items = data.items || [];
    if (!items.length) throw new Error('Cart is empty.');
    const method = clean_(data.paymentMethod, 30) || 'CASH';
    let custName = clean_(data.customerName, 120);
    let custMobile = clean_(data.customerMobile, 30);
    let custId = clean_(data.customerId, 80);

    const initPayRaw = clean_(data.initialPayMethod, 20);
    const mobileTxIdVal = clean_(data.mobileTxId, 80);
    const mobileNumVal = clean_(data.mobileNumber, 30);
    const mobileProvVal = clean_(data.mobileProvider, 30) || 'bKash';

    if (method === 'CREDIT' && !custId && !custName) throw new Error('Customer name is required for credit sales.');
    if (method === 'MOBILE_BANKING' && !mobileTxIdVal) {
      throw new Error('Transaction ID is required for Mobile Banking.');
    }

    const products = getRows_('Products').filter(function(x) { return !isTrue_(x.isDeleted) && inScope_(x.ownerUserId, session); });
    let subtotal = 0, cogs = 0;
    const verified = items.map(function(it) {
      const p = products.find(function(x) {
        return x.id === it.productId ||
          (it.sku && String(x.sku || '').toUpperCase() === String(it.sku).toUpperCase()) ||
          (it.productName && String(x.name || '').toLowerCase() === String(it.productName).toLowerCase());
      });
      if (!p) throw new Error('Product not found: ' + (it.productName || it.productId));
      const qty = num_(it.qty);
      if (qty <= 0 || num_(p.stockQty) < qty) throw new Error('Insufficient stock for ' + p.name + ' (Available: ' + p.stockQty + ')');
      const price = it.unitPrice !== undefined ? Math.max(0, num_(it.unitPrice)) : num_(p.sellingPrice);
      const itemDisc = Math.max(0, num_(it.discount));
      const lineGross = num_(qty * price);
      if (itemDisc > lineGross) throw new Error('Item discount exceeds line total for ' + p.name);
      const lineTotal = num_(lineGross - itemDisc);
      const cost = num_(p.purchasePrice);
      subtotal += lineTotal;
      cogs += qty * cost;
      return { p: p, qty: qty, price: price, cost: cost, discount: itemDisc, lineTotal: lineTotal };
    });

    const discount = Math.max(0, num_(data.discount));
    if (discount > subtotal) throw new Error('Discount cannot exceed subtotal.');
    const grandTotal = num_(Math.max(0, subtotal - discount));
    const paid = method === 'CREDIT' ? Math.min(grandTotal, Math.max(0, num_(data.paidAmount))) : grandTotal;
    const due = num_(Math.max(0, grandTotal - paid));
    const creditMfsDeposit = method === 'CREDIT' && paid > 0 && initPayRaw === 'MOBILE_BANKING';
    if (creditMfsDeposit && !mobileTxIdVal) {
      throw new Error('Transaction ID is required for credit down payment via Mobile Banking.');
    }
    const effectiveInitPay = method === 'CREDIT' && paid > 0 ? (creditMfsDeposit ? 'MOBILE_BANKING' : 'CASH') : '';
    const usesMfs = method === 'MOBILE_BANKING' || creditMfsDeposit;

    const now = dhakaNow_();
    // Auto-create / link customer strictly within current owner scope
    if (custId) {
      const foundC = getRows_('Customers').find(function(c) { return c.id === custId && !isTrue_(c.isDeleted) && inScope_(c.ownerUserId, session); });
      if (foundC) { custName = foundC.name; custMobile = foundC.mobile; }
      else { custId = ''; }
    } else if (custName) {
      const match = getRows_('Customers').find(function(c) {
        return !isTrue_(c.isDeleted) && inScope_(c.ownerUserId, session) && ((custMobile && String(c.mobile) === custMobile) || String(c.name).toLowerCase() === custName.toLowerCase());
      });
      if (match) {
        custId = match.id;
      } else if (method === 'CREDIT' || custMobile) {
        custId = uid_('CUS');
        appendRow_('Customers', {
          id: custId, customerCode: 'C-' + String(Date.now()).slice(-4),
          name: custName, mobile: custMobile, address: '', notes: 'Auto-created from POS',
          totalSales: 0, totalPaid: 0, totalDue: 0, isDeleted: false,
          ownerUserId: session.id, createdAt: now.iso, updatedAt: now.iso
        });
      }
    }

    const saleId = uid_('SAL');
    const prefix = getUserSettingsMap_(session.id).invoicePrefix || 'INV';
    const invoiceNo = nextInv_(prefix);
    const saleItems = [];

    verified.forEach(function(v) {
      const nextStock = num_(num_(v.p.stockQty) - v.qty);
      updateRow_('Products', 'id', v.p.id, { stockQty: nextStock, updatedAt: now.iso });
      appendRow_('StockLedger', {
        id: uid_('STK'), productId: v.p.id, productName: v.p.name, sku: v.p.sku,
        type: 'SALE', qtyChange: -v.qty, balanceAfter: nextStock, unitCost: v.cost,
        referenceId: saleId, referenceType: 'SALE', note: invoiceNo,
        ownerUserId: session.id, ownerName: session.fullName, date: now.date, time: now.time, createdAt: now.iso
      });
      const itemObj = { id: uid_('SI'), saleId: saleId, productId: v.p.id, productName: v.p.name, sku: v.p.sku, qty: v.qty, unitPrice: v.price, unitCost: v.cost, discount: v.discount, lineTotal: v.lineTotal };
      saleItems.push(itemObj);
      appendRow_('SaleItems', itemObj);
      if (nextStock <= 0) notify_('OUT_OF_STOCK', 'ERROR', 'Out of Stock: ' + v.p.name, 'Stock reached 0 after ' + invoiceNo, 'ALL', session.id);
      else if (nextStock <= num_(v.p.minStockLevel)) notify_('LOW_STOCK', 'WARNING', 'Low Stock: ' + v.p.name, nextStock + ' remaining', 'ALL', session.id);
    });

    const saleDate = /^\d{4}-\d{2}-\d{2}$/.test(String(data.date || '')) ? String(data.date) : now.date;
    const rawTime = String(data.time || '').trim();
    const saleTime = /^\d{2}:\d{2}(:\d{2})?$/.test(rawTime) ? (rawTime.length === 5 ? rawTime + ':00' : rawTime) : now.time;

    const sale = {
      id: saleId, invoiceNo: invoiceNo, clientTxId: clientTxId, customerId: custId,
      customerName: custName, customerMobile: custMobile,
      subtotal: num_(subtotal), discount: discount, grandTotal: grandTotal, paidAmount: paid, dueAmount: due,
      cogsTotal: num_(cogs), grossProfit: num_(grandTotal - cogs), paymentMethod: method,
      initialPayMethod: effectiveInitPay,
      mobileProvider: usesMfs ? mobileProvVal : '',
      mobileTxId: usesMfs ? mobileTxIdVal : '',
      mobileNumber: usesMfs ? mobileNumVal : '',
      notes: clean_(data.notes, 250), itemsJson: JSON.stringify(saleItems),
      isDeleted: false, ownerUserId: session.id, ownerName: session.fullName,
      date: saleDate, time: saleTime, createdAt: now.iso, updatedAt: now.iso
    };
    appendRow_('Sales', sale);
    appendRow_('Invoices', { invoiceNo: invoiceNo, type: 'SALE', referenceId: saleId, amount: grandTotal, date: saleDate, ownerUserId: session.id, createdAt: now.iso });
    if (custId) recalcCustomer_(custId);

    // Physical CASH only enters Cashbox
    if ((method === 'CASH' || method === 'CREDIT') && paid > 0 && !creditMfsDeposit) {
      appendCashTx_('CASH_SALE', 'IN', paid, saleId, 'SALE', 'Sale ' + invoiceNo, session);
    }
    markTxSynced_(clientTxId, session.id, 'SALES', saleId);
    audit_(session, 'CREATE', 'SALES', saleId, invoiceNo + ' BDT ' + grandTotal + ' (' + method + ')', 'SUCCESS');
    sale.items = saleItems;
    return { ok: true, sale: sale };
  });
}

function apiVoidSale_(saleId, session) {
  return withLock_(function() {
    const sale = getRows_('Sales').find(function(s) { return s.id === saleId && !isTrue_(s.isDeleted); });
    if (!sale) throw new Error('Sale not found.');
    if (!canMutate_(sale.ownerUserId, session)) throw new Error('Forbidden.');
    const saleOwner = { id: recordOwnerId_(sale.ownerUserId), fullName: String(sale.ownerName || session.fullName) };
    const now = dhakaNow_();
    updateRow_('Sales', 'id', sale.id, { isDeleted: true, updatedAt: now.iso });
    const items = parseJson_(sale.itemsJson, []);
    items.forEach(function(it) {
      const p = getRows_('Products').find(function(x) { return x.id === it.productId; });
      if (p) {
        const nextQty = num_(num_(p.stockQty) + num_(it.qty));
        updateRow_('Products', 'id', p.id, { stockQty: nextQty, updatedAt: now.iso });
        appendRow_('StockLedger', {
          id: uid_('STK'), productId: p.id, productName: p.name, sku: p.sku,
          type: 'REVERSAL', qtyChange: num_(it.qty), balanceAfter: nextQty, unitCost: num_(it.unitCost),
          referenceId: sale.id, referenceType: 'SALE_VOID', note: 'Void ' + sale.invoiceNo,
          ownerUserId: saleOwner.id, ownerName: saleOwner.fullName, date: now.date, time: now.time, createdAt: now.iso
        });
      }
    });
    const enteredCash = getRows_('CashTransactions')
      .filter(function(t) { return t.referenceId === sale.id && t.referenceType === 'SALE' && t.type === 'CASH_SALE' && t.direction === 'IN'; })
      .reduce(function(sum, t) { return sum + num_(t.amount); }, 0);
    const cashToReverse = enteredCash > 0 ? num_(enteredCash) : (sale.paymentMethod === 'CASH' ? num_(sale.paidAmount) : 0);
    if (cashToReverse > 0) {
      appendCashTx_('REVERSAL', 'OUT', cashToReverse, sale.id, 'SALE_VOID', 'Void ' + sale.invoiceNo, saleOwner);
    }
    if (sale.customerId) recalcCustomer_(sale.customerId);
    appendRow_('RecycleBin', {
      id: uid_('BIN'), originalModule: 'Sales', originalRecordId: sale.id,
      label: sale.invoiceNo + ' — ৳' + sale.grandTotal, dataJson: JSON.stringify(sale),
      deletedByUserId: session._actorId || session.id, deletedByName: session._actorName || session.fullName, deletedAt: now.iso
    });
    audit_(session, 'DELETE', 'SALES', sale.id, 'Voided ' + sale.invoiceNo, 'SUCCESS');
    return { ok: true };
  });
}

// ============================================================================
// PURCHASES & SUPPLIERS
// ============================================================================
function apiCreateSupplier_(data, session) {
  if (!hasPerm_(session, 'canCreatePurchases')) throw new Error('Purchase permission required.');
  return withLock_(function() {
    const name = clean_(data.name, 120);
    if (!name) throw new Error('Supplier name required.');
    const now = dhakaNow_().iso;
    const s = {
      id: uid_('SUP'), supplierCode: 'S-' + String(Date.now()).slice(-4),
      name: name, businessName: clean_(data.businessName, 140), mobile: clean_(data.mobile, 30),
      address: clean_(data.address, 250), notes: clean_(data.notes, 250),
      totalPurchases: 0, totalPaid: 0, totalDue: 0, isDeleted: false,
      ownerUserId: session.id, createdAt: now, updatedAt: now
    };
    appendRow_('Suppliers', s);
    audit_(session, 'CREATE', 'SUPPLIERS', s.id, name, 'SUCCESS');
    return { ok: true, supplier: s };
  });
}

function apiCreatePurchase_(data, session) {
  if (!hasPerm_(session, 'canCreatePurchases')) throw new Error('Purchase permission required.');
  return withLock_(function() {
    const clientTxId = clean_(data.clientTxId, 100);
    if (clientTxId && isTxSynced_(clientTxId)) return { ok: true, duplicate: true };
    const now = dhakaNow_();
    const rawDate = clean_(data.date, 20).slice(0, 10);
    const txDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : now.date;
    const scopedSups = getRows_('Suppliers').filter(function(x) { return !isTrue_(x.isDeleted) && inScope_(x.ownerUserId, session); });
    let sup = data.supplierId
      ? scopedSups.find(function(x) { return x.id === data.supplierId; })
      : null;
    if (!sup && data.supplierName) {
      const sName = clean_(data.supplierName, 120);
      if (sName) {
        sup = scopedSups.find(function(x) { return String(x.name || '').toLowerCase() === sName.toLowerCase(); });
        if (!sup) {
          sup = {
            id: uid_('SUP'), supplierCode: 'S-' + Math.floor(1000 + Math.random() * 9000),
            name: sName, businessName: clean_(data.supplierBusinessName, 120),
            mobile: clean_(data.supplierMobile, 30), address: '', notes: '',
            totalPurchases: 0, totalPaid: 0, totalDue: 0, isDeleted: false,
            ownerUserId: session.id, createdAt: now.iso, updatedAt: now.iso
          };
          appendRow_('Suppliers', sup);
        }
      }
    }
    if (!sup && data.supplierMobile) {
      const sMob = clean_(data.supplierMobile, 30).replace(/\D/g, '');
      if (sMob.length >= 6) {
        sup = scopedSups.find(function(x) { return String(x.mobile || '').replace(/\D/g, '') === sMob; });
      }
    }
    // Sync-only recovery for legacy offline queued purchases whose temp supplier ID (e.g. OFF-SUP-...) had no name
    if (!sup && data.allowFallbackSupplier) {
      sup = scopedSups.find(function(x) {
        const nm = String(x.name || '').toLowerCase();
        return nm === 'general supplier' || nm === 'walk-in supplier';
      });
      if (!sup && scopedSups.length === 1) {
        sup = scopedSups[0];
      }
      if (!sup) {
        sup = {
          id: uid_('SUP'), supplierCode: 'S-GEN',
          name: 'General Supplier', businessName: '',
          mobile: clean_(data.supplierMobile, 30), address: '',
          notes: 'Auto-recovered during offline sync',
          totalPurchases: 0, totalPaid: 0, totalDue: 0, isDeleted: false,
          ownerUserId: session.id, createdAt: now.iso, updatedAt: now.iso
        };
        appendRow_('Suppliers', sup);
      }
    }
    if (!sup) throw new Error('Valid supplier required.');
    const items = data.items || [];
    if (!items.length) throw new Error('Add at least one product.');
    const purId = uid_('PUR');
    const invoiceNo = nextInv_('PUR');
    let total = 0;
    const savedItems = [];

    items.forEach(function(it) {
      const p = getRows_('Products').find(function(x) {
        return !isTrue_(x.isDeleted) && inScope_(x.ownerUserId, session) &&
          (x.id === it.productId ||
            (it.sku && String(x.sku || '').toUpperCase() === String(it.sku).toUpperCase()) ||
            (it.productName && String(x.name || '').toLowerCase() === String(it.productName).toLowerCase()));
      });
      if (!p) throw new Error('Product not found: ' + (it.productName || it.productId));
      const qty = num_(it.qty);
      const cost = Math.max(0, num_(it.unitCost));
      if (qty <= 0) throw new Error('Invalid quantity.');
      const lineTotal = num_(qty * cost);
      total += lineTotal;
      // Weighted average costing for accurate COGS
      const oldQty = Math.max(0, num_(p.stockQty));
      const newQty = num_(num_(p.stockQty) + qty);
      const denom = oldQty + qty;
      const avgCost = denom > 0 ? num_(((oldQty * num_(p.purchasePrice)) + lineTotal) / denom) : cost;
      updateRow_('Products', 'id', p.id, { stockQty: newQty, purchasePrice: avgCost, updatedAt: now.iso });
      appendRow_('StockLedger', {
        id: uid_('STK'), productId: p.id, productName: p.name, sku: p.sku,
        type: 'PURCHASE', qtyChange: qty, balanceAfter: newQty, unitCost: cost,
        referenceId: purId, referenceType: 'PURCHASE', note: invoiceNo,
        ownerUserId: session.id, ownerName: session.fullName, date: txDate, time: now.time, createdAt: now.iso
      });
      const rec = { id: uid_('PI'), purchaseId: purId, productId: p.id, productName: p.name, sku: p.sku, qty: qty, unitCost: cost, lineTotal: lineTotal };
      savedItems.push(rec);
      appendRow_('PurchaseItems', rec);
    });

    total = num_(total);
    const method = ['CASH', 'MOBILE_BANKING', 'CREDIT'].indexOf(clean_(data.paymentMethod, 30)) >= 0 ? clean_(data.paymentMethod, 30) : 'CASH';
    const rawPaid = (data.paidAmount === undefined || data.paidAmount === null || data.paidAmount === '') ? (method === 'CREDIT' ? 0 : total) : num_(data.paidAmount);
    const paid = num_(Math.min(total, Math.max(0, rawPaid)));
    const due = num_(Math.max(0, total - paid));

    const pur = {
      id: purId, invoiceNo: invoiceNo, clientTxId: clientTxId,
      supplierId: sup.id, supplierName: sup.name, totalAmount: total, paidAmount: paid, dueAmount: due,
      paymentMethod: method, mobileProvider: method === 'MOBILE_BANKING' ? (clean_(data.mobileProvider, 30) || 'bKash') : '',
      mobileTxId: method === 'MOBILE_BANKING' ? clean_(data.mobileTxId, 80) : '',
      notes: clean_(data.notes, 250), itemsJson: JSON.stringify(savedItems), isDeleted: false,
      ownerUserId: session.id, ownerName: session.fullName, date: txDate, time: now.time, createdAt: now.iso, updatedAt: now.iso
    };
    appendRow_('Purchases', pur);
    appendRow_('Invoices', { invoiceNo: invoiceNo, type: 'PURCHASE', referenceId: purId, amount: total, date: txDate, ownerUserId: session.id, createdAt: now.iso });
    recalcSupplier_(sup.id);
    const initPay = clean_(data.initialPayMethod, 20);
    if (paid > 0 && (method === 'CASH' || (method === 'CREDIT' && initPay !== 'MOBILE_BANKING'))) {
      appendCashTx_('CASH_PURCHASE', 'OUT', paid, purId, 'PURCHASE', (method === 'CREDIT' ? 'Down payment on ' : 'Purchase ') + invoiceNo, session);
    }
    markTxSynced_(clientTxId, session.id, 'PURCHASES', purId);
    audit_(session, 'CREATE', 'PURCHASES', purId, invoiceNo + ' BDT ' + total, 'SUCCESS');
    pur.items = savedItems;
    return { ok: true, purchase: pur };
  });
}

function apiRecordSupplierPayment_(data, session) {
  if (!hasPerm_(session, 'canCreatePurchases')) throw new Error('Supplier payment permission required.');
  return withLock_(function() {
    const clientTxId = clean_(data.clientTxId, 100);
    if (clientTxId && isTxSynced_(clientTxId)) return { ok: true, duplicate: true };
    const scopedSups = getRows_('Suppliers').filter(function(x) { return !isTrue_(x.isDeleted) && inScope_(x.ownerUserId, session); });
    let sup = data.supplierId ? scopedSups.find(function(x) { return x.id === data.supplierId; }) : null;
    if (!sup && data.supplierName) {
      const sName = clean_(data.supplierName, 120).toLowerCase();
      if (sName) sup = scopedSups.find(function(x) { return String(x.name || '').toLowerCase() === sName; });
    }
    if (!sup && data.supplierMobile) {
      const sMob = clean_(data.supplierMobile, 30).replace(/\D/g, '').replace(/^88(?=01)/, '');
      if (sMob.length >= 6) sup = scopedSups.find(function(x) { return String(x.mobile || '').replace(/\D/g, '').replace(/^88(?=01)/, '') === sMob; });
    }
    if (!sup && data.allowFallbackSupplier) {
      sup = scopedSups.find(function(x) {
        const nm = String(x.name || '').toLowerCase();
        return nm === 'general supplier' || nm === 'walk-in supplier';
      });
      if (!sup && scopedSups.length === 1) sup = scopedSups[0];
      if (!sup) {
        const fbName = clean_(data.supplierName, 120) || 'General Supplier';
        sup = {
          id: uid_('SUP'), supplierCode: 'S-GEN', name: fbName, businessName: '',
          mobile: clean_(data.supplierMobile, 30), address: '',
          notes: 'Auto-recovered during offline sync',
          totalPurchases: 0, totalPaid: 0, totalDue: 0, isDeleted: false,
          ownerUserId: session.id, createdAt: dhakaNow_().iso, updatedAt: dhakaNow_().iso
        };
        appendRow_('Suppliers', sup);
      }
    }
    if (!sup) throw new Error('Supplier not found.');
    const amount = num_(data.amount);
    if (amount <= 0) throw new Error('Amount must be positive.');
    const prevDue = num_(sup.totalDue);
    if (!data.allowFallbackSupplier && amount > prevDue + 0.01) throw new Error('Exceeds supplier payable due.');
    const now = dhakaNow_();
    const receiptNo = nextInv_('SUP');
    const pay = {
      id: uid_('SPY'), receiptNo: receiptNo, clientTxId: clientTxId,
      supplierId: sup.id, supplierName: sup.name, amount: amount,
      paymentMethod: data.paymentMethod === 'MOBILE_BANKING' ? 'MOBILE_BANKING' : 'CASH',
      mobileProvider: clean_(data.mobileProvider, 30), mobileTxId: clean_(data.mobileTxId, 80),
      previousDue: prevDue, remainingDue: Math.max(0, num_(prevDue - amount)),
      notes: clean_(data.notes, 200), ownerUserId: session.id, ownerName: session.fullName,
      date: now.date, time: now.time, createdAt: now.iso
    };
    appendRow_('SupplierPayments', pay);
    recalcSupplier_(sup.id);
    if (pay.paymentMethod === 'CASH') {
      appendCashTx_('SUPPLIER_PAYMENT', 'OUT', amount, pay.id, 'SUPPLIER_PAYMENT', receiptNo + ' ' + sup.name, session);
    }
    markTxSynced_(clientTxId, session.id, 'SUPPLIERS', pay.id);
    audit_(session, 'PAYMENT', 'SUPPLIERS', pay.id, receiptNo + ' BDT ' + amount, 'SUCCESS');
    return { ok: true, payment: pay };
  });
}

// ============================================================================
// EXPENSES, CUSTOMERS & DUE MANAGEMENT
// ============================================================================
function apiCreateExpense_(data, session) {
  if (!hasPerm_(session, 'canCreateExpenses')) throw new Error('Expense permission required.');
  return withLock_(function() {
    const clientTxId = clean_(data.clientTxId, 100);
    if (clientTxId && isTxSynced_(clientTxId)) return { ok: true, duplicate: true };
    const amount = num_(data.amount);
    const title = clean_(data.title, 120);
    if (!title || amount <= 0) throw new Error('Valid title and amount required.');
    const now = dhakaNow_();
    const method = data.paymentMethod === 'MOBILE_BANKING' ? 'MOBILE_BANKING' : 'CASH';
    const exp = {
      id: uid_('EXP'), clientTxId: clientTxId, title: title,
      category: clean_(data.category, 60) || 'Other', amount: amount, paymentMethod: method,
      mobileProvider: method === 'MOBILE_BANKING' ? clean_(data.mobileProvider, 30) : '',
      mobileTxId: method === 'MOBILE_BANKING' ? clean_(data.mobileTxId, 80) : '',
      description: clean_(data.description, 300), isDeleted: false,
      ownerUserId: session.id, ownerName: session.fullName, date: now.date, time: now.time, createdAt: now.iso
    };
    appendRow_('Expenses', exp);
    if (method === 'CASH') {
      appendCashTx_('CASH_EXPENSE', 'OUT', amount, exp.id, 'EXPENSE', exp.category + ': ' + title, session);
    }
    markTxSynced_(clientTxId, session.id, 'EXPENSES', exp.id);
    audit_(session, 'CREATE', 'EXPENSES', exp.id, title + ' BDT ' + amount, 'SUCCESS');
    return { ok: true, expense: exp };
  });
}

function apiDeleteExpense_(expId, session) {
  return withLock_(function() {
    const e = getRows_('Expenses').find(function(x) { return x.id === expId && !isTrue_(x.isDeleted); });
    if (!e) throw new Error('Expense not found.');
    if (!canMutate_(e.ownerUserId, session)) throw new Error('Forbidden.');
    const expOwner = { id: recordOwnerId_(e.ownerUserId), fullName: String(e.ownerName || session.fullName) };
    const now = dhakaNow_();
    updateRow_('Expenses', 'id', e.id, { isDeleted: true });
    if (e.paymentMethod === 'CASH') appendCashTx_('REVERSAL', 'IN', num_(e.amount), e.id, 'EXPENSE_VOID', 'Void ' + e.title, expOwner);
    appendRow_('RecycleBin', {
      id: uid_('BIN'), originalModule: 'Expenses', originalRecordId: e.id,
      label: e.title + ' — ৳' + e.amount, dataJson: JSON.stringify(e),
      deletedByUserId: session._actorId || session.id, deletedByName: session._actorName || session.fullName, deletedAt: now.iso
    });
    audit_(session, 'DELETE', 'EXPENSES', e.id, e.title, 'SUCCESS');
    return { ok: true };
  });
}

function apiCreateCustomer_(data, session) {
  if (!hasPerm_(session, 'canManageCustomers')) throw new Error('Customer permission required.');
  return withLock_(function() {
    const name = clean_(data.name, 120);
    const mobile = clean_(data.mobile, 30);
    if (!name) throw new Error('Customer name required.');
    const dup = getRows_('Customers').find(function(c) {
      return !isTrue_(c.isDeleted) && inScope_(c.ownerUserId, session) && ((mobile && String(c.mobile) === mobile) || (!mobile && String(c.name).toLowerCase() === name.toLowerCase()));
    });
    if (dup) throw new Error('Duplicate customer already exists: ' + dup.name);
    const now = dhakaNow_().iso;
    const c = {
      id: uid_('CUS'), customerCode: 'C-' + String(Date.now()).slice(-4),
      name: name, mobile: mobile, address: clean_(data.address, 250), notes: clean_(data.notes, 250),
      totalSales: 0, totalPaid: 0, totalDue: 0, isDeleted: false,
      ownerUserId: session.id, createdAt: now, updatedAt: now
    };
    appendRow_('Customers', c);
    audit_(session, 'CREATE', 'CUSTOMERS', c.id, name, 'SUCCESS');
    return { ok: true, customer: c };
  });
}

function apiRecordDuePayment_(data, session) {
  if (!hasPerm_(session, 'canRecordDuePayments')) throw new Error('Due collection permission required.');
  return withLock_(function() {
    const clientTxId = clean_(data.clientTxId, 100);
    if (clientTxId && isTxSynced_(clientTxId)) return { ok: true, duplicate: true };
    const c = getRows_('Customers').find(function(x) { return x.id === data.customerId && !isTrue_(x.isDeleted) && inScope_(x.ownerUserId, session); })
      || (data.customerName ? getRows_('Customers').find(function(x) { return !isTrue_(x.isDeleted) && inScope_(x.ownerUserId, session) && String(x.name).toLowerCase() === String(data.customerName).toLowerCase(); }) : null);
    if (!c) throw new Error('Customer not found.');
    const amount = num_(data.amount);
    if (amount <= 0) throw new Error('Amount must be positive.');
    const prevDue = num_(c.totalDue);
    if (amount > prevDue + 0.01) throw new Error('Amount exceeds outstanding due.');
    const now = dhakaNow_();
    const receiptNo = nextInv_('RCP');
    const pay = {
      id: uid_('DPY'), receiptNo: receiptNo, clientTxId: clientTxId,
      customerId: c.id, customerName: c.name, amount: amount,
      paymentMethod: data.paymentMethod === 'MOBILE_BANKING' ? 'MOBILE_BANKING' : 'CASH',
      mobileProvider: clean_(data.mobileProvider, 30), mobileTxId: clean_(data.mobileTxId, 80),
      previousDue: prevDue, remainingDue: Math.max(0, num_(prevDue - amount)),
      notes: clean_(data.notes, 200), ownerUserId: session.id, ownerName: session.fullName,
      date: now.date, time: now.time, createdAt: now.iso
    };
    appendRow_('DuePayments', pay);
    recalcCustomer_(c.id);
    if (pay.paymentMethod === 'CASH') {
      appendCashTx_('DUE_COLLECTION', 'IN', amount, pay.id, 'DUE_PAYMENT', receiptNo + ' ' + c.name, session);
    }
    markTxSynced_(clientTxId, session.id, 'DUE', pay.id);
    audit_(session, 'PAYMENT', 'DUE', pay.id, receiptNo + ' BDT ' + amount, 'SUCCESS');
    return { ok: true, payment: pay };
  });
}

function recalcCustomer_(customerId) {
  const sales = getRows_('Sales').filter(function(s) { return !isTrue_(s.isDeleted) && s.customerId === customerId; });
  const totalSales = sales.reduce(function(a, b) { return a + num_(b.grandTotal); }, 0);
  const paidOnInv = sales.reduce(function(a, b) { return a + num_(b.paidAmount); }, 0);
  const duePays = getRows_('DuePayments').filter(function(p) { return p.customerId === customerId; })
    .reduce(function(a, b) { return a + num_(b.amount); }, 0);
  const totalPaid = num_(paidOnInv + duePays);
  updateRow_('Customers', 'id', customerId, {
    totalSales: num_(totalSales), totalPaid: totalPaid, totalDue: Math.max(0, num_(totalSales - totalPaid)), updatedAt: dhakaNow_().iso
  });
}

function recalcSupplier_(supplierId) {
  const purs = getRows_('Purchases').filter(function(p) { return !isTrue_(p.isDeleted) && p.supplierId === supplierId; });
  const totalPurchases = purs.reduce(function(a, b) { return a + num_(b.totalAmount); }, 0);
  const paidOnInv = purs.reduce(function(a, b) { return a + num_(b.paidAmount); }, 0);
  const supPays = getRows_('SupplierPayments').filter(function(p) { return p.supplierId === supplierId; })
    .reduce(function(a, b) { return a + num_(b.amount); }, 0);
  const totalPaid = num_(paidOnInv + supPays);
  updateRow_('Suppliers', 'id', supplierId, {
    totalPurchases: num_(totalPurchases), totalPaid: totalPaid, totalDue: Math.max(0, num_(totalPurchases - totalPaid)), updatedAt: dhakaNow_().iso
  });
}

// ============================================================================
// DAILY PHYSICAL CASHBOX (CASH ONLY — EXCLUDES CREDIT & MOBILE BANKING)
// ============================================================================
function recalcCashboxObj_(box) {
  const txs = getRows_('CashTransactions').filter(function(t) { return t.cashboxId === box.id; });
  let cs = 0, cp = 0, oi = 0, dp = 0, cpur = 0, cexp = 0, sp = 0, wd = 0, oo = 0;
  txs.forEach(function(t) {
    const a = num_(t.amount);
    if (t.type === 'CASH_SALE') cs += a;
    else if (t.type === 'DUE_COLLECTION') cp += a;
    else if (t.type === 'CASH_IN') oi += a;
    else if (t.type === 'CASH_DEPOSIT') dp += a;
    else if (t.type === 'CASH_PURCHASE') cpur += a;
    else if (t.type === 'CASH_EXPENSE') cexp += a;
    else if (t.type === 'SUPPLIER_PAYMENT') sp += a;
    else if (t.type === 'CASH_WITHDRAWAL') wd += a;
    else if (t.type === 'CASH_OUT') oo += a;
    else if (t.type === 'REVERSAL') { if (t.direction === 'IN') oi += a; else oo += a; }
  });
  box.openingBalance = num_(box.openingBalance);
  box.cashSales = num_(cs); box.customerCashPayments = num_(cp); box.otherCashIn = num_(oi); box.cashDeposits = num_(dp);
  box.cashPurchases = num_(cpur); box.cashExpenses = num_(cexp); box.supplierCashPayments = num_(sp);
  box.cashWithdrawals = num_(wd); box.otherCashOut = num_(oo);
  box.expectedClosing = num_(box.openingBalance + cs + cp + oi + dp - cpur - cexp - sp - wd - oo);
  return box;
}

function appendCashTx_(type, direction, amount, refId, refType, note, session) {
  const ownerId = String(session.id);
  if (getRows_('CashTransactions').some(function(t) { return t.referenceId === refId && t.type === type && recordOwnerId_(t.ownerUserId) === ownerId; })) return;
  let open = getRows_('Cashbox').find(function(b) { return b.status === 'OPEN' && recordOwnerId_(b.ownerUserId) === ownerId; });
  const now = dhakaNow_();
  if (!open) {
    open = {
      id: uid_('CBX'), date: now.date, status: 'OPEN', openingBalance: 0,
      cashSales: 0, customerCashPayments: 0, otherCashIn: 0, cashDeposits: 0,
      cashPurchases: 0, cashExpenses: 0, supplierCashPayments: 0, cashWithdrawals: 0, otherCashOut: 0,
      expectedClosing: 0, actualCounted: '', difference: '', closingNote: '',
      ownerUserId: ownerId, openedBy: session.fullName, openedAt: now.iso, closedBy: '', closedAt: ''
    };
    appendRow_('Cashbox', open);
  }
  appendRow_('CashTransactions', {
    id: uid_('CTX'), cashboxId: open.id, date: now.date, time: now.time,
    type: type, direction: direction, amount: num_(amount),
    referenceId: refId, referenceType: refType, note: clean_(note, 200),
    ownerUserId: ownerId, ownerName: session.fullName, createdAt: now.iso
  });
  recalcCashboxObj_(open);
  updateRow_('Cashbox', 'id', open.id, open);
}

function apiOpenCashbox_(data, session) {
  if (!hasPerm_(session, 'canManageCashbox')) throw new Error('Cashbox permission required.');
  return withLock_(function() {
    if (getRows_('Cashbox').some(function(b) { return b.status === 'OPEN' && recordOwnerId_(b.ownerUserId) === String(session.id); })) {
      throw new Error('A cashbox is already open.');
    }
    const now = dhakaNow_();
    const opening = Math.max(0, num_(data.openingBalance));
    const box = {
      id: uid_('CBX'), date: now.date, status: 'OPEN', openingBalance: opening,
      cashSales: 0, customerCashPayments: 0, otherCashIn: 0, cashDeposits: 0,
      cashPurchases: 0, cashExpenses: 0, supplierCashPayments: 0, cashWithdrawals: 0, otherCashOut: 0,
      expectedClosing: opening, actualCounted: '', difference: '', closingNote: '',
      ownerUserId: session.id, openedBy: session.fullName, openedAt: now.iso, closedBy: '', closedAt: ''
    };
    appendRow_('Cashbox', box);
    audit_(session, 'CASHBOX', 'CASHBOX', box.id, 'Opened BDT ' + opening, 'SUCCESS');
    return { ok: true, cashbox: box };
  });
}

function apiManualCashTx_(data, session) {
  if (!hasPerm_(session, 'canManageCashbox')) throw new Error('Cashbox permission required.');
  return withLock_(function() {
    const type = clean_(data.type, 30);
    const amount = num_(data.amount);
    if (amount <= 0) throw new Error('Amount must be positive.');
    const dir = (type === 'CASH_IN' || type === 'CASH_DEPOSIT') ? 'IN' : 'OUT';
    appendCashTx_(type, dir, amount, uid_('MCTX'), 'MANUAL', clean_(data.note, 200), session);
    return { ok: true };
  });
}

function apiCloseCashbox_(data, session) {
  if (!hasPerm_(session, 'canManageCashbox')) throw new Error('Cashbox permission required.');
  return withLock_(function() {
    const open = getRows_('Cashbox').find(function(b) { return b.status === 'OPEN' && recordOwnerId_(b.ownerUserId) === String(session.id); });
    if (!open) throw new Error('No open cashbox session.');
    recalcCashboxObj_(open);
    const actual = Math.max(0, num_(data.actualCounted));
    const diff = num_(actual - open.expectedClosing);
    const now = dhakaNow_();
    updateRow_('Cashbox', 'id', open.id, Object.assign({}, open, {
      status: 'CLOSED', actualCounted: actual, difference: diff,
      closingNote: clean_(data.closingNote, 250), closedBy: session.fullName, closedAt: now.iso
    }));
    audit_(session, 'CASHBOX', 'CASHBOX', open.id, 'Closed expected=' + open.expectedClosing + ' actual=' + actual, 'SUCCESS');
    return { ok: true, expectedClosing: open.expectedClosing, actualCounted: actual, difference: diff };
  });
}

// ============================================================================
// ADMIN, RECYCLE BIN, OFFLINE SYNC & GOOGLE DRIVE BACKUP
// ============================================================================
function apiSoftDelete_(sheetName, id, session) {
  return withLock_(function() {
    const row = getRows_(sheetName).find(function(r) { return r.id === id && !isTrue_(r.isDeleted); });
    if (!row) throw new Error('Record not found.');
    if (!canMutate_(row.ownerUserId, session)) throw new Error('Forbidden.');
    updateRow_(sheetName, 'id', id, { isDeleted: true });
    appendRow_('RecycleBin', {
      id: uid_('BIN'), originalModule: sheetName, originalRecordId: id,
      label: row.name || row.invoiceNo || row.title || id,
      dataJson: JSON.stringify(row),
      deletedByUserId: session._actorId || session.id,
      deletedByName: session._actorName || session.fullName,
      deletedAt: dhakaNow_().iso
    });
    audit_(session, 'DELETE', sheetName, id, 'Soft deleted', 'SUCCESS');
    return { ok: true };
  });
}

function apiRestoreRecycle_(binId, session) {
  return withLock_(function() {
    const entry = getRows_('RecycleBin').find(function(r) { return r.id === binId; });
    if (!entry) throw new Error('Recycle entry not found.');
    const now = dhakaNow_();
    updateRow_(entry.originalModule, 'id', entry.originalRecordId, { isDeleted: false });
    if (entry.originalModule === 'Sales') {
      const s = getRows_('Sales').find(function(x) { return x.id === entry.originalRecordId; });
      if (s) {
        const items = parseJson_(s.itemsJson, []);
        items.forEach(function(it) {
          const p = getRows_('Products').find(function(x) { return x.id === it.productId; });
          if (p) {
            const nextQty = Math.max(0, num_(num_(p.stockQty) - num_(it.qty)));
            updateRow_('Products', 'id', p.id, { stockQty: nextQty, updatedAt: now.iso });
            appendRow_('StockLedger', {
              id: uid_('STK'), productId: p.id, productName: p.name, sku: p.sku,
              type: 'SALE', qtyChange: -num_(it.qty), balanceAfter: nextQty, unitCost: num_(it.unitCost),
              referenceId: s.id, referenceType: 'SALE_RESTORE', note: 'Restored ' + s.invoiceNo,
              ownerUserId: session.id, ownerName: session.fullName, date: now.date, time: now.time, createdAt: now.iso
            });
          }
        });
        if (s.customerId) recalcCustomer_(s.customerId);
        const voidedCash = getRows_('CashTransactions')
          .filter(function(t) { return t.referenceId === s.id && t.referenceType === 'SALE_VOID' && t.type === 'REVERSAL' && t.direction === 'OUT'; })
          .reduce(function(sum, t) { return sum + num_(t.amount); }, 0);
        const cashToRestore = voidedCash > 0 ? num_(voidedCash) : (s.paymentMethod === 'CASH' ? num_(s.paidAmount) : 0);
        if (cashToRestore > 0) {
          appendCashTx_('REVERSAL', 'IN', cashToRestore, s.id, 'SALE_RESTORE', 'Restored ' + s.invoiceNo, session);
        }
      }
    } else if (entry.originalModule === 'Expenses') {
      const e = getRows_('Expenses').find(function(x) { return x.id === entry.originalRecordId; });
      if (e && e.paymentMethod === 'CASH') {
        appendCashTx_('REVERSAL', 'OUT', num_(e.amount), e.id, 'EXPENSE_RESTORE', 'Restored ' + e.title, session);
      }
    } else if (entry.originalModule === 'Users') {
      updateRow_('Users', 'id', entry.originalRecordId, { isDeleted: false, deletedAt: '', status: 'ACTIVE', updatedAt: now.iso });
    }
    deleteRowPhysical_('RecycleBin', 'id', binId);
    audit_(session, 'RESTORE', entry.originalModule, entry.originalRecordId, 'Restored', 'SUCCESS');
    return { ok: true };
  });
}

function apiPurgeRecycle_(binId, session) {
  return withLock_(function() {
    deleteRowPhysical_('RecycleBin', 'id', binId);
    audit_(session, 'DELETE', 'RECYCLE_BIN', binId, 'Purged permanently', 'SUCCESS');
    return { ok: true };
  });
}

function apiUpdateUser_(data, session) {
  return withLock_(function() {
    const u = getRows_('Users').find(function(x) { return x.id === data.id && !isTrue_(x.isDeleted); });
    if (!u) throw new Error('User not found.');
    const patch = { updatedAt: dhakaNow_().iso };
    const others = getRows_('Users').filter(function(x) { return x.id !== data.id && !isTrue_(x.isDeleted); });
    if (data.fullName) {
      const fn = clean_(data.fullName, 100);
      if (others.some(function(x) { return String(x.fullName).trim().toLowerCase() === fn.toLowerCase(); })) {
        throw new Error('Full name already in use.');
      }
      patch.fullName = fn;
    }
    if (data.username) {
      const un = clean_(data.username, 50).toLowerCase().replace(/[^a-z0-9._-]/g, '');
      if (others.some(function(x) { return String(x.username).toLowerCase() === un; })) {
        throw new Error('Username already in use.');
      }
      patch.username = un;
    }
    if (data.email) {
      const em = clean_(data.email, 120).toLowerCase();
      if (others.some(function(x) { return String(x.email).toLowerCase() === em; })) {
        throw new Error('Email already in use.');
      }
      patch.email = em;
    }
    if (data.mobile !== undefined) {
      const mb = clean_(data.mobile, 30);
      const mbn = normMobile_(mb);
      if (mbn && others.some(function(x) { return normMobile_(x.mobile) === mbn; })) {
        throw new Error('Mobile number already in use.');
      }
      patch.mobile = mb;
    }
    if (data.role && data.id !== session.id) patch.role = clean_(data.role, 10).toUpperCase();
    if (data.status && data.id !== session.id) patch.status = clean_(data.status, 20).toUpperCase();
    if (data.permissions) {
      patch.permissionsJson = JSON.stringify(Object.assign({}, parseJson_(u.permissionsJson, DEFAULT_USER_PERMS), data.permissions));
    }
    updateRow_('Users', 'id', data.id, patch);
    audit_(session, 'PERMISSION', 'USERS', data.id, JSON.stringify(patch), 'SUCCESS');
    return { ok: true };
  });
}

function apiBanUser_(data, session) {
  return withLock_(function() {
    const mode = clean_(data.mode, 20).toUpperCase();
    if (data.id === session.id && mode !== 'UNBLOCK') throw new Error('Cannot block/ban yourself.');
    const hrs = Math.max(1, Math.min(8760, num_(data.durationHours || 24)));
    const patch = { updatedAt: dhakaNow_().iso };
    if (mode === 'BLOCK') { patch.status = 'BLOCKED'; patch.bannedUntil = ''; }
    else if (mode === 'TEMP_BAN') { patch.status = 'BANNED'; patch.bannedUntil = new Date(Date.now() + hrs * 3600000).toISOString(); }
    else if (mode === 'SUSPEND') { patch.status = 'SUSPENDED'; patch.bannedUntil = ''; }
    else if (mode === 'UNBLOCK') { patch.status = 'ACTIVE'; patch.bannedUntil = ''; patch.lockedUntil = ''; patch.failedAttempts = 0; }
    else throw new Error('Invalid mode');
    updateRow_('Users', 'id', data.id, patch);
    if (mode !== 'UNBLOCK') {
      getRows_('Sessions').forEach(function(s) {
        if (s.userId === data.id) deleteRowPhysical_('Sessions', 'tokenHash', s.tokenHash);
      });
    }
    audit_(session, 'PERMISSION', 'USERS', data.id, mode, 'SUCCESS');
    return { ok: true };
  });
}

function apiSetUserPassword_(data, session) {
  return withLock_(function() {
    const np = String(data.newPassword || '');
    if (np.length < 8) throw new Error('New password must be 8+ characters.');
    const salt = genSalt_();
    updateRow_('Users', 'id', data.id, {
      passwordHash: hashSecret_(np, salt), salt: salt,
      recoveryCodeHash: '', recoveryCodeExpiresAt: '',
      failedAttempts: 0, lockedUntil: '', updatedAt: dhakaNow_().iso
    });
    getRows_('Sessions').forEach(function(s) {
      if (s.userId === data.id) deleteRowPhysical_('Sessions', 'tokenHash', s.tokenHash);
    });
    audit_(session, 'PERMISSION', 'AUTH', data.id, 'Admin set password', 'SUCCESS');
    return { ok: true };
  });
}

function apiDeleteUser_(data, session) {
  return withLock_(function() {
    if (data.id === session.id) throw new Error('Cannot delete your own admin account.');
    const u = getRows_('Users').find(function(x) { return x.id === data.id && !isTrue_(x.isDeleted); });
    if (!u) throw new Error('User not found.');
    const now = dhakaNow_().iso;
    updateRow_('Users', 'id', u.id, { isDeleted: true, deletedAt: now, status: 'BLOCKED', updatedAt: now });
    getRows_('Sessions').forEach(function(s) {
      if (s.userId === u.id) deleteRowPhysical_('Sessions', 'tokenHash', s.tokenHash);
    });
    appendRow_('RecycleBin', {
      id: uid_('BIN'), originalModule: 'Users', originalRecordId: u.id,
      label: u.fullName + ' (@' + u.username + ')',
      dataJson: JSON.stringify({ id: u.id, username: u.username, fullName: u.fullName }),
      deletedByUserId: session.id, deletedByName: session.fullName, deletedAt: now
    });
    audit_(session, 'DELETE', 'USERS', u.id, 'Moved to Recycle Bin', 'SUCCESS');
    return { ok: true };
  });
}

function apiBroadcast_(data, session) {
  return withLock_(function() {
    const title = clean_(data.title, 120);
    const message = clean_(data.message, 500);
    const target = clean_(data.targetUserId, 80);
    const severity = ['INFO', 'SUCCESS', 'WARNING', 'ERROR'].indexOf(data.severity) >= 0 ? data.severity : 'INFO';
    if (!title || !message) throw new Error('Title and message are required.');
    notify_('BROADCAST', severity, title, message + ' — ' + session.fullName, 'ALL', target && target !== 'ALL' ? target : '');
    audit_(session, 'CREATE', 'NOTIFICATIONS', target || 'ALL', title, 'SUCCESS');
    return { ok: true };
  });
}

function apiReadAllNotifications_(session) {
  return withLock_(function() {
    const sh = getSS_().getSheetByName('Notifications');
    const rows = getRows_('Notifications');
    const colIdx = SCHEMAS.Notifications.indexOf('isRead') + 1;
    const isAdminActor = (session._actorRole || session.role) === 'ADMIN';
    rows.forEach(function(r) {
      if (isTrue_(r.isRead)) return;
      if (r.targetRole === 'ADMIN' && !isAdminActor) return;
      const oid = String(r.ownerUserId || '').trim();
      const canSee = session._viewAll || !oid || oid === String(session.id) || (isAdminActor && !session._actingAsOther && r.targetRole === 'ADMIN');
      if (canSee) sh.getRange(r._rowIndex, colIdx).setValue(true);
    });
    return { ok: true };
  });
}

function apiSaveSettings_(data, session) {
  return withLock_(function() {
    const now = dhakaNow_().iso;
    const isPrimaryAdminOwn = (session._actorRole || session.role) === 'ADMIN' && !session._actingAsOther;
    const prefix = 'user::' + String(session.id) + '::';
    const ALLOWED_KEYS = [
      'shopName', 'shopNameBn', 'ownerName', 'businessType', 'tagline',
      'phone', 'phone2', 'whatsapp', 'email', 'website', 'facebook',
      'address', 'city', 'licenseNo', 'openingHours', 'shopBio', 'logoDataUrl',
      'invoiceTitleEn', 'invoiceTitleBn', 'invoicePrefix', 'invoicePaperSize', 'thermalWidth',
      'taxRate', 'invoiceAccentColor', 'invoiceTerms', 'invoiceTermsBn',
      'invoiceSignatory', 'invoiceFooter', 'invoiceFooterBn',
      'invoiceShowLogo', 'invoiceShowLicense', 'invoiceShowSeller',
      'invoiceShowCustomerPhone', 'invoiceShowPaymentDetails', 'invoiceShowSignatures',
      'invoiceImageDataUrl', 'invoiceImagePosition', 'invoiceShowImage', 'uiPrefsJson',
      'autoApproveUsers'
    ];
    Object.keys(data || {}).forEach(function(k) {
      if (ALLOWED_KEYS.indexOf(k) < 0) return;
      if (k === 'autoApproveUsers' && !isPrimaryAdminOwn) return;
      let val = data[k];
      if (k === 'logoDataUrl' || k === 'invoiceImageDataUrl') {
        const s = String(val || '').trim();
        if (s !== '' && (s.length > 480000 || !/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(s))) {
          throw new Error('Invalid image. Use a compressed PNG, JPG, WebP, or GIF image (no SVG).');
        }
        val = s;
      } else if (k === 'invoiceImagePosition') {
        val = ['top', 'bottom', 'stamp'].indexOf(val) >= 0 ? val : 'bottom';
      } else if (k === 'uiPrefsJson') {
        const s = String(val || '').trim();
        if (s.length > 50000) throw new Error('UI preferences payload too large.');
        if (s) { try { JSON.parse(s); } catch (err) { throw new Error('Invalid uiPrefsJson.'); } }
        val = s;
      } else if (k === 'invoiceAccentColor') {
        const s = String(val || '').trim();
        val = /^#[0-9a-fA-F]{6}$/.test(s) ? s : '#047857';
      } else if (k === 'invoicePaperSize') {
        val = ['A4', '80mm', '58mm'].indexOf(val) >= 0 ? val : 'A4';
      } else if (k === 'thermalWidth') {
        val = ['80mm', '58mm'].indexOf(val) >= 0 ? val : '80mm';
      } else if (k === 'taxRate') {
        val = String(Math.max(0, Math.min(100, num_(val))));
      } else if (k.indexOf('invoiceShow') === 0 || k === 'autoApproveUsers') {
        val = (val === true || val === 'true') ? 'true' : 'false';
      } else {
        val = clean_(val, 500);
      }
      const scopedKey = isPrimaryAdminOwn ? k : (prefix + k);
      const exists = getRows_('Settings').some(function(r) { return r.key === scopedKey; });
      if (exists) updateRow_('Settings', 'key', scopedKey, { value: String(val), updatedAt: now });
      else appendRow_('Settings', { key: scopedKey, value: String(val), updatedAt: now });
    });
    audit_(session, 'SETTINGS', 'SETTINGS', 'SHOP:' + session.id, 'Updated shop/invoice profile', 'SUCCESS');
    return { ok: true, settings: getUserSettingsMap_(session.id) };
  });
}

function syncOrderRank_(action) {
  const map = {
    CATEGORY: 1, PRODUCT_SAVE: 2, SUPPLIER: 3, CUSTOMER: 4,
    CASHBOX_OPEN: 5, PURCHASE: 6, SALE: 7, DUE_PAYMENT: 8,
    SUPPLIER_PAYMENT: 9, EXPENSE: 10, CASHBOX_TX: 11,
    CASHBOX_CLOSE: 12, SETTINGS: 13, PRODUCT_DELETE: 14
  };
  return map[action] || 20;
}

function apiSyncBatch_(data, authSession, defaultWorkspaceId) {
  const results = [];
  const rawItems = Array.isArray(data.items) ? data.items : [];
  const items = rawItems.slice().sort(function(a, b) {
    const d = syncOrderRank_(a.action) - syncOrderRank_(b.action);
    if (d !== 0) return d;
    return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
  });
  const tempProductIdMap = {};
  const tempSupplierIdMap = {};
  const tempCustomerIdMap = {};

  items.forEach(function(it) {
    try {
      // Strict isolation: only ADMIN may route an offline queued item to a target user's workspace
      const itemWs = (authSession.role === 'ADMIN' && it.ownerUserId) ? it.ownerUserId : defaultWorkspaceId;
      const session = resolveScope_(authSession, itemWs);
      const payload = Object.assign({}, it.payload || {}, { clientTxId: it.clientTxId });

      // Apply previously mapped temp IDs
      if (payload.supplierId && tempSupplierIdMap[payload.supplierId]) payload.supplierId = tempSupplierIdMap[payload.supplierId];
      if (payload.customerId && tempCustomerIdMap[payload.customerId]) payload.customerId = tempCustomerIdMap[payload.customerId];
      if (Array.isArray(payload.items)) {
        payload.items = payload.items.map(function(li) {
          if (li && li.productId && tempProductIdMap[li.productId]) {
            return Object.assign({}, li, { productId: tempProductIdMap[li.productId] });
          }
          return li;
        });
      }

      if (it.action === 'CATEGORY') {
        if (it.clientTxId && isTxSynced_(it.clientTxId)) {
          results.push({ clientTxId: it.clientTxId, status: 'DUPLICATE' });
        } else {
          const out = apiCreateCategory_(payload, session);
          markTxSynced_(it.clientTxId, session.id, 'CATEGORIES', out.category ? out.category.id : '');
          results.push({ clientTxId: it.clientTxId, status: 'SYNCED', mappedId: out.category ? out.category.id : '' });
        }
      } else if (it.action === 'PRODUCT_SAVE') {
        const origId = payload.id;
        if (it.clientTxId && isTxSynced_(it.clientTxId)) {
          const prevId = getSyncedRecordId_(it.clientTxId);
          if (prevId) {
            if (origId) tempProductIdMap[origId] = prevId;
            tempProductIdMap[it.clientTxId] = prevId;
          }
          results.push({ clientTxId: it.clientTxId, status: 'DUPLICATE', mappedId: prevId });
        } else {
          payload.autoResolveConflict = true;
          const out = apiSaveProduct_(payload, session);
          const realId = out.product ? out.product.id : '';
          if (realId) {
            if (origId && origId !== realId) tempProductIdMap[origId] = realId;
            if (it.clientTxId && it.clientTxId !== realId) tempProductIdMap[it.clientTxId] = realId;
          }
          markTxSynced_(it.clientTxId, session.id, 'PRODUCTS', realId);
          results.push({ clientTxId: it.clientTxId, status: 'SYNCED', mappedId: realId });
        }
      } else if (it.action === 'SUPPLIER') {
        const origId = payload.id;
        if (it.clientTxId && isTxSynced_(it.clientTxId)) {
          const prevId = getSyncedRecordId_(it.clientTxId);
          if (prevId) {
            if (origId) tempSupplierIdMap[origId] = prevId;
            tempSupplierIdMap[it.clientTxId] = prevId;
          }
          results.push({ clientTxId: it.clientTxId, status: 'DUPLICATE', mappedId: prevId });
        } else {
          const out = apiCreateSupplier_(payload, session);
          const realId = out.supplier ? out.supplier.id : '';
          if (realId) {
            if (origId && origId !== realId) tempSupplierIdMap[origId] = realId;
            if (it.clientTxId && it.clientTxId !== realId) tempSupplierIdMap[it.clientTxId] = realId;
          }
          markTxSynced_(it.clientTxId, session.id, 'SUPPLIERS', realId);
          results.push({ clientTxId: it.clientTxId, status: 'SYNCED', mappedId: realId });
        }
      } else if (it.action === 'CUSTOMER') {
        const origId = payload.id;
        if (it.clientTxId && isTxSynced_(it.clientTxId)) {
          const prevId = getSyncedRecordId_(it.clientTxId);
          if (prevId) {
            if (origId) tempCustomerIdMap[origId] = prevId;
            tempCustomerIdMap[it.clientTxId] = prevId;
          }
          results.push({ clientTxId: it.clientTxId, status: 'DUPLICATE', mappedId: prevId });
        } else {
          const out = apiCreateCustomer_(payload, session);
          const realId = out.customer ? out.customer.id : '';
          if (realId) {
            if (origId && origId !== realId) tempCustomerIdMap[origId] = realId;
            if (it.clientTxId && it.clientTxId !== realId) tempCustomerIdMap[it.clientTxId] = realId;
          }
          markTxSynced_(it.clientTxId, session.id, 'CUSTOMERS', realId);
          results.push({ clientTxId: it.clientTxId, status: 'SYNCED', mappedId: realId });
        }
      } else if (it.action === 'PURCHASE') {
        if (it.clientTxId && isTxSynced_(it.clientTxId)) {
          results.push({ clientTxId: it.clientTxId, status: 'DUPLICATE' });
        } else {
          payload.allowFallbackSupplier = true;
          const out = apiCreatePurchase_(payload, session);
          markTxSynced_(it.clientTxId, session.id, 'PURCHASES', out.purchase ? out.purchase.id : '');
          results.push({ clientTxId: it.clientTxId, status: 'SYNCED', mappedId: out.purchase ? out.purchase.id : '' });
        }
      } else if (it.action === 'SALE') {
        const out = apiCreateSale_(payload, session);
        results.push({ clientTxId: it.clientTxId, status: out.duplicate ? 'DUPLICATE' : 'SYNCED', mappedId: out.sale ? out.sale.id : '' });
      } else if (it.action === 'EXPENSE') {
        const out = apiCreateExpense_(payload, session);
        results.push({ clientTxId: it.clientTxId, status: out.duplicate ? 'DUPLICATE' : 'SYNCED' });
      } else if (it.action === 'DUE_PAYMENT') {
        const out = apiRecordDuePayment_(payload, session);
        results.push({ clientTxId: it.clientTxId, status: out.duplicate ? 'DUPLICATE' : 'SYNCED' });
      } else if (it.action === 'SUPPLIER_PAYMENT') {
        if (it.clientTxId && isTxSynced_(it.clientTxId)) {
          results.push({ clientTxId: it.clientTxId, status: 'DUPLICATE' });
        } else {
          payload.allowFallbackSupplier = true;
          const out = apiRecordSupplierPayment_(payload, session);
          markTxSynced_(it.clientTxId, session.id, 'SUPPLIERS', out.payment ? out.payment.id : '');
          results.push({ clientTxId: it.clientTxId, status: 'SYNCED' });
        }
      } else if (it.action === 'PRODUCT_DELETE') {
        if (it.clientTxId && isTxSynced_(it.clientTxId)) {
          results.push({ clientTxId: it.clientTxId, status: 'DUPLICATE' });
        } else {
          const mapped = tempProductIdMap[payload.id] || payload.id;
          try { apiSoftDelete_('Products', mapped, session); } catch (e) {}
          markTxSynced_(it.clientTxId, session.id, 'PRODUCTS', mapped || '');
          results.push({ clientTxId: it.clientTxId, status: 'SYNCED' });
        }
      } else if (it.action === 'CASHBOX_OPEN') {
        if (it.clientTxId && isTxSynced_(it.clientTxId)) {
          results.push({ clientTxId: it.clientTxId, status: 'DUPLICATE' });
        } else {
          apiOpenCashbox_(payload, session);
          markTxSynced_(it.clientTxId, session.id, 'CASHBOX', 'OPEN');
          results.push({ clientTxId: it.clientTxId, status: 'SYNCED' });
        }
      } else if (it.action === 'CASHBOX_TX') {
        if (it.clientTxId && isTxSynced_(it.clientTxId)) {
          results.push({ clientTxId: it.clientTxId, status: 'DUPLICATE' });
        } else {
          apiManualCashTx_(payload, session);
          markTxSynced_(it.clientTxId, session.id, 'CASHBOX', payload.type || 'TX');
          results.push({ clientTxId: it.clientTxId, status: 'SYNCED' });
        }
      } else if (it.action === 'CASHBOX_CLOSE') {
        if (it.clientTxId && isTxSynced_(it.clientTxId)) {
          results.push({ clientTxId: it.clientTxId, status: 'DUPLICATE' });
        } else {
          apiCloseCashbox_(payload, session);
          markTxSynced_(it.clientTxId, session.id, 'CASHBOX', 'CLOSE');
          results.push({ clientTxId: it.clientTxId, status: 'SYNCED' });
        }
      } else if (it.action === 'SETTINGS') {
        if (it.clientTxId && isTxSynced_(it.clientTxId)) {
          results.push({ clientTxId: it.clientTxId, status: 'DUPLICATE' });
        } else {
          delete payload.clientTxId;
          apiSaveSettings_(payload, session);
          markTxSynced_(it.clientTxId, session.id, 'SETTINGS', 'SHOP:' + session.id);
          results.push({ clientTxId: it.clientTxId, status: 'SYNCED' });
        }
      } else {
        results.push({ clientTxId: it.clientTxId, status: 'ERROR', error: 'Unsupported sync action: ' + it.action });
      }
    } catch (err) {
      results.push({ clientTxId: it.clientTxId, status: 'ERROR', error: err.message });
    }
  });
  return { ok: true, results: results };
}

function apiCreateDriveBackup_(type, createdBy) {
  try {
    const ss = getSS_();
    SpreadsheetApp.flush();
    const folders = DriveApp.getFoldersByName(BACKUP_FOLDER_NAME);
    const folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(BACKUP_FOLDER_NAME);
    const stamp = Utilities.formatDate(new Date(), APP_TZ, 'yyyy-MM-dd_HHmm');
    const baseName = 'SmartShop_' + type + '_' + stamp;

    let file = null;
    let filename = baseName + '.xlsx';
    let format = 'XLSX';
    let fallbackReason = '';

    // 1. Export real XLSX via Google Sheets export endpoint (avoids ss.getAs PDF bug)
    try {
      const exportUrl = 'https://docs.google.com/spreadsheets/d/' + encodeURIComponent(ss.getId()) + '/export?format=xlsx';
      const resp = UrlFetchApp.fetch(exportUrl, {
        headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
        muteHttpExceptions: true
      });
      const code = resp.getResponseCode();
      const blob = resp.getBlob();
      const ctype = String(blob.getContentType() || '').toLowerCase();
      if (code === 200 && ctype.indexOf('text/html') === -1 && ctype.indexOf('application/pdf') === -1 && blob.getBytes().length > 0) {
        blob.setName(filename).setContentType('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        file = folder.createFile(blob);
      } else {
        fallbackReason = 'HTTP ' + code + (ctype ? ' (' + ctype + ')' : '');
      }
    } catch (exportErr) {
      fallbackReason = exportErr && exportErr.message ? exportErr.message : 'XLSX export unavailable';
    }

    // 2. Fallback: native Google Sheet copy (zero conversion errors, preserves all sheets)
    if (!file) {
      format = 'GSHEET';
      filename = baseName + ' (Google Sheet)';
      file = DriveApp.getFileById(ss.getId()).makeCopy(filename, folder);
    }

    const rec = {
      id: uid_('BKP'),
      driveFileId: file.getId(),
      filename: filename,
      type: type,
      sizeBytes: file.getSize(),
      status: 'SUCCESS',
      createdBy: createdBy || 'TRIGGER',
      createdAt: dhakaNow_().iso
    };
    appendRow_('BackupHistory', rec);
    const note = fallbackReason ? (filename + ' [Google Sheet copy — ' + fallbackReason + ']') : filename;
    notify_('BACKUP', 'SUCCESS', 'Drive Backup Completed', note, 'ADMIN', '');
    return { ok: true, backup: Object.assign({}, rec, { format: format, note: fallbackReason || '' }) };
  } catch (err) {
    notify_('BACKUP', 'ERROR', 'Drive Backup Failed', err.message, 'ADMIN', '');
    return { ok: false, error: err.message };
  }
}

function installDailyBackupTrigger() {
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (t.getHandlerFunction() === 'runScheduledBackup') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('runScheduledBackup').timeBased().everyDays(1).atHour(23).create();
  return { ok: true };
}

function runScheduledBackup() {
  apiCreateDriveBackup_('AUTO', 'SYSTEM_TRIGGER');
}

// ============================================================================
// STRICTLY ISOLATED PER-USER JSON EXPORT & IMPORT
// ============================================================================
function apiExportMyData_(scope) {
  if (scope.viewAll) throw new Error('Select a specific user workspace before exporting.');
  const ownerId = scope.id;
  const mine = function(rows, allowDeleted) {
    return rows.filter(function(r) {
      if (!allowDeleted && isTrue_(r.isDeleted)) return false;
      return recordOwnerId_(r.ownerUserId) === ownerId;
    });
  };
  const sales = mine(getRows_('Sales')).map(function(s) {
    let items = [];
    try { items = JSON.parse(s.itemsJson || '[]'); } catch (e) {}
    return Object.assign({}, s, { items: items });
  });
  const purchases = mine(getRows_('Purchases')).map(function(p) {
    let items = [];
    try { items = JSON.parse(p.itemsJson || '[]'); } catch (e) {}
    return Object.assign({}, p, { items: items });
  });
  const payload = {
    format: 'SMART_SHOP_PRO_USER_BACKUP_V1',
    exportedAt: dhakaNow_().iso,
    ownerName: scope.fullName,
    settings: getUserSettingsMap_(ownerId),
    categories: getRows_('Categories').filter(function(c) { return !c.ownerUserId || recordOwnerId_(c.ownerUserId) === ownerId; }),
    products: mine(getRows_('Products')),
    customers: mine(getRows_('Customers')),
    suppliers: mine(getRows_('Suppliers')),
    sales: sales,
    purchases: purchases,
    expenses: mine(getRows_('Expenses')),
    duePayments: mine(getRows_('DuePayments'), true),
    supplierPayments: mine(getRows_('SupplierPayments'), true),
    cashbox: mine(getRows_('Cashbox'), true),
    cashTransactions: mine(getRows_('CashTransactions'), true),
  };
  audit_(scope, 'EXPORT', 'BACKUP', ownerId, 'User exported JSON backup', 'SUCCESS');
  return { ok: true, backup: payload };
}

function apiImportMyData_(data, scope) {
  if (scope.viewAll) throw new Error('Select a specific user workspace before importing.');
  const incoming = (data && data.backup && typeof data.backup === 'object') ? data.backup : (data && data.data ? data.data : data);
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) throw new Error('Invalid backup JSON format.');
  return withLock_(function() {
    const ownerId = scope.id;
    const ownerName = scope.fullName;
    const now = dhakaNow_();
    const safeDate = function(v) {
      const s = clean_(v, 20).slice(0, 10);
      return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : now.date;
    };
    const arr = function(k) { return Array.isArray(incoming[k]) ? incoming[k].slice(0, 3000) : []; };
    let totalImported = 0;

    if (incoming.settings && typeof incoming.settings === 'object') {
      apiSaveSettings_(incoming.settings, scope);
      totalImported++;
    }

    const existingProdIds = {};
    getRows_('Products').forEach(function(x) { if (recordOwnerId_(x.ownerUserId) === ownerId) existingProdIds[x.id] = true; });
    arr('products').forEach(function(r) {
      const name = clean_(r.name, 140); if (!name) return;
      const id = clean_(r.id, 80) || uid_('PRD');
      if (existingProdIds[id]) return;
      appendRow_('Products', {
        id: id, name: name, sku: clean_(r.sku, 50) || ('SKU-' + Math.floor(1000 + Math.random() * 9000)),
        barcode: clean_(r.barcode, 40), barcodeFormat: r.barcodeFormat === 'CODE128' ? 'CODE128' : 'EAN13',
        categoryId: clean_(r.categoryId, 80), categoryName: clean_(r.categoryName, 80) || 'General',
        unit: clean_(r.unit, 20) || 'pcs', purchasePrice: Math.max(0, num_(r.purchasePrice)),
        sellingPrice: Math.max(0, num_(r.sellingPrice)), stockQty: num_(r.stockQty),
        minStockLevel: Math.max(0, num_(r.minStockLevel || 5)), notes: clean_(r.notes, 250),
        isDeleted: false, ownerUserId: ownerId, ownerName: ownerName, createdAt: now.iso, updatedAt: now.iso
      });
      existingProdIds[id] = true; totalImported++;
    });

    const existingCusIds = {};
    getRows_('Customers').forEach(function(x) { if (recordOwnerId_(x.ownerUserId) === ownerId) existingCusIds[x.id] = true; });
    arr('customers').forEach(function(r) {
      const name = clean_(r.name, 120); if (!name) return;
      const id = clean_(r.id, 80) || uid_('CUS');
      if (existingCusIds[id]) return;
      appendRow_('Customers', {
        id: id, customerCode: clean_(r.customerCode, 30) || ('C-' + Math.floor(1000 + Math.random() * 9000)),
        name: name, mobile: clean_(r.mobile, 30), address: clean_(r.address, 250), notes: clean_(r.notes, 250),
        totalSales: Math.max(0, num_(r.totalSales)), totalPaid: Math.max(0, num_(r.totalPaid)), totalDue: Math.max(0, num_(r.totalDue)),
        isDeleted: false, ownerUserId: ownerId, createdAt: now.iso, updatedAt: now.iso
      });
      existingCusIds[id] = true; totalImported++;
    });

    const existingSupIds = {};
    getRows_('Suppliers').forEach(function(x) { if (recordOwnerId_(x.ownerUserId) === ownerId) existingSupIds[x.id] = true; });
    arr('suppliers').forEach(function(r) {
      const name = clean_(r.name, 120); if (!name) return;
      const id = clean_(r.id, 80) || uid_('SUP');
      if (existingSupIds[id]) return;
      appendRow_('Suppliers', {
        id: id, supplierCode: clean_(r.supplierCode, 30) || ('S-' + Math.floor(1000 + Math.random() * 9000)),
        name: name, businessName: clean_(r.businessName, 120), mobile: clean_(r.mobile, 30), address: clean_(r.address, 250), notes: clean_(r.notes, 250),
        totalPurchases: Math.max(0, num_(r.totalPurchases)), totalPaid: Math.max(0, num_(r.totalPaid)), totalDue: Math.max(0, num_(r.totalDue)),
        isDeleted: false, ownerUserId: ownerId, createdAt: now.iso, updatedAt: now.iso
      });
      existingSupIds[id] = true; totalImported++;
    });

    const existingSaleIds = {};
    getRows_('Sales').forEach(function(x) { if (recordOwnerId_(x.ownerUserId) === ownerId) existingSaleIds[x.id] = true; });
    arr('sales').forEach(function(r) {
      const id = clean_(r.id, 80) || uid_('SAL');
      if (existingSaleIds[id]) return;
      const gt = Math.max(0, num_(r.grandTotal)), paid = Math.min(gt, Math.max(0, num_(r.paidAmount)));
      const itemsJson = Array.isArray(r.items) ? JSON.stringify(r.items) : (typeof r.itemsJson === 'string' ? r.itemsJson : '[]');
      appendRow_('Sales', {
        id: id, invoiceNo: clean_(r.invoiceNo, 50) || nextInv_('SAL'), clientTxId: clean_(r.clientTxId, 100),
        customerId: clean_(r.customerId, 80) || 'WALK_IN', customerName: clean_(r.customerName, 120),
        customerMobile: clean_(r.customerMobile, 30), subtotal: Math.max(0, num_(r.subtotal || gt)),
        discount: Math.max(0, num_(r.discount)), tax: Math.max(0, num_(r.tax)),
        grandTotal: gt, paidAmount: paid, dueAmount: Math.max(0, num_(gt - paid)),
        cogsTotal: Math.max(0, num_(r.cogsTotal)), grossProfit: num_(r.grossProfit),
        paymentMethod: ['CASH', 'MOBILE_BANKING', 'CREDIT'].indexOf(r.paymentMethod) >= 0 ? r.paymentMethod : 'CASH',
        initialPayMethod: clean_(r.initialPayMethod, 20),
        mobileProvider: clean_(r.mobileProvider, 30), mobileTxId: clean_(r.mobileTxId, 80),
        mobileNumber: clean_(r.mobileNumber, 30), notes: clean_(r.notes, 250),
        itemsJson: itemsJson, isDeleted: false, ownerUserId: ownerId, ownerName: ownerName,
        date: safeDate(r.date), time: clean_(r.time, 20) || now.time, createdAt: now.iso, updatedAt: now.iso
      });
      existingSaleIds[id] = true; totalImported++;
    });

    const existingPurIds = {};
    getRows_('Purchases').forEach(function(x) { if (recordOwnerId_(x.ownerUserId) === ownerId) existingPurIds[x.id] = true; });
    arr('purchases').forEach(function(r) {
      const id = clean_(r.id, 80) || uid_('PUR');
      if (existingPurIds[id]) return;
      const tot = Math.max(0, num_(r.totalAmount)), paid = Math.min(tot, Math.max(0, num_(r.paidAmount)));
      const itemsJson = Array.isArray(r.items) ? JSON.stringify(r.items) : (typeof r.itemsJson === 'string' ? r.itemsJson : '[]');
      appendRow_('Purchases', {
        id: id, invoiceNo: clean_(r.invoiceNo, 50) || nextInv_('PUR'), clientTxId: clean_(r.clientTxId, 100),
        supplierId: clean_(r.supplierId, 80), supplierName: clean_(r.supplierName, 120) || 'Supplier',
        totalAmount: tot, paidAmount: paid, dueAmount: Math.max(0, num_(tot - paid)),
        paymentMethod: ['CASH', 'MOBILE_BANKING', 'CREDIT'].indexOf(r.paymentMethod) >= 0 ? r.paymentMethod : 'CASH',
        mobileProvider: clean_(r.mobileProvider, 30), mobileTxId: clean_(r.mobileTxId, 80), notes: clean_(r.notes, 250),
        itemsJson: itemsJson, isDeleted: false, ownerUserId: ownerId, ownerName: ownerName,
        date: safeDate(r.date), time: clean_(r.time, 20) || now.time, createdAt: now.iso, updatedAt: now.iso
      });
      existingPurIds[id] = true; totalImported++;
    });

    const existingExpIds = {};
    getRows_('Expenses').forEach(function(x) { if (recordOwnerId_(x.ownerUserId) === ownerId) existingExpIds[x.id] = true; });
    arr('expenses').forEach(function(r) {
      const id = clean_(r.id, 80) || uid_('EXP');
      const title = clean_(r.title, 120), amt = num_(r.amount);
      if (existingExpIds[id] || !title || amt <= 0) return;
      appendRow_('Expenses', {
        id: id, clientTxId: clean_(r.clientTxId, 100), title: title, category: clean_(r.category, 60) || 'Other',
        amount: amt, paymentMethod: r.paymentMethod === 'MOBILE_BANKING' ? 'MOBILE_BANKING' : 'CASH',
        mobileProvider: clean_(r.mobileProvider, 30), mobileTxId: clean_(r.mobileTxId, 80), description: clean_(r.description, 300),
        isDeleted: false, ownerUserId: ownerId, ownerName: ownerName, date: safeDate(r.date), time: clean_(r.time, 20) || now.time, createdAt: now.iso
      });
      existingExpIds[id] = true; totalImported++;
    });

    getRows_('Customers').filter(function(c) { return recordOwnerId_(c.ownerUserId) === ownerId; }).forEach(function(c) { recalcCustomer_(c.id); });
    getRows_('Suppliers').filter(function(s) { return recordOwnerId_(s.ownerUserId) === ownerId; }).forEach(function(s) { recalcSupplier_(s.id); });
    audit_(scope, 'IMPORT', 'BACKUP', ownerId, 'Imported ' + totalImported + ' records', 'SUCCESS');
    return { ok: true, importedCount: totalImported };
  });
}

// ============================================================================
// ADMIN FULL WEBSITE DATA CONTROL (EXPORT ALL / IMPORT ALL / WIPE / INITIALIZE)
// ============================================================================
function apiSystemInitialize_(token) {
  const usersSheet = getSS_().getSheetByName('Users');
  const activeUsers = usersSheet ? getRows_('Users').filter(function(u) { return !isTrue_(u.isDeleted); }) : [];
  if (activeUsers.length > 0) {
    const authSession = requireSession_(token);
    requireAdmin_(authSession);
  }
  const initRes = initializeDatabase();
  return {
    ok: true,
    sheetsCount: initRes.sheetsCreated || Object.keys(SCHEMAS).length,
    needsSetup: activeUsers.length === 0
  };
}

function apiAdminSystemExport_(adminSession) {
  const sheets = {};
  Object.keys(SCHEMAS).forEach(function(name) {
    if (name === 'Sessions') return; // Never export live session tokens
    const rows = getRows_(name).map(function(r) {
      const clean = Object.assign({}, r);
      delete clean._rowIndex;
      return clean;
    });
    sheets[name] = rows;
  });
  audit_(adminSession, 'SYSTEM_EXPORT', 'BACKUP', 'ALL', 'Full website export (' + Object.keys(sheets).length + ' sheets)', 'SUCCESS');
  return {
    ok: true,
    format: 'SMART_SHOP_PRO_FULL_SYSTEM_V1',
    exportedAt: dhakaNow_().iso,
    exportedBy: adminSession.username,
    sheets: sheets
  };
}

function apiAdminSystemImport_(data, adminSession) {
  return withLock_(function() {
    const payload = (data && data.data) ? data.data : data;
    const mode = data && data.mode === 'MERGE' ? 'MERGE' : 'REPLACE';
    if (!payload || typeof payload !== 'object' || !payload.sheets || typeof payload.sheets !== 'object') {
      throw new Error('Invalid full system backup file (missing sheets).');
    }
    // Create automatic safety backup before modifying everything
    try { apiCreateDriveBackup_('PRE_IMPORT', adminSession.username); } catch (e) {}

    const imported = {};
    const currentAdminId = adminSession.id;

    Object.keys(SCHEMAS).forEach(function(name) {
      if (name === 'Sessions') return;
      const incoming = Array.isArray(payload.sheets[name]) ? payload.sheets[name] : null;
      if (!incoming) return;
      const headers = SCHEMAS[name];
      const sh = getSheetOrCreate_(name);
      if (!sh) return;

      if (mode === 'REPLACE') {
        const preservedRows = [];
        if (name === 'Users') {
          // Ensure current Admin stays present so they cannot lock themselves out
          const hasAdmin = incoming.some(function(r) { return String(r.id) === String(currentAdminId); });
          if (!hasAdmin) {
            const cur = getRows_('Users').find(function(u) { return String(u.id) === String(currentAdminId); });
            if (cur) preservedRows.push(cur);
          }
        }
        const lastRow = sh.getLastRow();
        if (lastRow > 1) sh.deleteRows(2, lastRow - 1);
        const allRows = incoming.concat(preservedRows);
        if (allRows.length > 0) {
          const matrix = allRows.map(function(obj) {
            return headers.map(function(h) {
              const v = obj[h];
              return v === undefined || v === null ? '' : v;
            });
          });
          sh.getRange(2, 1, matrix.length, headers.length).setValues(matrix);
        }
        imported[name] = allRows.length;
      } else {
        // MERGE by primary key (first header column)
        const pk = headers[0];
        const existing = getRows_(name);
        const map = {};
        existing.forEach(function(r) { map[String(r[pk])] = true; });
        const toAdd = incoming.filter(function(r) { return r && r[pk] !== undefined && !map[String(r[pk])]; });
        if (toAdd.length > 0) {
          const matrix = toAdd.map(function(obj) {
            return headers.map(function(h) {
              const v = obj[h];
              return v === undefined || v === null ? '' : v;
            });
          });
          sh.getRange(sh.getLastRow() + 1, 1, matrix.length, headers.length).setValues(matrix);
        }
        imported[name] = toAdd.length;
      }
    });

    audit_(adminSession, 'SYSTEM_IMPORT', 'BACKUP', mode, 'Full website import complete', 'SUCCESS');
    return { ok: true, mode: mode, imported: imported };
  });
}

function apiAdminSystemWipe_(data, adminSession) {
  if (!data || String(data.confirm || '').trim() !== 'DELETE ALL') {
    throw new Error('Confirmation text must be exactly "DELETE ALL".');
  }
  return withLock_(function() {
    // Save safety backup before wiping
    let safetyBackup = null;
    try { safetyBackup = apiCreateDriveBackup_('PRE_WIPE', adminSession.username); } catch (e) {}

    Object.keys(SCHEMAS).forEach(function(name) {
      const sh = getSS_().getSheetByName(name);
      if (sh && sh.getLastRow() > 1) {
        sh.deleteRows(2, sh.getLastRow() - 1);
      }
    });
    return {
      ok: true,
      wiped: true,
      needsSetup: true,
      safetyBackup: safetyBackup
    };
  });
}

