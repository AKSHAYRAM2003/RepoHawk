import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import localFont from "next/font/local";
import { ThemeProvider } from "@/components/ThemeProvider";
import { AuthProvider } from "@/contexts/AuthContext";
import LoginModal from "@/components/auth/LoginModal";
import SignupModal from "@/components/auth/SignupModal";
import { ToastProvider } from "@/contexts/ToastContext";
import "./globals.css";

const fkGrotesk = localFont({
  src: [
    {
      path: "../../public/fonts/FK Grotesk light.ttf",
      weight: "300",
      style: "normal",
    },
    {
      path: "../../public/fonts/fk-grotesk-nueue.ttf",
      weight: "400",
      style: "normal",
    },
  ],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "RepoHawk - The Diagrams are the UI",
  description: "Instantly generate interactive diagrams from your codebase.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${fkGrotesk.variable} h-full antialiased`}
    >
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap"
          rel="stylesheet"
        />
      </head>
      {/* Browser extensions such as Grammarly add attributes here before React starts. */}
      <body suppressHydrationWarning className="min-h-full flex flex-col font-sans transition-colors duration-300">
        <ClerkProvider>
          <AuthProvider>
          <ThemeProvider>
          <ToastProvider>
          {children}
          <LoginModal />
          <SignupModal />
          </ToastProvider>
          </ThemeProvider>
          </AuthProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}