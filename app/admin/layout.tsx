import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Admin · Leads | END",
  robots: { index: false, follow: false },
};

export default function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="min-h-screen flex-1 bg-background text-foreground">
      {children}
    </div>
  );
}
