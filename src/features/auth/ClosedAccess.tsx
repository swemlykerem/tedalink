import { ActionLink, Panel } from "./Controls";
import { copy } from "./messages";

export function ClosedAccess({ purpose }: { purpose: "signup" | "reset" }) {
  const signup = purpose === "signup";
  return (
    <Panel title={signup ? copy.register : copy.reset} subtitle={signup ? copy.signupClosed : copy.resetClosed}>
      <ActionLink href="/giris#ornek">{copy.examples}</ActionLink>
    </Panel>
  );
}
