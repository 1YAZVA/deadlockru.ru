import PortalClient from "@/components/site/portal-client";
import { getPortalSnapshot } from "@/lib/portal-snapshot";

export default function Page() {
  return <PortalClient initial={getPortalSnapshot()} />;
}
