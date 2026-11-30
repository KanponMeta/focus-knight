import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone", // Docker 部署：只打包运行所需文件（见 Dockerfile）
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
