import assert from 'node:assert/strict';
import test from 'node:test';
import { showSessionLogout } from '../lib/session-navigation.ts';

test('Sair appears in protected application sections only for a loaded signed-in user', () => {
  for (const path of ['/dashboard', '/dashboard/expenses', '/groups', '/groups/example', '/profile', '/divvy/example', '/admin']) {
    assert.equal(showSessionLogout(path, true, false), true, path);
    assert.equal(showSessionLogout(path, false, false), false, path);
    assert.equal(showSessionLogout(path, true, true), false, path);
  }
  for (const path of [null, '/', '/about', '/auth/login', '/auth/signup', '/invite/example', '/join', '/groups-old']) {
    assert.equal(showSessionLogout(path, true, false), false, String(path));
  }
});
