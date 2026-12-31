import type { NextConfig } from "next";
import { withWorkflow } from "workflow/next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@ast-grep/napi", "@ast-grep/lang-python"],
  outputFileTracingIncludes: {
    "/**": ["./node_modules/@ast-grep/lang-python/prebuilds/**", "./data/saved/**", "./data/heir/**", "./lib/heir/shadow/**"],
  },
  rewrites: async () => [{ source: "/runs/:id.json", destination: "/runs/:id/json" }],
};

export default withWorkflow(nextConfig);
