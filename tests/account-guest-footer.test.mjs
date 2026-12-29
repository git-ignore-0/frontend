import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const file=path=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');

test('guest Account stays inside the shared app shell before the shared footer',()=>{
  const root=file('app/NFVClientApp.tsx');
  const gate=file('src/components/auth/AuthGate.tsx');
  const entry=file('src/components/auth/AuthEntry.tsx');
  const shell=root.slice(root.indexOf('<AppShell'),root.indexOf('</AppShell>'));
  assert.match(shell,/footer=\{<SiteFooter\/>\}/);
  // Every screen of the SCREENS table, Account included, renders inside the shell.
  assert.match(shell,/\(SCREENS\[screen\]\?\?SCREENS\.store\)\(ui\.locale\)/);
  assert.match(root,/account:\(\)=><Account\/>/);
  assert.doesNotMatch(root,/<AuthGate><Account\/><\/AuthGate>/);
  assert.match(gate,/auth\.status==="guest"\|\|auth\.status==="expired"/);
  assert.match(entry,/<main className="main-content nfv-auth-page">/);
});

// AppShell keeps the footer at the bottom of a short page for every screen (tested in ui-2b).
test('short pages push footer down on every screen',()=>{
  const root=file('app/NFVClientApp.tsx');
  assert.doesNotMatch(root,/nfv-app--full-height/);
  assert.doesNotMatch(file('app/styles/06-auth.css'),/min-height:\s*calc\(/);
});
