import type { NextConfig } from "next";
import { withWorkflow } from "workflow/next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@ast-grep/napi"],
  rewrites: async () => [{ source: "/runs/:id.json", destination: "/runs/:id/json" }],
};

export default withWorkflow(nextConfig);
