import { ClubBanner } from "@/components/staff/EditOnly";
import { TabBar } from "@/components/TabBar";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <main className="mx-auto max-w-xl px-4 pb-28 pt-[max(20px,env(safe-area-inset-top))]">
        <ClubBanner />
        {children}
      </main>
      <TabBar />
    </>
  );
}
