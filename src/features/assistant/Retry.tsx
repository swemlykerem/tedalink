import { Button } from "@/components/ui";
import { messages as m } from "./messages";

export function Retry({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-rose-800">
      {message}
      <Button variant="secondary" size="sm" onClick={onRetry}>{m.retry}</Button>
    </div>
  );
}
