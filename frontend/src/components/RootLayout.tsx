import { Outlet } from "@tanstack/react-router";
import { Layout } from "./Layout";

export function RootLayout() {
  return (
    <Layout>
      <Outlet />
    </Layout>
  );
}
