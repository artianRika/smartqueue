import { ClerkProvider } from "@clerk/nextjs";
import Navbar from "@/app/components/Navbar";
import ProfileSync from "@/app/components/ProfileSync";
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
            <ProfileSync />
            <Navbar />
            <main>{children}</main>
          </NotificationProvider>
        </body>
      </html>
    </ClerkProvider>
  );
}