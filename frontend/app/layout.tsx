import { ClerkProvider } from "@clerk/nextjs";
import { Suspense } from "react";
import RoleRouter from "@/app/components/RoleRouter";
import NotificationProvider from "@/app/components/notifications/NotificationProvider";
import "./globals.css";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ClerkProvider>
      <html lang="en">
        <body className="bg-gray-50 text-gray-900 antialiased">
          <NotificationProvider>
            <Suspense fallback={<p role="status" className="p-8 text-center text-gray-600">Loading your dashboard…</p>}>
              <RoleRouter>{children}</RoleRouter>
            </Suspense>
          </NotificationProvider>
        </body>
      </html>
    </ClerkProvider>
  );
}
