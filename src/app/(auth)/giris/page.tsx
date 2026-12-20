import { connection } from "next/server";
import { signupEnabled } from "@/features/auth/availability";
import { SignIn } from "@/features/auth/Access";

export default async function Page() {
  await connection();
  return <SignIn canRegister={signupEnabled()} />;
}
