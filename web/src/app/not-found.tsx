import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";

export default function NotFound() {
  return (
    <PageHeader
      eyebrow="Error 404"
      title={<>No such fixture.</>}
      sub="This page never kicked off. Back to the ties that actually exist."
      ghost="404"
    >
      <Link
        href="/fixtures"
        className="pressable inline-flex h-12 items-center gap-3 rounded-full bg-lime pl-6 pr-1.5 font-semibold text-ink"
      >
        Back to fixtures
        <span aria-hidden className="grid h-9 w-9 place-items-center rounded-full bg-royal text-white">→</span>
      </Link>
    </PageHeader>
  );
}
