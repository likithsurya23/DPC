import { Suspense } from "react";
import { Montserrat } from "next/font/google";

import StandaloneARViewer from "@/features/ar/StandaloneARViewer";

const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  display: "swap",
});

export const metadata = {
  title: "Mobile AR Experience",
};

async function StandaloneARWithParams({ params }) {
  const { token } = await params;
  const configuredAppUrl = process.env["NEXT_PUBLIC_APP_URL"] || "";

  return (
    <StandaloneARViewer
      token={token}
      configuredAppUrl={configuredAppUrl}
      fontClassName={montserrat.className}
    />
  );
}

export default function StandaloneARPage({ params }) {
  return (
    <Suspense fallback={null}>
      <StandaloneARWithParams params={params} />
    </Suspense>
  );
}
