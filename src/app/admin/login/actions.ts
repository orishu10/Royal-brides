"use server";

import { redirect } from "next/navigation";
import { logoutAdmin } from "@/lib/admin-auth";

export async function logout() {
  await logoutAdmin();
  redirect("/login");
}
