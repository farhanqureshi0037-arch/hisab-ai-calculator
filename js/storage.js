/* HISAB AI — local-only storage modules */

const StorageUtils = (() => {
  const readErrors = new Map();
  const writeErrors = new Map();
  function read(key, fallback, valid) {
    try {
      const raw = localStorage.getItem(key);
      const value = raw === null ? fallback : JSON.parse(raw);
      if (!valid(value)) throw new Error('Stored data has an unexpected format.');
      readErrors.delete(key);
      return value;
    } catch (error) {
      readErrors.set(key, error?.message || 'Stored data could not be read.');
      return fallback;
    }
  }
  function readArray(key) { return read(key, [], Array.isArray); }
  function readObject(key, fallback = {}) { return read(key, fallback, value => value && typeof value === 'object' && !Array.isArray(value)); }
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); writeErrors.delete(key); return true; }
    catch (error) { writeErrors.set(key, error?.message || 'Stored data could not be saved.'); return false; }
  }
  function hasReadError(key) { return readErrors.has(key); }
  function getErrors() { return [...readErrors.entries(), ...writeErrors.entries()].map(([key, message]) => `${key}: ${message}`); }
  function id(prefix = 'id') { const random = globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2); return `${prefix}-${Date.now()}-${random}`; }
  return { readArray, readObject, write, id, hasReadError, getErrors };
})();

const History = (() => {
  const KEY = 'hisabai_history';
  function clean(entry) { if (!entry || typeof entry !== 'object') return null; return { id: String(entry.id || StorageUtils.id('calc')), expression: String(entry.expression || '').slice(0, 240), result: String(entry.result ?? '').slice(0, 120), timestamp: entry.timestamp || new Date().toISOString() }; }
  function getAll() { return StorageUtils.readArray(KEY).map(clean).filter(entry => entry && entry.expression); }
  function add(expression, result) { const all = getAll(); if (StorageUtils.hasReadError(KEY)) return null; const entry = clean({ id: StorageUtils.id('calc'), expression, result, timestamp: new Date().toISOString() }); all.unshift(entry); return StorageUtils.write(KEY, all.slice(0, 300)) ? entry : null; }
  function remove(id) { const all = getAll(); return !StorageUtils.hasReadError(KEY) && StorageUtils.write(KEY, all.filter(entry => entry.id !== id)); }
  function clearAll() { getAll(); return !StorageUtils.hasReadError(KEY) && StorageUtils.write(KEY, []); }
  function replaceAll(items) { getAll(); if (StorageUtils.hasReadError(KEY)) return false; const cleanItems = Array.isArray(items) ? items.map(clean).filter(entry => entry && entry.expression) : []; return StorageUtils.write(KEY, cleanItems.slice(0, 300)); }
  return { getAll, add, remove, clearAll, replaceAll };
})();

const DailyHisab = (() => {
  const KEY = 'hisabai_daily';
  const MAX_RECORD_CENTS = Math.floor(Number.MAX_SAFE_INTEGER / 1000);
  function todayKey(date = new Date()) { const d = typeof date === 'string' && isValidDateKey(date) ? parseLocalDate(date) : new Date(date); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  function isValidDateKey(value) { const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value)); if (!match) return false; const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]); const date = new Date(year, month - 1, day); return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day; }
  function clean(entry) {
    if (!entry || typeof entry !== 'object') return null;
    const rawAmount = Number(entry.amount); const cents = Math.round((rawAmount + Number.EPSILON) * 100); if (!Number.isFinite(rawAmount) || rawAmount <= 0 || cents <= 0 || cents > MAX_RECORD_CENTS || !Number.isSafeInteger(cents)) return null;
    const type = entry.type === 'income' ? 'income' : entry.type === 'expense' ? 'expense' : null; if (!type || !isValidDateKey(entry.date)) return null;
    return { id: String(entry.id || StorageUtils.id('money')), type, amount: cents / 100, description: String(entry.description || (type === 'income' ? 'Income' : 'Expense')).trim().slice(0, 120), date: String(entry.date), timestamp: entry.timestamp || new Date().toISOString() };
  }
  function getAll() { return StorageUtils.readArray(KEY).map(clean).filter(Boolean); }
  function add(type, amount, description, date) { const entry = clean({ id: StorageUtils.id('money'), type, amount, description, date: date || todayKey(), timestamp: new Date().toISOString() }); if (!entry) return null; const all = getAll(); if (StorageUtils.hasReadError(KEY)) return null; all.unshift(entry); return StorageUtils.write(KEY, all.slice(0, 1000)) ? entry : null; }
  function remove(id) { const all = getAll(); return !StorageUtils.hasReadError(KEY) && StorageUtils.write(KEY, all.filter(entry => entry.id !== id)); }
  function clearAll() { getAll(); return !StorageUtils.hasReadError(KEY) && StorageUtils.write(KEY, []); }
  function parseLocalDate(value) { const [year, month, day] = String(value).split('-').map(Number); return new Date(year, month - 1, day); }
  function getSummary(dateFilter = 'all') {
    let records = getAll(); const today = new Date(); const todayValue = todayKey(today);
    if (dateFilter === 'today') records = records.filter(record => record.date === todayValue);
    else if (dateFilter === 'week') { const weekStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6); records = records.filter(record => parseLocalDate(record.date) >= weekStart && record.date <= todayValue); }
    else if (dateFilter === 'month') records = records.filter(record => record.date.startsWith(todayValue.slice(0, 7)) && record.date <= todayValue);
    const totalIncomeCents = records.filter(record => record.type === 'income').reduce((sum, record) => sum + Math.round(record.amount * 100), 0);
    const totalExpenseCents = records.filter(record => record.type === 'expense').reduce((sum, record) => sum + Math.round(record.amount * 100), 0);
    return { totalIncome: totalIncomeCents / 100, totalExpense: totalExpenseCents / 100, balance: (totalIncomeCents - totalExpenseCents) / 100, records };
  }
  function replaceAll(items) { getAll(); if (StorageUtils.hasReadError(KEY)) return false; const cleanItems = Array.isArray(items) ? items.map(clean).filter(Boolean) : []; return StorageUtils.write(KEY, cleanItems.slice(0, 1000)); }
  return { getAll, add, remove, clearAll, getSummary, replaceAll, todayKey, isValidDateKey };
})();

const Settings = (() => {
  const KEY = 'hisabai_settings'; const DEFAULTS = { theme: 'light', language: 'hi-IN', muted: false, volume: 0.9, rate: 0.95, pitch: 1 };
  function get(key) { const merged = { ...DEFAULTS, ...StorageUtils.readObject(KEY) }; return key ? merged[key] : merged; }
  function set(key, value) { const settings = StorageUtils.readObject(KEY); if (StorageUtils.hasReadError(KEY)) return false; return StorageUtils.write(KEY, { ...settings, [key]: value }); }
  function reset() { StorageUtils.readObject(KEY); return !StorageUtils.hasReadError(KEY) && StorageUtils.write(KEY, { ...DEFAULTS }); }
  function replace(values) { StorageUtils.readObject(KEY); return !StorageUtils.hasReadError(KEY) && StorageUtils.write(KEY, { ...DEFAULTS, ...(values && typeof values === 'object' ? values : {}) }); }
  return { get, set, reset, replace, DEFAULTS };
})();
