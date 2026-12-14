import type { Metadata } from "next";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "OpsVault — Enterprise Local Operations & Asset Control Center",
  description:
    "Offline-capable local enterprise asset, operations, and AES-256 encrypted credential control center.",
};

const themeInitScript = `
(function() {
  try {
    var stored = localStorage.getItem('opsvault_theme');
    var mode = stored === 'light' ? 'light' : 'dark';
    if (mode === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {
    document.documentElement.classList.add('dark');
  }
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen antialiased selection:bg-indigo-500/20 selection:text-indigo-400">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
