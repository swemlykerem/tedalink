import { connection } from "next/server";
import { signupEnabled } from "@/features/auth/availability";
import { VerifyEmail } from "@/features/auth/Access";

export default async function Page() {
  await connection();
  return <VerifyEmail canRegister={signupEnabled()} />;
}
