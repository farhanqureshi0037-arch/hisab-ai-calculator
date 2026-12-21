/* HISAB AI — constrained calculator engine */

const Calculator = (() => {
  let expression = '';
  let result = '';
  let resultValue = null;
  let hasResult = false;
  let lastCalculation = null;
  const MAX_EXPRESSION_LENGTH = 240;
  const displayInput = () => document.getElementById('csInput');
  const displayExpr = () => document.getElementById('csExpr');
  function updateDisplay() { const input = displayInput(); const expr = displayExpr(); if (input) { input.textContent = expression || '0'; input.setAttribute('aria-label', expression || '0'); } if (expr) expr.textContent = result ? `= ${result}` : ''; }
  function press(value) { if (!/^[0-9]$/.test(String(value))) return; if (hasResult) { expression = String(value); result = ''; resultValue = null; hasResult = false; } else expression += String(value); updateDisplay(); }
  function pressOperator(operator) { const op = String(operator); if (!['+', '-', '×', '÷'].includes(op)) return; if (hasResult && resultValue !== null) { expression = String(resultValue) + op; result = ''; hasResult = false; lastCalculation = null; } else if (expression && /[+\-×÷]$/.test(expression)) expression = expression.slice(0, -1) + op; else if (expression) expression += op; updateDisplay(); }
  function pressDot() { if (hasResult) { expression = '0.'; result = ''; resultValue = null; hasResult = false; updateDisplay(); return; } const currentNumber = expression.split(/[+\-×÷]/).pop() || ''; if (currentNumber.includes('.')) return; expression += currentNumber ? '.' : '0.'; updateDisplay(); }
  function pressPercent() {
    if (!expression || /[+\-×÷]$/.test(expression)) return;
    const match = expression.match(/(\d+(?:\.\d*)?|\.\d+)$/);
    if (!match) return;
    const prefix = expression.slice(0, -match[0].length);
    let percentage = Number(match[0]) / 100;
    if (/[+-]$/.test(prefix)) {
      try { percentage *= evaluate(prefix.slice(0, -1)); }
      catch { showError('Expression check karke dobara try karein'); return; }
    }
    if (!Number.isFinite(percentage)) { showError('Expression check karke dobara try karein'); return; }
    expression = `${prefix}${String(round(percentage))}`;
    result = ''; resultValue = null; hasResult = false; lastCalculation = null; updateDisplay();
  }
  function pressSquareRoot() { try { const source = expression || '0'; const value = evaluate(source); if (value < 0) throw new Error('negative'); const root = round(value ** 0.5); expression = String(root); resultValue = root; result = formatNumber(root); hasResult = true; lastCalculation = { expression: `√(${source})`, result: root }; updateDisplay(); if (!History.add(`√(${source})`, result)) showError('Result mil gaya, lekin history save nahi ho paayi.'); } catch { showError('√ ke liye valid positive number likhein'); } }
  function clear() { expression = ''; result = ''; resultValue = null; hasResult = false; lastCalculation = null; updateDisplay(); }
  function backspace() { if (hasResult) clear(); else { expression = expression.slice(0, -1); updateDisplay(); } }

  function evaluate(input) {
    if (!input || !String(input).trim()) return 0;
    if (String(input).length > MAX_EXPRESSION_LENGTH) throw new Error('Expression too long');
    let source = String(input).replace(/×/g, '*').replace(/÷/g, '/').trim();
    const commaGroups = source.split(/[^0-9,]/).filter(token => token.includes(','));
    if (commaGroups.some(token => !/^\d{1,3}(?:,\d{3})+$/.test(token))) throw new Error('Invalid number grouping');
    source = source.replace(/,/g, '');
    if (!/^[0-9+\-*/().%\s]+$/.test(source)) throw new Error('Invalid expression');
    const tokens = source.match(/\d+(?:\.\d*)?|[()+\-*/%]/g);
    if (!tokens || tokens.join('') !== source.replace(/\s+/g, '')) throw new Error('Invalid expression');
    let index = 0;
    const peek = () => tokens[index];
    const take = () => tokens[index++];
    const number = () => { const token = take(); if (!/^\d+(?:\.\d*)?$/.test(token)) throw new Error('Number expected'); const value = Number(token); if (!Number.isFinite(value)) throw new Error('Math error'); return value; };
    const primary = (depth = 0) => { if (depth > 32) throw new Error('Expression too deep'); if (peek() === '(') { take(); const value = additive(depth + 1); if (take() !== ')') throw new Error('Parenthesis mismatch'); return value; } if (peek() === '+' || peek() === '-') { const sign = take() === '-' ? -1 : 1; return sign * primary(depth + 1); } return number(); };
    const postfix = (depth = 0) => { let value = primary(depth); let percent = false; while (peek() === '%') { take(); value /= 100; percent = true; } return { value, percent }; };
    const multiplicative = (depth = 0) => { const first = postfix(depth); let value = first.value; let percent = first.percent; while (peek() === '*' || peek() === '/') { const op = take(); const right = postfix(depth); if (op === '/' && right.value === 0) throw new Error('Division by zero'); value = op === '*' ? value * right.value : value / right.value; percent = false; if (!Number.isFinite(value)) throw new Error('Math error'); } return { value, percent }; };
    const additive = (depth = 0) => { let left = multiplicative(depth); while (peek() === '+' || peek() === '-') { const op = take(); const right = multiplicative(depth); const amount = right.percent ? left.value * right.value : right.value; left = { value: op === '+' ? left.value + amount : left.value - amount, percent: false }; if (!Number.isFinite(left.value)) throw new Error('Math error'); } return left.value; };
    const value = additive(); if (index !== tokens.length || !Number.isFinite(value)) throw new Error('Invalid expression'); return value;
  }
  function round(value) { return Object.is(value, -0) ? 0 : Number(Number(value).toFixed(10)); }
  function calculate() { if (!expression) return null; if (hasResult && lastCalculation) return lastCalculation; try { const value = round(evaluate(expression)); resultValue = value; result = formatNumber(value); hasResult = true; lastCalculation = { expression, result: value }; updateDisplay(); if (!History.add(expression, result)) showError('Result mil gaya, lekin history save nahi ho paayi.'); return lastCalculation; } catch { showError('Expression check karke dobara try karein'); return null; } }
  function showError(message) { const expr = displayExpr(); if (expr) { const previous = expr.textContent; expr.textContent = `Error: ${message}`; window.setTimeout(() => { if (expr) expr.textContent = previous || ''; }, 1800); } if (typeof showToast === 'function') showToast(message); }
  function formatNumber(value) { const number = Number(value); if (!Number.isFinite(number)) return '0'; if (Math.abs(number) >= 1e12 || (Math.abs(number) > 0 && Math.abs(number) < 1e-8)) return number.toExponential(4); const [whole, decimal] = String(number).split('.'); const withCommas = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ','); return decimal ? `${withCommas}.${decimal}` : withCommas; }
  function setExpression(value) { expression = String(value || ''); result = ''; resultValue = null; hasResult = false; lastCalculation = null; updateDisplay(); }
  return { press, pressOperator, pressDot, pressPercent, pressSquareRoot, clear, backspace, calculate, evaluate, formatNumber, setExpression, updateDisplay };
})();
