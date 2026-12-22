import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { getPageUser } from "@/server/page-user";

export default async function SignupPage() {
  if (await getPageUser()) redirect("/profile");
  return <AuthForm mode="signup" />;
}
