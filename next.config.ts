import type { NextConfig } from "next";
import { withWorkflow } from "workflow/next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@ast-grep/napi", "@ast-grep/lang-python"],
  outputFileTracingIncludes: {
    "/**": ["./node_modules/@ast-grep/lang-python/prebuilds/**", "./data/saved/**", "./data/heir/**", "./lib/heir/shadow/**"],
  },
  rewrites: async () => [
    { source: "/runs/:id.json", destination: "/runs/:id/json" },
    { source: "/heir/:slug.json", destination: "/heir/:slug/json" },
    { source: "/schedule.json", destination: "/schedule/json" },
  ],
  agentRules: false,
};

export default withWorkflow(nextConfig);
