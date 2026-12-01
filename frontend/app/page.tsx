import { PlannerApp } from "@/components/planner-app";
import { SmallScreenNotice } from "@/components/planner/small-screen-notice";

export default function HomePage() {
  return (
    <>
      <PlannerApp />
      <SmallScreenNotice />
    </>
  );
}
