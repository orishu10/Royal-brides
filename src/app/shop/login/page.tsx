import { redirect } from "next/navigation";

// Old address – everyone logs in at /login now.
export default function OldBrideLogin() {
  redirect("/login");
}
