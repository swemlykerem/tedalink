"use client";

import Link from "next/link";
import { Button, Card, Input } from "@/components/ui";
import { useMember } from "@/features/session/SessionProvider";
import { authClient } from "@/lib/auth-client";
import { check, FormError, useAction } from "./feedback";
import { passwordError, validName } from "./helpers";

const m = {
  profile: "Kişisel bilgiler", name: "Ad soyad", email: "E-posta", save: "Kaydet",
  invalid: "Adını ve soyadını gir.", saved: "Profilin güncellendi.",
  password: "Şifre değiştir", current: "Mevcut şifre", next: "Yeni şifre (en az 8 karakter)",
  repeat: "Yeni şifreyi tekrar gir", changed: "Şifren değiştirildi.", forgot: "Şifremi unuttum",
};

export function Profile() {
  const { me, update } = useMember();
  const profile = useAction();
  const password = useAction();

  return (
    <>
      <Card title={m.profile}>
        <form noValidate className="grid max-w-xl gap-4" onChange={profile.clear} onSubmit={(event) => {
          event.preventDefault();
          const name = String(new FormData(event.currentTarget).get("name") ?? "").trim();
          void profile.run(m.saved, async () => {
            if (!validName(name)) throw new FormError(m.invalid);
            check(await authClient.updateUser({ name }));
            update((current) => ({ ...current, user: { ...current.user, name } }));
          });
        }}>
          <label>{m.name}<Input className="mt-1" name="name" autoComplete="name" defaultValue={me.user.name} disabled={profile.pending} /></label>
          <label>{m.email}<Input className="mt-1 bg-paper" value={me.user.email} readOnly /></label>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" loading={profile.pending}>{m.save}</Button>
            {profile.feedback}
          </div>
        </form>
      </Card>
      <Card title={m.password}>
        <form noValidate className="grid max-w-xl gap-4" onChange={password.clear} onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          const currentPassword = String(data.get("current") ?? "");
          const newPassword = String(data.get("next") ?? "");
          void password.run(m.changed, async () => {
            const error = passwordError(currentPassword, newPassword, String(data.get("repeat") ?? ""));
            if (error) throw new FormError(error);
            check(await authClient.changePassword({ currentPassword, newPassword }));
            form.reset();
          });
        }}>
          {(["current", "next", "repeat"] as const).map((field) => (
            <label key={field}>{m[field]}
              <Input className="mt-1" type="password" name={field} disabled={password.pending}
                autoComplete={field === "current" ? "current-password" : "new-password"} />
            </label>
          ))}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" loading={password.pending}>{m.password}</Button>
            <Link href="/sifremi-unuttum" className="text-xs underline underline-offset-4">{m.forgot}</Link>
          </div>
          <div>{password.feedback}</div>
        </form>
      </Card>
    </>
  );
}
