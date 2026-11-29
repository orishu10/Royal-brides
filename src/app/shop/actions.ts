"use server";

import { redirect } from "next/navigation";
import { logoutBride, requireBride } from "@/lib/bride-auth";
import { placeOrder, type CartLine, type WorkflowResult } from "@/lib/bride-workflow";

export async function submitOrder(cart: CartLine[]): Promise<WorkflowResult> {
  const bride = await requireBride();
  return placeOrder(bride.id, cart);
}

export async function logout() {
  await logoutBride();
  redirect("/");
}
