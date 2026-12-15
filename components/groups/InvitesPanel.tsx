'use client';

import { useState } from 'react';
import InviteModal from '@/components/invite/InviteModal';

export function InvitesPanel({ divvyId, groupName }: { divvyId: string; groupName: string }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="border rounded p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Convites</h2>
        <button className="border rounded px-3 py-1" onClick={() => setIsOpen(true)}>
          Convidar
        </button>
      </div>

      <p className="text-sm opacity-70">
        Crie um link de convite para compartilhar com um novo membro.
      </p>

      {isOpen && <InviteModal divvyId={divvyId} divvyName={groupName} isOpen onClose={() => setIsOpen(false)} />}
    </div>
  );
}