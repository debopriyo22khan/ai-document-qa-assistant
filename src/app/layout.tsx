import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DocQA · AI Document Q&A Assistant",
  description:
    "Ask questions about a set of documents and get answers with source citations, or an honest \"I don't know\".",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
