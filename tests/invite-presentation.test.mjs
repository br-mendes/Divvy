import assert from 'node:assert/strict';
import test from 'node:test';
import {normalizeInviteRecipient} from '../lib/invitePresentation.ts';

test('a prévia do convite mostra o mesmo e-mail normalizado que será enviado', () => {
  assert.equal(normalizeInviteRecipient('  Bia+Viagem@EXAMPLE.COM  '), 'bia+viagem@example.com');
  for (const email of ['', ' ', 'bia', 'bia@example', 'bia @example.com', 'bia@example.com\noutra', 'bia@example.com,outro@example.com', 'x'.repeat(255)+'@example.com']) {
    assert.equal(normalizeInviteRecipient(email), null);
  }
});
