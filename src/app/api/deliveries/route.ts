import { connection } from "next/server";
import { requireMember } from "@/server/session";
import { currentDeliveries } from "@/features/deliveries/filters";
import { database } from "@/server/db/client";
import { loadDataset, trackedOrders } from "@/server/db/dataset";
import { json } from "@/server/http";
import { getDeliveries } from "@/server/queries";

export async function GET(request: Request) {
  await connection();
  const scope = await requireMember(request, { kind: "buyer" });
  if (scope instanceof Response) return scope;
  const { today, rows } = getDeliveries(await loadDataset(scope));
  const orders = await trackedOrders(await database(), scope);
  const byId = new Map(orders.map(order => [order.orderId, order]));
  return json({ today, rows: currentDeliveries(rows, byId), orders });
}
