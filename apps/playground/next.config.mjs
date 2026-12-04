const zeniEnv = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key, value]) => key.startsWith("ZENIPAY_") && value !== undefined,
  ),
);

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Los paquetes del monorepo se compilan junto con la app.
  transpilePackages: ["zenipay", "zenipay-react"],
  // Inlina las ZENIPAY_* en el bundle del cliente en tiempo de build.
  env: zeniEnv,
};

export default nextConfig;
