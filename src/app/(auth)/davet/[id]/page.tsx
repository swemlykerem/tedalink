import { connection } from "next/server";
import { signupEnabled } from "@/features/auth/availability";
import { Invitation } from "@/features/auth/Invitation";

export default async function Page() {
  await connection();
  return <Invitation canRegister={signupEnabled()} />;
}
