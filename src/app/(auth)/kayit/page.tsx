import { connection } from "next/server";
import { Register } from "@/features/auth/Access";
import { ClosedAccess } from "@/features/auth/ClosedAccess";
import { signupEnabled } from "@/features/auth/availability";

export default async function Page() {
  await connection();
  return signupEnabled() ? <Register /> : <ClosedAccess purpose="signup" />;
}
