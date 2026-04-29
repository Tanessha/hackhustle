import "./globals.css";
import AppLayout from "@/components/AppLayout";

export const metadata = {
  title: "HealthLayer | Unified Health Memory",
  description: "Your health data, unified and controlled by you.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppLayout>{children}</AppLayout>
      </body>
    </html>
  );
}
