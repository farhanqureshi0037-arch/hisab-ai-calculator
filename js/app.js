/* HISAB AI — app controller */

let currentFilter = 'all';
let deferredInstallPrompt = null;
let chatHistory = [];
let chatBusy = false;
let realAIConfigured = false;
const isIOSDevice = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandaloneApp = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;

window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); deferredInstallPrompt = event; updateInstallButton(true); });
window.addEventListener('appinstalled', () => { deferredInstallPrompt = null; updateInstallButton(false); showToast('HISAB AI install ho gaya.'); });

document.addEventListener('DOMContentLoaded', () => {
  applySettings(); buildLangOptions(); I18n.apply(Settings.get('language')); setTodayDate(); Calculator.updateDisplay(); renderDashboardPage(); renderHistPage(); renderHisabPage('all'); renderReportsPage(); setupModalEvents();
  const requestedPage = location.hash.replace('#', '');
  navTo(['dashboard', 'chat', 'voice', 'calc', 'hisab', 'hist', 'reports', 'more'].includes(requestedPage) ? requestedPage : 'dashboard', false);
  updateInstallButton(Boolean(deferredInstallPrompt));
  checkRealAIStatus();
  if (!VoiceEngine.isSupported()) document.getElementById('noVoiceMsg')?.removeAttribute('hidden');
  if (StorageUtils.getErrors().length) showToast('Saved data could not be read or written. Do not reset or restore until you export a safe backup.');
  window.speechSynthesis?.getVoices();
});

function applySettings() {
  const settings = Settings.get();
  document.documentElement.setAttribute('data-theme', settings.theme === 'dark' ? 'dark' : 'light'); updateThemeBtn(settings.theme);
  VoiceEngine.setLanguage(settings.language); VoiceEngine.setMuted(settings.muted); VoiceEngine.setVolume(settings.volume); updateMuteBtn(settings.muted);
  const slider = document.getElementById('volSlider'); if (slider) { slider.value = settings.volume; syncSlider(slider); }
}

function navTo(name, updateHash = true) {
  document.querySelectorAll('.page').forEach(page => page.classList.remove('active')); document.querySelectorAll('.ni').forEach(item => item.classList.remove('on'));
  document.querySelectorAll('.sidebar-nav-link').forEach(item => item.classList.toggle('on', item.dataset.page === name));
  document.getElementById(`pg-${name}`)?.classList.add('active'); document.getElementById(`ni-${name}`)?.classList.add('on');
  if (updateHash && history.replaceState) history.replaceState(null, '', `#${name}`);
  if (name === 'dashboard') renderDashboardPage(); if (name === 'hist') renderHistPage(); if (name === 'hisab') renderHisabPage(currentFilter); if (name === 'reports') renderReportsPage();
}

function toggleTheme() { const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'; if (!Settings.set('theme', next)) { showToast('Settings save nahi ho paayi. Storage check karein.'); return; } document.documentElement.setAttribute('data-theme', next); updateThemeBtn(next); showToast(next === 'dark' ? 'Dark mode on' : 'Light mode on'); }
function updateThemeBtn(theme) { const button = document.getElementById('themeBtn'); if (button) button.textContent = theme === 'dark' ? 'Light' : 'Dark'; }
function buildLangOptions() { const select = document.getElementById('langSelect'); if (!select) return; const testedMathLocales = new Set(['hi-IN', 'en-IN', 'en-US']); select.innerHTML = Object.entries(VoiceEngine.getLangMap()).map(([code, info]) => `<option value="${code}">${info.label} · ${info.name}${testedMathLocales.has(code) ? ' · math tested' : ' · speech locale only'}</option>`).join(''); const language = Settings.get('language'); select.value = VoiceEngine.getLangMap()[language] ? language : 'hi-IN'; }
function onLangChange(value) { if (!VoiceEngine.getLangMap()[value]) { showToast('This speech language is not available.'); buildLangOptions(); return; } if (!Settings.set('language', value)) { showToast('Language save nahi ho paayi. Storage check karein.'); buildLangOptions(); return; } VoiceEngine.setLanguage(value); I18n.apply(value); updateMuteBtn(Settings.get('muted')); showToast(`Language: ${VoiceEngine.getLangMap()[value]?.name || value}`); }

function handleVoiceCommand(text) {
  const value = String(text || '').toLowerCase();
  const respond = message => { showToast(message); VoiceEngine.speakText(message, Settings.get('language')); };
  if (/chat|चैट|conversation|बात/.test(value) && /open|खोल|दिख|start|शुरू/.test(value)) { navTo('chat'); respond('AI Chat open kar diya hai.'); return true; }
  if (/history|इतिहास|हिस्ट्री/.test(value) && /open|खोल|दिख/.test(value)) { navTo('hist'); respond('History open kar di hai.'); return true; }
  if (/backup|बैकअप/.test(value) && /show|open|दिख|backup plan/.test(value)) { navTo('more'); respond('Backup section open kar diya hai.'); return true; }
  if (/calculator|कैलकुलेटर|calc/.test(value) && /open|खोल|दिख/.test(value)) { navTo('calc'); respond('Calculator open kar diya hai.'); return true; }
  if (/dark mode|डार्क मोड|अंधेरा/.test(value)) { if (document.documentElement.getAttribute('data-theme') !== 'dark') toggleTheme(); respond('Dark mode on kar diya hai.'); return true; }
  if (/light mode|लाइट मोड|उजाला/.test(value)) { if (document.documentElement.getAttribute('data-theme') === 'dark') toggleTheme(); respond('Light mode on kar diya hai.'); return true; }
  if (/daily hisab|दैनिक हिसाब|hisab open/.test(value)) { navTo('hisab'); respond('Daily Hisab open kar diya hai.'); return true; }
  return false;
}

function toggleMic() { if (VoiceEngine.getIsListening()) return VoiceEngine.stopListening(); VoiceEngine.prepareSpeech(); VoiceEngine.startListening(() => {}, message => showToast(message)); }
function toggleChatMic() { if (VoiceEngine.getIsListening()) return VoiceEngine.stopListening(); VoiceEngine.prepareSpeech(); VoiceEngine.startListening((result, text) => { if (!text || result?.command) return; appendChatMessage(text, 'user'); if (result?.conversation) { appendChatMessage(result.conversation, 'assistant'); return; } if (result?.formattedResult) { appendChatMessage(result.explanation || `Answer is ${result.formattedResult}.`, 'assistant'); return; } const input = document.getElementById('chatInput'); if (input) input.value = text; sendChatMessage(null, true); }, message => showToast(message), { speak: false, silentErrors: true }); }
function trySample(phrase) { document.getElementById('vsHeard').textContent = `“${phrase}”`; VoiceEngine.processVoiceInput(phrase); }
function submitVoiceText(event) { event?.preventDefault(); const input = document.getElementById('voiceTextInput'); const text = input?.value.trim(); if (!text) { showToast('Pehle apna sawal type karein.'); input?.focus(); return; } VoiceEngine.processVoiceInput(text); }
function appendChatMessage(text, role = 'assistant') { const list = document.getElementById('chatMessages'); if (!list) return null; const item = document.createElement('div'); item.className = `chat-message ${role}`; const avatar = document.createElement('div'); avatar.className = 'chat-avatar'; avatar.textContent = role === 'user' ? 'You' : 'H'; const bubble = document.createElement('div'); bubble.className = 'chat-bubble'; bubble.textContent = text; item.append(avatar, bubble); list.appendChild(item); list.scrollTop = list.scrollHeight; return bubble; }
function chatReply(text) { const parsed = VoiceEngine.parseVoiceMath(text); if (parsed && !parsed.error && Number.isFinite(parsed.result)) { const formatted = Calculator.formatNumber(Number(parsed.result.toFixed(10))); return parsed.explanation || `Answer is ${formatted}.`; } return null; }
function setAIStatus(online, label) { const text = document.getElementById('aiStatusText'); const note = document.getElementById('aiStatusNote'); const dot = document.getElementById('aiStatusDot'); if (text) text.textContent = `HISAB AI assistant · ${label}`; if (note) note.textContent = online ? 'Optional online AI' : 'Local calculator · no AI connected'; if (dot) dot.style.background = online ? 'var(--accent)' : 'var(--warning)'; }
async function checkRealAIStatus() { try { const response = await fetch('/api/ai-status', { headers: { accept: 'application/json' } }); if (!response.ok) throw new Error('offline'); const data = await response.json(); realAIConfigured = Boolean(data.configured); setAIStatus(realAIConfigured, realAIConfigured ? 'AI configured' : 'Local mode'); return realAIConfigured; } catch { realAIConfigured = false; setAIStatus(false, 'Local mode'); return false; } }
async function requestRealAI(text) { const messages = [...chatHistory, { role: 'user', content: text }].slice(-12); const response = await fetch('/api/ai-chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages }) }); if (!response.ok) throw new Error('ai_unavailable'); const data = await response.json(); if (!data.answer) throw new Error('empty_answer'); chatHistory = [...messages, { role: 'assistant', content: data.answer }].slice(-12); return data.answer; }
async function sendChatMessage(event, userAlreadyShown = false) { event?.preventDefault(); const input = document.getElementById('chatInput'); const text = input?.value.trim(); if (!text) { input?.focus(); return; } if (chatBusy) { showToast('Please wait for the current answer to finish.'); return; } if (!userAlreadyShown) appendChatMessage(text, 'user'); input.value = ''; const pending = appendChatMessage('Checking optional AI…', 'assistant'); chatBusy = true; const submit = document.querySelector('.chat-send'); if (submit) submit.disabled = true; try { if (!realAIConfigured && !await checkRealAIStatus()) throw new Error('ai_not_configured'); const onlineReply = await requestRealAI(text); pending.textContent = onlineReply; VoiceEngine.speakText(onlineReply, Settings.get('language')); setAIStatus(true, 'Real AI ready'); } catch { const localReply = chatReply(text); pending.textContent = localReply || 'Real AI is unavailable or not configured. No AI response was generated. Supported calculations still work in Calculator and Voice Calculator.'; if (localReply) VoiceEngine.speakText(localReply, Settings.get('language')); setAIStatus(false, 'Local calculator mode'); } finally { chatBusy = false; if (submit) submit.disabled = false; } }
function askChatSuggestion(text) { const input = document.getElementById('chatInput'); if (input) { input.value = text; input.focus(); } }
function clearChat() { if (chatBusy) { showToast('Wait for the current response before starting a new chat.'); return; } chatHistory = []; const input = document.getElementById('chatInput'); if (input) { input.value = ''; input.focus(); } const list = document.getElementById('chatMessages'); if (list) list.innerHTML = '<div class="chat-message assistant"><div class="chat-avatar">H</div><div class="chat-bubble"><strong>New chat ready.</strong><br>Apna calculation ya product-price question poochiye.</div></div>'; }
function repeatAnswer() { VoiceEngine.repeatLastAnswer(); }
function testVoice() { VoiceEngine.prepareSpeech(); VoiceEngine.speakText(Settings.get('language').startsWith('hi') ? 'Voice output चालू है' : 'Voice output is working', Settings.get('language')); }
function toggleMute() { const next = !Boolean(Settings.get('muted')); if (!Settings.set('muted', next)) { showToast('Voice setting save nahi ho paayi.'); return; } VoiceEngine.setMuted(next); updateMuteBtn(next); if (next) showToast('Voice OFF hai.'); else if (!VoiceEngine.repeatLastAnswer(true)) showToast('Voice ON hai — ab jawab sunein.'); }
function updateMuteBtn(muted) { const button = document.getElementById('muteBtn'); if (button) { const language = Settings.get('language'); button.textContent = muted ? `${I18n.get(language,'mute')} · Unmute` : I18n.get(language,'mute'); button.title = muted ? 'Voice चालू करने के लिए दबाएँ' : 'Voice बंद करने के लिए दबाएँ'; button.setAttribute('aria-pressed', String(!muted)); } }
function onVolChange(value) { const volume = Number(value); if (!Settings.set('volume', volume)) { showToast('Volume setting save nahi ho paayi.'); return; } VoiceEngine.setVolume(volume); syncSlider(document.getElementById('volSlider')); }
function syncSlider(element) { if (element) { const percent = Number(element.value) * 100; element.style.background = `linear-gradient(to right,var(--brand) 0%,var(--brand) ${percent}%,var(--border) ${percent}%)`; } }

function calcNum(value) { String(value).split('').forEach(digit => Calculator.press(digit)); } function calcOp(value) { Calculator.pressOperator(value); } function calcDot() { Calculator.pressDot(); } function calcPercent() { Calculator.pressPercent(); } function calcSqrt() { Calculator.pressSquareRoot(); } function calcClear() { Calculator.clear(); } function calcBack() { Calculator.backspace(); }
function calcEqual() { const calculation = Calculator.calculate(); if (calculation) { const language = Settings.get('language'); VoiceEngine.speakText(`${language.startsWith('hi') ? 'जवाब है' : 'Answer is'} ${calculation.result}`, language); } }

document.addEventListener('keydown', event => {
  if (!document.getElementById('pg-calc')?.classList.contains('active')) return;
  if (event.key >= '0' && event.key <= '9') Calculator.press(event.key); else if (event.key === '+') Calculator.pressOperator('+'); else if (event.key === '-') Calculator.pressOperator('-'); else if (event.key === '*') Calculator.pressOperator('×'); else if (event.key === '/') { event.preventDefault(); Calculator.pressOperator('÷'); } else if (event.key === '%') Calculator.pressPercent(); else if (event.key === '.') Calculator.pressDot(); else if (event.key === 'Enter' || event.key === '=') calcEqual(); else if (event.key === 'Backspace') Calculator.backspace(); else if (event.key === 'Escape') Calculator.clear();
});

function hisabFilter(filter, button) { currentFilter = filter; document.querySelectorAll('.fc').forEach(item => item.classList.remove('on')); button?.classList.add('on'); renderHisabPage(filter); }
function money(value) { return `₹${Calculator.formatNumber(Number(value.toFixed(2)))}`; }
function renderDashboardPage() {
  const summary = DailyHisab.getSummary('all'); updateSummaryNodes('dash', summary); renderChartInto('dashChart', summary.records);
}
function renderReportsPage() {
  const summary = DailyHisab.getSummary('all'); updateSummaryNodes('report', summary); renderChartInto('reportsChart', summary.records);
}
function updateSummaryNodes(prefix, summary) { setText(`${prefix}Income`, money(summary.totalIncome)); setText(`${prefix}Expense`, money(summary.totalExpense)); setText(`${prefix}Balance`, money(summary.balance)); setText(`${prefix}Savings`, summary.totalIncome > 0 ? `${((summary.balance / summary.totalIncome) * 100).toFixed(1)}%` : '0%'); }
function renderChartInto(id, records) {
  const chart = document.getElementById(id); if (!chart) return; const days = []; const now = new Date();
  for (let i = 6; i >= 0; i -= 1) { const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i); const key = DailyHisab.todayKey(date); const group = records.filter(record => record.date === key); days.push({ key, income: group.filter(r => r.type === 'income').reduce((sum, r) => sum + r.amount, 0), expense: group.filter(r => r.type === 'expense').reduce((sum, r) => sum + r.amount, 0) }); }
  const max = Math.max(1, ...days.flatMap(day => [day.income, day.expense])); chart.innerHTML = days.map(day => `<div class="activity-bar" aria-label="${escapeAttr(day.key)}"><i class="income-bar" style="height:${Math.max(3, day.income / max * 100)}%"></i><i class="expense-bar" style="height:${Math.max(3, day.expense / max * 100)}%"></i></div>`).join('');
}
function renderHisabPage(filter = 'all') {
  const summary = DailyHisab.getSummary(filter); setText('stIncome', money(summary.totalIncome)); setText('stExpense', money(summary.totalExpense)); setText('stBalance', money(summary.balance)); setText('stSavings', summary.totalIncome > 0 ? `${((summary.balance / summary.totalIncome) * 100).toFixed(1)}%` : '0%');
  renderActivityChart(summary.records); renderDashboardPage(); renderReportsPage();
  const list = document.getElementById('hisabList'); if (!list) return;
  list.innerHTML = summary.records.length ? summary.records.map(record => `<div class="rec-item"><div class="rec-ico ${record.type === 'income' ? 'in' : 'out'}">${record.type === 'income' ? 'IN' : 'OUT'}</div><div class="rec-main"><div class="rec-desc">${escapeHtml(record.description)}</div><div class="rec-date">${formatDate(record.date)}</div></div><div class="rec-amt ${record.type === 'income' ? 'in' : 'out'}">${record.type === 'income' ? '+' : '−'}${money(record.amount)}</div><button class="del-btn" data-delete-record="${escapeAttr(record.id)}" aria-label="Delete record">Delete</button></div>`).join('') : '<div class="empty"><div class="empty-ico">DATA</div><div class="empty-txt">Abhi koi record nahi hai.<br>Upar se income ya kharcha add karein.</div></div>';
  list.querySelectorAll('[data-delete-record]').forEach(button => button.addEventListener('click', () => delRecord(button.dataset.deleteRecord)));
}
function renderActivityChart(records) {
  const chart = document.getElementById('activityChart'); if (!chart) return;
  const days = []; const now = new Date();
  for (let i = 6; i >= 0; i -= 1) { const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i); const key = DailyHisab.todayKey(date); const dayRecords = records.filter(record => record.date === key); days.push({ key, income: dayRecords.filter(r => r.type === 'income').reduce((sum, r) => sum + r.amount, 0), expense: dayRecords.filter(r => r.type === 'expense').reduce((sum, r) => sum + r.amount, 0) }); }
  const max = Math.max(1, ...days.flatMap(day => [day.income, day.expense]));
  chart.innerHTML = days.map(day => `<div class=\"activity-bar\" aria-label=\"${escapeAttr(day.key)}\"><i class=\"income-bar\" style=\"height:${Math.max(3, day.income / max * 100)}%\"></i><i class=\"expense-bar\" style=\"height:${Math.max(3, day.expense / max * 100)}%\"></i></div>`).join('');
}

function addRecord() { const type = document.getElementById('hType')?.value; const amount = Number(document.getElementById('hAmt')?.value); const description = document.getElementById('hDesc')?.value.trim() || ''; const date = document.getElementById('hDate')?.value || DailyHisab.todayKey(); if (!['income', 'expense'].includes(type) || !Number.isFinite(amount) || amount <= 0) { showToast('Valid rakam likhein (0 se badi).'); return; } if (!DailyHisab.add(type, amount, description, date)) { showToast('Record save nahi ho saka.'); return; } document.getElementById('hAmt').value = ''; document.getElementById('hDesc').value = ''; showToast(type === 'income' ? 'Income add ho gayi' : 'Expense add ho gaya'); renderHisabPage(currentFilter); }
function delRecord(id) { if (!DailyHisab.remove(id)) { showToast('Record delete nahi ho saka.'); return; } renderHisabPage(currentFilter); showToast('Record delete ho gaya'); }
function clearHisab() { if (confirm('Saare income aur expense records delete karne hain?')) { if (!DailyHisab.clearAll()) { showToast('Hisaab clear nahi ho saka.'); return; } renderHisabPage(currentFilter); showToast('Hisaab clear ho gaya'); } }

function renderHistPage() { const list = document.getElementById('histList'); if (!list) return; const entries = History.getAll(); list.innerHTML = entries.length ? entries.map(entry => `<div class="hist-item"><div class="hist-ico">CALC</div><div class="hist-main"><div class="hist-expr">${escapeHtml(entry.expression)}</div><div class="hist-res">= ${escapeHtml(entry.result)}</div><div class="hist-time">${formatTimestamp(entry.timestamp)}</div></div><button class="del-btn" data-delete-history="${escapeAttr(entry.id)}" aria-label="Delete calculation">Delete</button></div>`).join('') : '<div class="empty"><div class="empty-ico">EMPTY</div><div class="empty-txt">Abhi history khaali hai.<br>Kuch calculate karke dekhein.</div></div>'; list.querySelectorAll('[data-delete-history]').forEach(button => button.addEventListener('click', () => delHist(button.dataset.deleteHistory))); }
function delHist(id) { if (!History.remove(id)) { showToast('History item delete nahi ho saka.'); return; } renderHistPage(); showToast('History item delete ho gaya'); }
function clearHistory() { if (confirm('Poori calculation history delete karni hai?')) { if (!History.clearAll()) { showToast('History clear nahi ho paayi.'); return; } renderHistPage(); showToast('History clear ho gayi'); } }

function createBackupPayload() { return { app: 'HISAB AI', version: 3, exportedAt: new Date().toISOString(), hisab: DailyHisab.getAll(), history: History.getAll(), settings: Settings.get() }; }
function downloadBackupPayload(payload, filename) { try { const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }); const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = filename; document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); return true; } catch { return false; } }
function exportBackup() { if (StorageUtils.getErrors().length) { showToast('Saved data could not be read safely. Fix storage access before exporting.'); return; } if (!downloadBackupPayload(createBackupPayload(), `hisab-ai-backup-${DailyHisab.todayKey()}.json`)) { showToast('Backup could not be downloaded in this browser.'); return; } showToast('Backup download started'); }
function triggerImport() { document.getElementById('backupFile')?.click(); }
function isValidTimestamp(value) { return typeof value === 'string' && Number.isFinite(Date.parse(value)); }
function validateBackupPayload(payload) {
  if (!payload || payload.app !== 'HISAB AI' || (payload.version !== undefined && (!Number.isInteger(payload.version) || payload.version < 1 || payload.version > 3)) || !Array.isArray(payload.hisab) || payload.hisab.length > 1000 || !Array.isArray(payload.history) || payload.history.length > 300) return false;
  const validHistory = payload.history.every(item => item && typeof item === 'object' && typeof item.expression === 'string' && item.expression.trim() && item.expression.length <= 240 && String(item.result ?? '').length <= 120 && isValidTimestamp(item.timestamp));
  const validHisab = payload.hisab.every(item => item && typeof item === 'object' && (item.type === 'income' || item.type === 'expense') && Number.isFinite(Number(item.amount)) && Number(item.amount) > 0 && typeof item.description === 'string' && item.description.length <= 120 && DailyHisab.isValidDateKey(item.date) && isValidTimestamp(item.timestamp));
  if (!validHistory || !validHisab) return false;
  if (payload.settings !== undefined && (!payload.settings || typeof payload.settings !== 'object' || Array.isArray(payload.settings) || (payload.settings.theme !== undefined && !['light', 'dark'].includes(payload.settings.theme)) || (payload.settings.language !== undefined && !VoiceEngine.getLangMap()[payload.settings.language]) || (payload.settings.muted !== undefined && typeof payload.settings.muted !== 'boolean') || (payload.settings.volume !== undefined && (!Number.isFinite(Number(payload.settings.volume)) || Number(payload.settings.volume) < 0 || Number(payload.settings.volume) > 1)) || (payload.settings.rate !== undefined && (!Number.isFinite(Number(payload.settings.rate)) || Number(payload.settings.rate) < 0.1 || Number(payload.settings.rate) > 10)) || (payload.settings.pitch !== undefined && (!Number.isFinite(Number(payload.settings.pitch)) || Number(payload.settings.pitch) < 0 || Number(payload.settings.pitch) > 2)))) return false;
  return true;
}
function importBackupFile(input) {
  const file = input?.files?.[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) { input.value = ''; showToast('Backup file is too large (maximum 5 MB).'); return; }
  if (StorageUtils.getErrors().length) { input.value = ''; showToast('Current saved data has a storage error. Export or recover it before restoring.'); return; }
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const payload = JSON.parse(reader.result);
      if (!validateBackupPayload(payload)) throw new Error('invalid');
      if (!confirm('This restore replaces local records and settings. A safety backup will be downloaded first. Continue?')) { input.value = ''; return; }
      const previous = createBackupPayload();
      if (!downloadBackupPayload(previous, `hisab-ai-pre-restore-${DailyHisab.todayKey()}.json`)) throw new Error('backup');
      const savedHistory = History.replaceAll(payload.history);
      const savedHisab = DailyHisab.replaceAll(payload.hisab);
      const savedSettings = payload.settings ? Settings.replace(payload.settings) : true;
      if (!savedHistory || !savedHisab || !savedSettings) {
        const historyRestored = History.replaceAll(previous.history);
        const hisabRestored = DailyHisab.replaceAll(previous.hisab);
        const settingsRestored = Settings.replace(previous.settings);
        const rolledBack = historyRestored && hisabRestored && settingsRestored;
        throw new Error(rolledBack ? 'storage' : 'rollback');
      }
      applySettings(); buildLangOptions(); renderDashboardPage(); renderHistPage(); renderHisabPage(currentFilter); renderReportsPage();
      showToast('Backup restored. A safety copy was downloaded first.');
    } catch (error) {
      const messages = { backup: 'Safety backup could not be created; current data was not changed.', storage: 'Restore failed. Current data was rolled back; check device storage.', rollback: 'Restore and rollback failed. Use the downloaded pre-restore safety backup to recover data.', invalid: 'This is not a valid supported HISAB AI backup.' };
      showToast(messages[error.message] || 'Backup file could not be restored.');
    } finally { input.value = ''; }
  };
  reader.onerror = () => { input.value = ''; showToast('Backup could not be read.'); };
  reader.readAsText(file);
}
function resetAllData() {
  if (StorageUtils.getErrors().length) { showToast('Saved data has a storage error. Reset is disabled to protect it.'); return; }
  if (!confirm('Reset all records, history and settings? A safety backup will be downloaded first.')) return;
  const previous = createBackupPayload();
  if (!downloadBackupPayload(previous, `hisab-ai-pre-reset-${DailyHisab.todayKey()}.json`)) { showToast('Safety backup could not be created; data was not reset.'); return; }
  const cleared = History.clearAll() && DailyHisab.clearAll() && Settings.reset();
  if (!cleared) {
    const historyRestored = History.replaceAll(previous.history);
    const hisabRestored = DailyHisab.replaceAll(previous.hisab);
    const settingsRestored = Settings.replace(previous.settings);
    const rolledBack = historyRestored && hisabRestored && settingsRestored;
    showToast(rolledBack ? 'Reset failed; your data was restored from the safety copy.' : 'Reset and rollback failed. Use the downloaded safety backup to recover data.');
    return;
  }
  applySettings(); renderHistPage(); renderHisabPage(currentFilter); showToast('App reset. A safety backup was downloaded.');
}

async function installApp() { if (isIOSDevice && !isStandaloneApp) { alert('iPhone mein Hisab AI install karne ke liye Safari ka Share button dabayein, phir “Add to Home Screen” chunein. Home screen par Hisab AI logo aa jayega.'); return; } if (!deferredInstallPrompt) { showToast('Browser menu se “Install app” choose karein.'); return; } deferredInstallPrompt.prompt(); await deferredInstallPrompt.userChoice; deferredInstallPrompt = null; updateInstallButton(false); }
function updateInstallButton(available) { const button = document.getElementById('installBtn'); if (!button) return; const iosInstall = isIOSDevice && !isStandaloneApp; button.hidden = !(available || iosInstall); if (iosInstall) { const label = button.querySelector('.menu-lbl'); const sub = button.querySelector('.menu-sub'); if (label) label.textContent = 'iPhone par Install Karein'; if (sub) sub.textContent = 'Share → Add to Home Screen'; } }
function openModal(id) { document.getElementById(id)?.classList.add('open'); } function closeModal(id) { document.getElementById(id)?.classList.remove('open'); }
function setupModalEvents() { document.querySelectorAll('.overlay').forEach(overlay => overlay.addEventListener('click', event => { if (event.target === overlay) overlay.classList.remove('open'); })); document.addEventListener('keydown', event => { if (event.key === 'Escape') document.querySelectorAll('.overlay.open').forEach(overlay => overlay.classList.remove('open')); }); }
async function shareApp() { const data = { title: 'HISAB AI', text: 'HISAB AI se bolkar calculate karein aur daily hisaab rakhein.', url: location.href }; try { if (navigator.share) await navigator.share(data); else if (navigator.clipboard) { await navigator.clipboard.writeText(location.href); showToast('App link copy ho gaya'); } else showToast('Share option is browser mein available nahi hai.'); } catch (error) { if (error?.name !== 'AbortError') showToast('Share nahi ho saka.'); } }

function setTodayDate() { const field = document.getElementById('hDate'); if (field && !field.value) field.value = DailyHisab.todayKey(); }
function setText(id, value) { const element = document.getElementById(id); if (element) element.textContent = value; }
function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char])); }
function escapeAttr(value) { return escapeHtml(value).replace(/`/g, '&#96;'); }
function formatDate(value) { const date = new Date(`${value}T00:00:00`); return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); }
function formatTimestamp(value) { const date = new Date(value); return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }
function showToast(message) { message = window.I18n?.translate(message, Settings.get('language')) || message; const toast = document.getElementById('toast'); if (!toast) return; toast.textContent = message; toast.classList.add('show'); clearTimeout(toast._timer); toast._timer = setTimeout(() => toast.classList.remove('show'), 3000); }
