import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { getPageUser } from "@/server/page-user";

export const metadata: Metadata = { title: "Sign up" };

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  if (await getPageUser()) redirect("/chat");
  const { ask } = await searchParams;
  return <AuthForm mode="signup" ask={typeof ask === "string" ? ask : ""} />;
}
