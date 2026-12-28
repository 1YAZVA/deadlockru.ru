import type { Metadata } from "next";
import PortalClient from "@/components/site/portal-client";
import { getPortalSnapshot } from "@/lib/portal-snapshot";
import { PORTAL_ROUTES } from "@/lib/portal-seo";

const route = PORTAL_ROUTES.find(r => r.slug === "build-calculator")!;
const canonical = "/build-calculator/";
export const metadata: Metadata = {
  title: route.title + " | Deadlock//RU",
  description: route.description,
  alternates: { canonical },
  openGraph: { title: route.title, description: route.description, url: canonical, type: "website" },
};
export default function Page() {
  return <PortalClient route={route} initial={getPortalSnapshot(route.tab)} />;
}
