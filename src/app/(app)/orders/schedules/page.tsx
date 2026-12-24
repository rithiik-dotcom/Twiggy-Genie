import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/motion/page";
import { Words } from "@/components/motion/text";
import { ScheduleList } from "@/components/schedule-list";
import { requirePageProfile } from "@/server/page-user";
import { listSchedules, runDueSchedules } from "@/server/schedules";

export const metadata: Metadata = { title: "My schedules" };

export default async function SchedulesPage() {
  const { user } = await requirePageProfile();
  await runDueSchedules(user.id);
  const { schedules } = await listSchedules(user.id);
  return (
    <Page>
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
          <Link href="/orders" className="button-quiet">
            <ArrowLeft className="size-4" aria-hidden="true" /> Orders
          </Link>
          <h1 className="mt-2 text-4xl leading-tight"><Words text="My schedules" /></h1>
          <ScheduleList schedules={schedules} />
        </div>
      </main>
    </Page>
  );
}
