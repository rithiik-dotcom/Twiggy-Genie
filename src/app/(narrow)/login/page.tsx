import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { getPageUser } from "@/server/page-user";

export default async function LoginPage() {
  if (await getPageUser()) redirect("/chat");
  return <AuthForm mode="login" />;
}
