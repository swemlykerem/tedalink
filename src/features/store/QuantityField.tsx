import { Input } from "@/components/ui";
import type { MaterialUnit } from "@/domain/types";
import { messages as m } from "./messages";

export function QuantityField({ qty, unit, disabled, onChange }: {
  qty: number;
  unit: MaterialUnit;
  disabled: boolean;
  onChange?: (qty: number) => void;
}) {
  return (
    <label className="grid min-w-0 gap-1.5 text-sm font-medium">
      {m.quantity}
      <span className="flex items-center gap-2">
        <Input name="qty" type="number" required min="0" step="any" className="min-w-0"
          defaultValue={qty} disabled={disabled} onChange={({ currentTarget }) => {
            const value = currentTarget.valueAsNumber;
            currentTarget.setCustomValidity(value <= 0 ? m.positiveQuantity : "");
            if (currentTarget.validity.valid) onChange?.(value);
          }} />
        {unit}
      </span>
    </label>
  );
}
