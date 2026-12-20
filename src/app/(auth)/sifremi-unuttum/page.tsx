import { connection } from "next/server";
import { ForgotPassword } from "@/features/auth/Recovery";
import { ClosedAccess } from "@/features/auth/ClosedAccess";
import { signupEnabled } from "@/features/auth/availability";

export default async function Page() {
  await connection();
  return signupEnabled() ? <ForgotPassword /> : <ClosedAccess purpose="reset" />;
}
