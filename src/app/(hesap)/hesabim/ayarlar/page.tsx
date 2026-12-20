"use client";

import { SessionPage } from "@/components/shell/SessionShell";
import Link from "next/link";
import { useState } from "react";
import { Badge, Button, Card, Input } from "@/components/ui";
import { ApiContent, RetryNote } from "@/features/overview/ApiContent";
import { useMember } from "@/features/session/SessionProvider";
import { canManage } from "@/features/account/helpers";
import { formatBudget, parseCost } from "@/features/settings/settings";
import type { ResetResponse, SettingsResponse, UpdateSettingsBody } from "@/lib/api-types";
import { apiJson, ApiRequestError } from "@/lib/client";

const m = {
  company: "Firma",
  name: "Firma adı",
  city: "Şehir",
  cost: "Hat duruşunun günlük maliyeti",
  amount: "Günlük tutar (TL)",
  description: "Beklenen duruş maliyeti, tahmini gecikme süresiyle bu tutarın çarpımıdır.",
  invalid: "Sıfırdan büyük bir tutar gir.",
  save: "Kaydet",
  saved: "Kaydedildi",
  ai: "Yapay zekâ",
  connected: "Claude bağlı",
  disconnected: "Kural tabanlı mod",
  offline: "Claude bağlı değil. İhtiyacını kurallarla yorumluyoruz.",
  privacy: "Veri ve gizlilik",
  kvkk: "KVKK aydınlatma metni",
  threshold: (n: number) => `Ağ puanı için en az ${n} farklı alıcının teslimat kaydı gerekir.`,
  advanced: "Gelişmiş",
  reset: "Örnek verileri yeniden yükle",
  confirm: "Ayarlar ve kayıtlarda yaptığın değişiklikler silinecek. Devam etmek istiyor musun?",
  yes: "Evet, yeniden yükle",
  restored: "Örnek veriler yeniden yüklendi.",
  cancel: "Vazgeç",
  failed: "İşlem tamamlanamadı.",
};

type Action = "save" | "reset";
type SettingsProps = { initial: SettingsResponse; reload: () => void };

function Settings({ initial, reload }: SettingsProps) {
  const { me } = useMember();
  const editable = canManage(me.role);
  const [settings, setSettings] = useState(initial);
  const sector = settings.company.sector?.trim();
  const [cost, setCost] = useState(String(initial.company.downtimeCostPerDayTry));
  const [invalid, setInvalid] = useState(false);
  const [saved, setSaved] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState<Action | null>(null);
  const [failure, setFailure] = useState<{ action: Action; message: string } | null>(null);

  async function submit(action: Action) {
    if (!editable || (action === "reset" && !me.organization.isDemo)) return;
    setSaved(false);
    setFailure(null);
    const downtimeCostPerDayTry = parseCost(cost);
    if (action === "save" && downtimeCostPerDayTry === null) {
      setInvalid(true);
      return;
    }
    setPending(action);
    try {
      if (action === "reset") {
        await apiJson<ResetResponse>("/api/reset", { method: "POST" });
        reload();
      } else if (downtimeCostPerDayTry !== null) {
        const body: UpdateSettingsBody = { downtimeCostPerDayTry };
        const response = await apiJson<SettingsResponse>("/api/settings", { method: "PUT", body });
        setCost(String(response.company.downtimeCostPerDayTry));
        setSettings(response);
        setSaved(true);
      }
    } catch (error) {
      setFailure({ action, message: error instanceof ApiRequestError ? error.message : m.failed });
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="grid gap-5 text-sm lg:grid-cols-2">
      <Card title={m.company}>
        <dl className="space-y-4">
          <div>
            <dt className="text-xs text-muted">{m.name}</dt>
            <dd className="mt-1 font-medium">
              {settings.company.name}
              {sector && <span className="mt-1 block text-xs font-normal text-muted">{sector}</span>}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{m.city}</dt>
            <dd className="mt-1 font-medium">{settings.company.location.city}</dd>
          </div>
        </dl>
      </Card>
      <Card title={m.cost}>
        <form
          noValidate
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void submit("save");
          }}
        >
          <label htmlFor="cost" className="block font-medium">{m.amount}</label>
          <div className="flex flex-wrap items-center gap-3">
            <Input
              readOnly={!editable}
              id="cost"
              type="number"
              step="any"
              required
              className="sm:max-w-xs"
              disabled={!!pending || confirming}
              value={cost}
              aria-invalid={invalid}
              aria-describedby={invalid ? "cost-error" : "cost-description"}
              onChange={(event) => {
                setCost(event.target.value);
                setInvalid(false);
                setSaved(false);
                setFailure(null);
              }}
            />
            {editable && <Button type="submit" loading={pending === "save"} disabled={!!pending || confirming}>
              {m.save}
            </Button>}
            {saved && <span role="status"><Badge variant="good">{m.saved}</Badge></span>}
          </div>
          {invalid && <p id="cost-error" role="alert" className="text-sm text-rose-700">{m.invalid}</p>}
          <p id="cost-description" className="text-[13px]/5 text-muted">{m.description}</p>
          {failure?.action === "save" && <RetryNote error={failure.message} retry={() => submit("save")} />}
        </form>
      </Card>
      <Card title={m.ai}>
        <Badge variant={settings.aiAvailable ? "good" : "warn"}>
          {settings.aiAvailable ? m.connected : m.disconnected}
        </Badge>
        {!settings.aiAvailable && <p className="mt-3 text-[13px] text-muted">{m.offline}</p>}
        <p className="mt-3 text-sm tabular-nums">{formatBudget(settings.aiSpentUsd, settings.aiCapUsd)}</p>
      </Card>
      <Card title={m.privacy}>
        <p className="mb-3 leading-6">{m.threshold(settings.networkMinBuyers)}</p>
        <Link href="/kvkk" className="underline underline-offset-4">{m.kvkk}</Link>
      </Card>
      {me.organization.isDemo && editable && <div className="lg:col-span-2">
        <Card title={m.advanced} tone="muted">
          {confirming ? (
            <div className="space-y-3">
              <p className="font-medium">{m.reset}</p>
              <p role="alert" className="text-sm">{m.confirm}</p>
              <div className="flex flex-wrap gap-3">
                <Button
                  variant="secondary"
                  disabled={!!pending}
                  onClick={() => {
                    setFailure(null);
                    setConfirming(false);
                  }}
                >
                  {m.cancel}
                </Button>
                <Button loading={pending === "reset"} onClick={() => submit("reset")}>{m.yes}</Button>
              </div>
              {failure?.action === "reset" && <RetryNote error={failure.message} retry={() => submit("reset")} />}
            </div>
          ) : (
            <Button
              variant="secondary"
              disabled={!!pending}
              onClick={() => {
                setFailure(null);
                setConfirming(true);
              }}
            >
              {m.reset}
            </Button>
          )}
        </Card>
      </div>}
    </div>
  );
}

export default function SettingsPage() {
  const [restored, setRestored] = useState(false);
  return (
    <SessionPage>
      {restored && <p role="status" className="mb-4"><Badge variant="good">{m.restored}</Badge></p>}
      <ApiContent<SettingsResponse> path="/api/settings">
        {(data, reload) => <Settings initial={data} reload={() => {
          setRestored(true);
          reload();
        }} />}
      </ApiContent>
    </SessionPage>
  );
}
