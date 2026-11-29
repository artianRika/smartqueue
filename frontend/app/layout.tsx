import { ClerkProvider } from "@clerk/nextjs";
import Navbar from "@/app/components/Navbar";
import ProfileSync from "@/app/components/ProfileSync";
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
          <ProfileSync />
          <Navbar />
          <main>{children}</main>
        </body>
      </html>
    </ClerkProvider>
  );
}