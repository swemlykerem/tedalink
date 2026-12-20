"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { authClient } from "@/lib/auth-client";

const m = { signOut: "Çıkış yap", failed: "Çıkış yapılamadı. Tekrar dene." };

export function SignOut({ compact = false }: { compact?: boolean }) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut() {
    setFailed(false);
    setPending(true);
    try {
      const result = await authClient.signOut();
      if (result.error) throw result.error;
      window.location.replace("/giris");
    } catch {
      setFailed(true);
      setPending(false);
    }
  }

  return (
    <div>
      <Button variant={compact ? "ghost" : "secondary"} loading={pending} onClick={signOut}>
        {m.signOut}
      </Button>
      {failed && <p className="p-2 text-xs text-rose-700" role="alert">{m.failed}</p>}
    </div>
  );
}
