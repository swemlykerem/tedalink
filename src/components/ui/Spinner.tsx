import { LoaderCircle } from "lucide-react";

export function Spinner() {
  return (
    <span role="status" className="inline-flex">
      <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" />
      <span className="sr-only">Yükleniyor</span>
    </span>
  );
}
