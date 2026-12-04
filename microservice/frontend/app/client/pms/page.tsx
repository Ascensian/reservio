import type { Metadata } from "next";
import Pms from "@/app/client/pms/pms";

export const metadata: Metadata = { title: "Planning PMS" };

export default function Page() {
  return <Pms />;
}
