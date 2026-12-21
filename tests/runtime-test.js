/* HISAB AI — lightweight browser-like regression tests (run: node tests/runtime-test.js) */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const store = new Map();
const elements = new Map();
let speechCalls = 0;
let blockStorageWrites = false;
function element(id) {
  if (!elements.has(id)) elements.set(id, { textContent: '', value: '', style: {}, setAttribute() {}, classList: { toggle() {} } });
  return elements.get(id);
}

const context = {
  console, Map, Date, Math, Number, String, Boolean, Object, Array, JSON, RegExp, Error,
  get speechCalls() { return speechCalls; },
  store,
  get blockStorageWrites() { return blockStorageWrites; },
  set blockStorageWrites(value) { blockStorageWrites = value; },
  parseInt, parseFloat, setTimeout, clearTimeout,
  localStorage: {
    getItem: key => store.has(key) ? store.get(key) : null,
    setItem: (key, value) => { if (blockStorageWrites) throw new Error('quota exceeded'); store.set(key, String(value)); },
    removeItem: key => store.delete(key)
  },
  document: { getElementById: id => element(id) },
  window: { SpeechRecognition: undefined, webkitSpeechRecognition: undefined, speechSynthesis: { cancel() {}, resume() {}, addEventListener() {}, getVoices() { return []; }, speak() { speechCalls += 1; } } },
  SpeechSynthesisUtterance: function SpeechSynthesisUtterance(text) { this.text = text; },
  showToast() {}
};
context.globalThis = context;
vm.createContext(context);

for (const filename of ['storage.js', 'calculator.js', 'voice.js']) {
  const source = fs.readFileSync(path.join(__dirname, '..', 'js', filename), 'utf8');
  vm.runInContext(source, context, { filename });
}

vm.runInContext(`
  VoiceEngine.processVoiceInput('500 ka 10%');
  if (document.getElementById('vsResult').textContent !== '= 50') throw new Error('Hindi percentage direction failed');
  VoiceEngine.processVoiceInput('10 percent of 500');
  if (document.getElementById('vsResult').textContent !== '= 50') throw new Error('English percentage direction failed');
  VoiceEngine.processVoiceInput('5 mein 7 jodo');
  if (document.getElementById('vsResult').textContent !== '= 12') throw new Error('Hindi addition failed');
  VoiceEngine.processVoiceInput('8 times 6');
  if (document.getElementById('vsResult').textContent !== '= 48') throw new Error('English multiplication failed');
  const productPrice = VoiceEngine.parseVoiceMath('5 mobile 50000 ke hain to 15 mobile kitne ke honge');
  if (!productPrice || productPrice.result !== 150000) throw new Error('Product price proportion failed');
  if (document.getElementById('vsHeard').textContent !== '“8 times 6”') throw new Error('Recognized sentence was not displayed');
  let unsupportedSpeechMessage = '';
  VoiceEngine.startListening(null, message => { unsupportedSpeechMessage = message; });
  if (!unsupportedSpeechMessage.includes('not supported')) throw new Error('Unsupported speech browser message was unclear');
  if (speechCalls < 2) throw new Error('Voice output was not queued for answers');
  const beforeMute = speechCalls;
  VoiceEngine.setMuted(true);
  VoiceEngine.processVoiceInput('25 plus 75');
  if (speechCalls !== beforeMute) throw new Error('Muted voice still spoke');
  VoiceEngine.setMuted(false);
  VoiceEngine.repeatLastAnswer();
  if (speechCalls !== beforeMute + 1) throw new Error('Unmuted replay did not speak');
  if (Calculator.evaluate('500+10%') !== 550 || Calculator.evaluate('500-10%') !== 450) throw new Error('Calculator percentage semantics failed');
  Calculator.clear();
  for (const digit of '500') Calculator.press(digit);
  Calculator.pressOperator('+');
  Calculator.press('1'); Calculator.press('0'); Calculator.pressPercent();
  if (Calculator.calculate()?.result !== 550) throw new Error('Calculator percent button failed');
  if (Calculator.evaluate('3.') !== 3 || Calculator.evaluate('1,234+1') !== 1235) throw new Error('Calculator decimal or grouped-number parsing failed');
  let malformedGroupingRejected = false;
  try { Calculator.evaluate('1,23+1'); } catch { malformedGroupingRejected = true; }
  if (!malformedGroupingRejected) throw new Error('Malformed grouped number was accepted');
  let divisionByZeroRejected = false;
  try { Calculator.evaluate('10/0'); } catch { divisionByZeroRejected = true; }
  if (!divisionByZeroRejected) throw new Error('Division by zero was accepted');
  History.clearAll();
  Calculator.setExpression('144');
  Calculator.pressSquareRoot();
  if (History.getAll().length !== 1 || History.getAll()[0].result !== '12') throw new Error('Square-root history failed');
  const now = new Date();
  const today = DailyHisab.todayKey(now);
  const future = DailyHisab.todayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2));
  if (DailyHisab.add('income', 10, 'invalid', '2026-02-30') !== null) throw new Error('Invalid calendar date accepted');
  DailyHisab.add('income', 100, 'today', today);
  DailyHisab.add('income', 999, 'future', future);
  if (DailyHisab.getSummary('week').totalIncome !== 100) throw new Error('Future record included in week summary');
  DailyHisab.clearAll();
  DailyHisab.add('income', 1.005, 'rounded income', today);
  DailyHisab.add('expense', 0.1, 'decimal expense', today);
  const exactSummary = DailyHisab.getSummary('today');
  if (exactSummary.totalIncome !== 1.01 || exactSummary.totalExpense !== 0.1 || exactSummary.balance !== 0.91) throw new Error('Financial decimal totals lost precision');
  if (DailyHisab.todayKey('2026-02-01') !== '2026-02-01') throw new Error('Date-only key shifted by timezone');
  store.set('hisabai_history', '{malformed');
  if (History.add('4+4', '8') !== null || store.get('hisabai_history') !== '{malformed') throw new Error('Corrupt history was overwritten');
  store.delete('hisabai_history');
  History.getAll();
  blockStorageWrites = true;
  if (DailyHisab.add('expense', 1, 'blocked', today) !== null) throw new Error('Storage write failure was not surfaced');
  blockStorageWrites = false;
`, context);

console.log('HISAB AI runtime regressions: PASS');
