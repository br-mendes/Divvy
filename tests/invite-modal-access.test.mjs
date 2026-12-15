import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
const ui=readFileSync(new URL('../components/invite/InviteModal.tsx',import.meta.url),'utf8');
test('native named dialog is modal with the recipient input focused at entry',()=>{
  assert.match(ui,/<dialog ref=\{dialogRef\} aria-labelledby=\{dialogTitleId\} aria-modal="true"/);
  assert.match(ui,/dialog.showModal\(\)[\s\S]*getElementById\(emailId\)\?\.focus\(\)/);
});
test('Escape and visible close action respect the pending write gate',()=>{
  assert.match(ui,/onCancel=\{event => \{ event.preventDefault\(\); handleClose\(\); \}\}/);
  const close=ui.slice(ui.indexOf('function handleClose'),ui.indexOf('const handleWhatsApp'));
  assert.match(close,/if \(gate.current.busy\) return;[\s\S]*onClose\(\)/);
});
test('uncertain result focuses explicit recovery, then returns to the recipient instead of issuing a link',()=>{
  assert.match(ui,/if \(uncertain\) retryButton.current\?\.focus\(\)/);
  const block=ui.slice(ui.indexOf('{uncertain && <button'),ui.indexOf('Preparar novo link</button>'));
  assert.match(block,/getElementById\(emailId\)\?\.focus\(\)/);
  assert.doesNotMatch(block,/fetch\(|handleSendInvite/);
});
