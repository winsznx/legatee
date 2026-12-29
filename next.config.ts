import type { NextConfig } from "next";
import { withWorkflow } from "workflow/next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@ast-grep/napi"],
};

export default withWorkflow(nextConfig);
